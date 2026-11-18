// Shapes exchanged with the Tomteplan API. Kept in step with api/Tomteplan.Api/Contracts.cs.

/** The plan document as the planner saves it. The browser owns its meaning; the API stores it whole. */
export interface PlanDocument {
  name: string;
  items: unknown[];
  [key: string]: unknown;
}

export interface ProjectSummary { id: string; name: string; version: number; updatedAt: string }
export interface ProjectDto extends ProjectSummary { document: PlanDocument }
export interface ProjectVersionDto { version: number; name: string; savedAt: string }

export interface RenderDetails { provider: string; model: string; quality?: string | null; direction?: string | null; seconds?: number | null }
export interface ImageDto {
  id: string;
  projectId: string;
  /** "" = photo, "render" = AI render, "doc" = uploaded for a document page */
  kind: string;
  name: string;
  note: string;
  contentType: string;
  size: number;
  createdAt: string;
  render?: RenderDetails | null;
}

export interface RenderModel { id: string; name: string; maxReferenceImages: number; sizes: string[]; qualities: string[]; costHint?: string | null }
export interface RenderProviderInfo { id: string; name: string; keyHint: string; keyUrl: string; defaultModel: string; models: RenderModel[] }

export type RenderEvent =
  | { type: 'progress'; seconds: number }
  | { type: 'result'; images: { image?: ImageDto | null; dataUrl?: string | null }[] }
  | { type: 'error'; code: string; status?: number | null; message: string };

export interface UserDto { id: string; name: string; anonymous: boolean }
