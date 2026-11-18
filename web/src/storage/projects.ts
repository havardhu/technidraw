// Where the open project lives. A project always works locally (browser draft + .json files, as before).
// It can also be saved on the server; the link below remembers which server project the draft belongs to.
import { api, ApiError } from '../api/client';
import type { PlanDocument, ProjectDto } from '../api/types';

export interface ServerLink { id: string; version: number; name: string; savedAt: string }

const KEY = 'tomteplan.server';
export const loadLink = (): ServerLink | null => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.id ? v : null; } catch { return null; } };
export const storeLink = (l: ServerLink | null) => { try { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ } };
export const linkOf = (p: ProjectDto): ServerLink => ({ id: p.id, version: p.version, name: p.name, savedAt: p.updatedAt });

/** The plan as it is stored on the server: the whole project document, as in a saved .json file. */
export const toDocument = (project: Record<string, unknown>): PlanDocument => project as PlanDocument;

export async function saveToServer(project: Record<string, unknown>, link: ServerLink | null): Promise<ProjectDto> {
  const name = String(project.name || 'Tomteplan'), doc = toDocument(project);
  return link ? api.saveProject(link.id, name, doc, link.version) : api.createProject(name, doc);
}
export const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;
export const isOffline = (e: unknown) => e instanceof ApiError && e.code === 'network';
