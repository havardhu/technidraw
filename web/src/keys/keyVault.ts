// The user's own API keys for image providers, kept in this browser only.
//
// Each key is encrypted (AES-GCM) with a Web Crypto key that is created as non-extractable and stored in
// IndexedDB. That protects against someone copying browser storage or a project file. It cannot protect
// against a malicious script running inside the page, because the page itself must be able to use the key;
// the content security policy (vite.config.ts) is what limits that.
//
// Keys are never written to the project file or to localStorage, and the API only ever sees a key in the
// header of a render request.

const DB = 'tomteplan-keys', STORE = 'vault', MASTER = '__master__';

interface Sealed { id: string; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer; last4: string; savedAt: number }
export interface KeyInfo { provider: string; last4: string; savedAt: number }

const open = () => new Promise<IDBDatabase>((res, rej) => {
  try {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  } catch (e) { rej(e); }
});
const tx = async <T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((res, rej) => { const q = run(db.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
};

async function master(): Promise<CryptoKey> {
  const have = await tx<{ id: string; key: CryptoKey } | undefined>('readonly', s => s.get(MASTER));
  if (have && have.key) return have.key;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false /* not extractable */, ['encrypt', 'decrypt']);
  await tx('readwrite', s => s.put({ id: MASTER, key }));
  return key;
}

// held only while the tab is open, used when IndexedDB or Web Crypto is unavailable (private windows on some browsers)
const memory = new Map<string, string>();
const supported = () => typeof indexedDB !== 'undefined' && typeof crypto !== 'undefined' && !!crypto.subtle;

export const keyVault = {
  /** True when keys survive a reload (encrypted storage works here). */
  persistent: supported,

  async set(provider: string, key: string): Promise<KeyInfo> {
    const clean = key.trim(), info = { provider, last4: clean.slice(-4), savedAt: Date.now() };
    if (!clean) throw new Error('Empty key');
    try {
      if (!supported()) throw new Error('unsupported');
      const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await master(), new TextEncoder().encode(clean));
      await tx('readwrite', s => s.put({ id: provider, iv, data, last4: info.last4, savedAt: info.savedAt } satisfies Sealed));
      memory.delete(provider);
    } catch { memory.set(provider, clean); }
    return info;
  },

  /** The key itself. Call this only at the moment a request needs it; never keep the result in React state. */
  async get(provider: string): Promise<string | null> {
    if (memory.has(provider)) return memory.get(provider)!;
    try {
      if (!supported()) return null;
      const rec = await tx<Sealed | undefined>('readonly', s => s.get(provider));
      if (!rec) return null;
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, await master(), rec.data);
      return new TextDecoder().decode(plain);
    } catch { return null; }
  },

  /** What may be shown on screen: which providers have a key, and its last four characters. */
  async list(): Promise<KeyInfo[]> {
    const out: KeyInfo[] = [...memory].map(([provider, k]) => ({ provider, last4: k.slice(-4), savedAt: 0 }));
    try {
      if (supported()) {
        const all = await tx<Sealed[]>('readonly', s => s.getAll());
        all.filter(r => r.id !== MASTER && !memory.has(r.id)).forEach(r => out.push({ provider: r.id, last4: r.last4, savedAt: r.savedAt }));
      }
    } catch { /* nothing stored */ }
    return out;
  },

  async forget(provider: string): Promise<void> {
    memory.delete(provider);
    try { if (supported()) await tx('readwrite', s => s.delete(provider)); } catch { /* nothing stored */ }
  },
};
