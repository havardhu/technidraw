// Files and images in the browser: saving a file, shrinking photos, and the image store.
//
// The image store has two homes. A project that only lives in this browser keeps its photos and renders in
// IndexedDB. A project saved on the server keeps them there, so they follow the project to any computer.
// Callers use one interface (photoStore) and a scope key that says which home applies.
import { api } from '../api/client';
import type { ImageDto } from '../api/types';

export interface StoredImage {
  id: string;
  /** scope key: "server:<project id>" or the local project name */
  project: string;
  /** "" = photo, "render" = AI render, "doc" = uploaded for a document page */
  kind?: string;
  name?: string;
  note?: string;
  at: number;
  /** data: URL (local) or an API address (server) */
  url: string;
  provider?: string;
  model?: string;
  dir?: string;
  secs?: number;
}

/** data: URL to Blob without fetch(), which a strict content security policy can block. */
export const dataUrlBlob = (u: string): Blob => {
  const i = u.indexOf(','), head = u.slice(5, i), b64 = /;base64/.test(head), raw = b64 ? atob(u.slice(i + 1)) : decodeURIComponent(u.slice(i + 1));
  const a = new Uint8Array(raw.length); for (let k = 0; k < raw.length; k++) a[k] = raw.charCodeAt(k);
  return new Blob([a], { type: head.split(';')[0] || 'application/octet-stream' });
};
/** Any image address the app holds (data: URL or an API address) to a Blob. */
export const urlBlob = async (u: string): Promise<Blob> => (u.startsWith('data:') ? dataUrlBlob(u) : (await fetch(u)).blob());

export const planSaveFile = async (blob: Blob, filename: string): Promise<'saved'> => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
};

/** Most providers take 16 reference images per request; the 3D model and the plan use two. */
export const PHOTO_MAX = 14;

export const shrinkPhoto = (file: Blob, max = 1536): Promise<string> => new Promise((res, rej) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
    res(c.toDataURL('image/jpeg', .88));
  };
  img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
  img.src = url;
});

// ---- local home: IndexedDB
const localDB = () => new Promise<IDBDatabase>((res, rej) => {
  try { const r = indexedDB.open('tomteplan', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
  catch (e) { rej(e); }
});
const local = {
  async list(project: string): Promise<StoredImage[]> {
    try { const db = await localDB(); return await new Promise(res => { const q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => res(((q.result || []) as StoredImage[]).filter(p => p.project === project).sort((a, b) => a.at - b.at)); q.onerror = () => res([]); }); }
    catch { return []; }
  },
  async put(p: StoredImage) { try { const db = await localDB(); db.transaction('photos', 'readwrite').objectStore('photos').put(p); } catch { /* storage unavailable */ } },
  async del(id: string) { try { const db = await localDB(); db.transaction('photos', 'readwrite').objectStore('photos').delete(id); } catch { /* storage unavailable */ } },
};

// ---- server home
const SERVER = 'server:';
const onServer = new Set<string>();
export const fromDto = (d: ImageDto): StoredImage => {
  onServer.add(d.id);
  return { id: d.id, project: SERVER + d.projectId, kind: d.kind || undefined, name: d.name, note: d.note || '', at: Date.parse(d.createdAt) || Date.now(), url: api.imageUrl(d.id),
    provider: d.render?.provider, model: d.render?.model, dir: d.render?.direction ?? undefined, secs: d.render?.seconds ?? undefined };
};

let serverProjectId: string | null = null;
/** Called by the app when the open project is (or stops being) a project saved on the server. */
export const setServerProject = (id: string | null) => { serverProjectId = id; };
export const serverProject = () => serverProjectId;
/** The scope key for a project's images: the server project when there is one, else the local name. */
export const imageScope = (project: { name?: string }) => (serverProjectId ? SERVER + serverProjectId : project.name || 'Tomteplan');

export const photoStore = {
  async list(scope: string): Promise<StoredImage[]> {
    if (!scope.startsWith(SERVER)) return local.list(scope);
    try { return (await api.listImages(scope.slice(SERVER.length))).map(fromDto).sort((a, b) => a.at - b.at); }
    catch { return []; }
  },
  async put(p: StoredImage): Promise<void> {
    if (!p.project.startsWith(SERVER)) return local.put(p);
    try {
      if (onServer.has(p.id)) await api.updateImage(p.id, { note: p.note ?? '' });
      else { await api.uploadImage(p.project.slice(SERVER.length), await urlBlob(p.url), { id: p.id, kind: p.kind ?? '', name: p.name ?? '', note: p.note ?? '' }); onServer.add(p.id); }
    } catch { /* the image stays on screen for this session; it is not stored */ }
  },
  async del(id: string): Promise<void> {
    if (onServer.has(id)) { onServer.delete(id); try { await api.deleteImage(id); } catch { /* already gone */ } return; }
    return local.del(id);
  },
};

/** When a local project is first saved to the server, its photos and renders go with it. Returns how many moved. */
export async function moveLocalImagesToServer(localScope: string, projectId: string): Promise<number> {
  let n = 0;
  for (const p of await local.list(localScope)) {
    try { await api.uploadImage(projectId, dataUrlBlob(p.url), { id: p.id, kind: p.kind ?? '', name: p.name ?? '', note: p.note ?? '' }); onServer.add(p.id); await local.del(p.id); n++; }
    catch { /* leave it in the browser */ }
  }
  return n;
}
