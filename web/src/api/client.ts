// Thin typed client for the Tomteplan API. One setting decides where it lives: VITE_API_URL.
// Empty means same origin (/api), which covers the dev proxy and single-address hosting.
import type { ImageDto, PlanDocument, ProjectDto, ProjectSummary, ProjectVersionDto, RenderEvent, RenderProviderInfo, UserDto } from './types';

const trim = (s: string | undefined) => (s ?? '').replace(/\/+$/, '');
export const API_URL = trim(import.meta.env.VITE_API_URL);
/** Long render requests may go straight to the API's own address (see docs/hosting.md). */
export const RENDER_URL = trim(import.meta.env.VITE_RENDER_URL) || API_URL;

export class ApiError extends Error {
  constructor(message: string, public status: number, public code: string = 'api', public body: unknown = null) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}, base = API_URL): Promise<T> {
  let res: Response;
  try { res = await fetch(base + path, init); }
  catch (e) { throw new ApiError('Could not reach the Tomteplan API.', 0, 'network'); }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) throw new ApiError((body && (body.message || body.title)) || res.statusText || 'HTTP ' + res.status, res.status, (body && body.error) || 'api', body);
  return body as T;
}
const json = (method: string, data: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

export const KEY_HEADER = 'X-Provider-Key';

export const api = {
  health: () => request<{ status: string }>('/api/health'),
  me: () => request<UserDto>('/api/me'),

  listProjects: () => request<ProjectSummary[]>('/api/projects'),
  getProject: (id: string) => request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}`),
  createProject: (name: string, document: PlanDocument) => request<ProjectDto>('/api/projects', json('POST', { name, document })),
  /** Fails with status 409 (code "conflict") when someone else saved a newer version. */
  saveProject: (id: string, name: string, document: PlanDocument, version: number) =>
    request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}`, json('PUT', { name, document, version })),
  deleteProject: (id: string) => request<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listVersions: (id: string) => request<ProjectVersionDto[]>(`/api/projects/${encodeURIComponent(id)}/versions`),
  getVersion: (id: string, version: number) => request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}/versions/${version}`),

  listImages: (projectId: string) => request<ImageDto[]>(`/api/projects/${encodeURIComponent(projectId)}/images`),
  uploadImage: (projectId: string, file: Blob, meta: { id?: string; kind?: string; name?: string; note?: string; createdAt?: number } = {}) => {
    const fd = new FormData();
    fd.append('file', file, meta.name || 'image');
    if (meta.id) fd.append('id', meta.id);
    fd.append('kind', meta.kind ?? '');
    fd.append('name', meta.name ?? '');
    fd.append('note', meta.note ?? '');
    return request<ImageDto>(`/api/projects/${encodeURIComponent(projectId)}/images`, { method: 'POST', body: fd });
  },
  updateImage: (id: string, patch: { note?: string }) => request<ImageDto>(`/api/images/${encodeURIComponent(id)}`, json('PATCH', patch)),
  deleteImage: (id: string) => request<void>(`/api/images/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  imageUrl: (id: string) => `${API_URL}/api/images/${encodeURIComponent(id)}`,

  renderProviders: () => request<RenderProviderInfo[]>('/api/render/providers'),
  validateKey: (provider: string, key: string) =>
    request<{ ok: boolean; message?: string | null }>('/api/render/validate-key', { ...json('POST', { provider }), headers: { 'Content-Type': 'application/json', [KEY_HEADER]: key } }),

  /**
   * Make a render. The request stays open while the provider works; the API streams one JSON object per line:
   * progress events, then a result or an error. The key travels in a header and is not stored by the API.
   */
  async render(form: FormData, key: string, onEvent: (e: RenderEvent) => void, signal?: AbortSignal): Promise<void> {
    let res: Response;
    try { res = await fetch(RENDER_URL + '/api/renders', { method: 'POST', body: form, headers: { [KEY_HEADER]: key }, signal }); }
    catch (e: any) { if (e && e.name === 'AbortError') throw new ApiError('Cancelled', 0, 'cancelled'); throw new ApiError('Could not reach the Tomteplan API.', 0, 'network'); }
    if (!res.ok || !res.body) {
      let body: any = null; try { body = await res.json(); } catch { /* ignore */ }
      throw new ApiError((body && (body.message || body.title)) || 'HTTP ' + res.status, res.status, (body && body.error) || 'api', body);
    }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '';
    const flush = (line: string) => { const s = line.trim(); if (s) onEvent(JSON.parse(s) as RenderEvent); };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) { flush(buf.slice(0, nl)); buf = buf.slice(nl + 1); }
      }
      flush(buf);
    } catch (e: any) {
      if (e && e.name === 'AbortError') throw new ApiError('Cancelled', 0, 'cancelled');
      if (e instanceof ApiError) throw e;
      throw new ApiError('The connection to the API was lost while rendering.', 0, 'network');
    }
  },
};
