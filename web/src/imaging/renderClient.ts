// Rendering through the API. The front end knows nothing about any particular image service: the list of
// providers and models comes from the API, and a render is one request that carries the user's own key.
import { api, ApiError } from '../api/client';
import type { RenderEvent, RenderProviderInfo } from '../api/types';
import { keyVault } from '../keys/keyVault';
import { fromDto, type StoredImage } from './files';

let cached: Promise<RenderProviderInfo[]> | null = null;
/** The providers the API offers. Cached for the session; pass true to ask again (after the API comes up). */
export const renderProviders = (refresh = false): Promise<RenderProviderInfo[]> => {
  if (!cached || refresh) cached = api.renderProviders().catch(e => { cached = null; throw e; });
  return cached;
};

export interface RenderRequest {
  provider: string;
  model: string;
  quality: string;
  size: string;
  prompt: string;
  /** reference images in order: 3D base image, plan, then photos */
  images: Blob[];
  direction?: string;
  /** when set, the API saves the result as an image of this project */
  projectId?: string | null;
  /** scope key used for a result the API did not save (local project) */
  localScope: string;
  onProgress?: (seconds: number) => void;
  signal?: AbortSignal;
}
export interface RenderedImage extends StoredImage { saved: boolean }

export async function renderImage(r: RenderRequest): Promise<RenderedImage[]> {
  const key = await keyVault.get(r.provider);
  if (!key) throw new ApiError('No API key saved for this provider.', 0, 'no-key');
  const fd = new FormData();
  fd.append('provider', r.provider); fd.append('model', r.model); fd.append('quality', r.quality || 'auto'); fd.append('size', r.size);
  fd.append('prompt', r.prompt); fd.append('direction', r.direction ?? '');
  if (r.projectId) fd.append('projectId', r.projectId);
  r.images.forEach((b, i) => fd.append('images', b, `image-${i + 1}.${/jpe?g/.test(b.type) ? 'jpg' : 'png'}`));

  const started = Date.now();
  let result: Extract<RenderEvent, { type: 'result' }> | null = null, failure: Extract<RenderEvent, { type: 'error' }> | null = null;
  await api.render(fd, key, e => {
    if (e.type === 'progress') r.onProgress?.(e.seconds);
    else if (e.type === 'result') result = e;
    else if (e.type === 'error') failure = e;
  }, r.signal);
  if (failure) { const f = failure as Extract<RenderEvent, { type: 'error' }>; throw new ApiError(f.message, f.status ?? 0, f.code); }
  if (!result) throw new ApiError('The API closed the connection before the render finished.', 0, 'network');
  const secs = Math.round((Date.now() - started) / 1000), now = Date.now();
  return (result as Extract<RenderEvent, { type: 'result' }>).images.map((x, i) => {
    if (x.image) return { ...fromDto(x.image), secs: x.image.render?.seconds ?? secs, saved: true };
    return { id: 'rd' + now.toString(36) + i, project: r.localScope, kind: 'render', url: x.dataUrl || '', at: now, note: '', provider: r.provider, model: r.model, dir: r.direction, secs, saved: false };
  });
}

/** A message for the person, from whatever went wrong. t picks the language. */
export function renderErrorText(e: unknown, t: (en: string, no: string) => string): string {
  const err = e as Partial<ApiError> & { message?: string };
  if (err.code === 'network') return t('Could not reach the Tomteplan API. Is it running?', 'Fikk ikke kontakt med Tomteplan-API-et. Kjører det?');
  if (err.code === 'no-key') return t('Add your API key for this provider first.', 'Legg inn API-nøkkelen for denne leverandøren først.');
  if (err.code === 'invalid-key' || err.status === 401) return t('The provider did not accept the API key. Check it in the key settings.', 'Leverandøren godtok ikke API-nøkkelen. Sjekk den i nøkkelinnstillingene.');
  if (err.code === 'forbidden' || err.status === 403) return t('The provider refused: ', 'Leverandøren avviste: ') + (err.message || '') + t(' (some image models need a verified organisation).', ' (noen bildemodeller krever en verifisert organisasjon).');
  if (err.code === 'rate-limited' || err.status === 429) return t('The provider says too many requests or no credit left: ', 'Leverandøren sier for mange forespørsler eller tom kreditt: ') + (err.message || '');
  return t('The render failed: ', 'Bildet kunne ikke lages: ') + (err.message || String(e));
}
