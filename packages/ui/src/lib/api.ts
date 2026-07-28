import type {
  Project,
  ProjectStatus,
  DiffStat,
  DiffScope,
  PatchEntry,
  ApplyResult,
  BrowseResult,
  RefsResult,
  ConflictDetails,
  PatchBundle,
  BaseCompatibility,
  PreflightResult,
  FsRoot,
} from '@/types'

const BASE = '/api'

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })

  if (!res.ok) {
    let message = `Request failed: ${res.status}`
    try {
      const body = await res.json()
      if (body?.error) message = body.error
    } catch {
      // ignore parse errors
    }
    throw new Error(message)
  }

  if (res.status === 204) return undefined as T
  return res.json()
}

export const api = {
  health: () => request<{ ok: boolean }>('/health'),

  listProjects: () => request<{ projects: Project[] }>('/projects'),

  registerProject: (path: string, name?: string) =>
    request<{ project: Project }>('/projects', {
      method: 'POST',
      body: JSON.stringify({ path, name }),
    }),

  getProject: (id: string) => request<{ project: Project }>(`/projects/${id}`),

  getProjectStatus: (id: string) => request<{ status: ProjectStatus }>(`/projects/${id}/status`),

  renameProject: (id: string, name: string) =>
    request<{ project: Project }>(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),

  removeProject: (id: string, keepStorage = false) =>
    request<void>(`/projects/${id}?keepStorage=${keepStorage}`, { method: 'DELETE' }),

  generateDiff: (
    id: string,
    opts: {
      scope: DiffScope
      filePaths?: string[]
      contextLines?: number
      base?: string
      save?: boolean
      name?: string
      description?: string
      tags?: string[]
    }
  ) =>
    request<{ patchText: string; stats: DiffStat[]; saved: PatchEntry | null }>(
      `/projects/${id}/diff`,
      { method: 'POST', body: JSON.stringify(opts) }
    ),

  getRefs: (id: string) => request<{ refs: RefsResult }>(`/projects/${id}/refs`),

  getConflictDetails: (id: string, filePath: string) =>
    request<{ details: ConflictDetails }>(
      `/projects/${id}/conflicts?filePath=${encodeURIComponent(filePath)}`
    ),

  resolveConflict: (
    id: string,
    opts: { filePath: string; side?: 'ours' | 'theirs'; content?: string }
  ) =>
    request<{ result: { filePath: string; resolved: boolean } }>(`/projects/${id}/conflicts/resolve`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  saveRawPatch: (
    id: string,
    opts: {
      patchText: string
      scope?: DiffScope
      filePaths?: string[]
      name?: string
      description?: string
      tags?: string[]
    }
  ) =>
    request<{ saved: PatchEntry }>(`/projects/${id}/saved-raw`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  applyPatch: (
    id: string,
    opts: { patchText: string; check?: boolean; reverse?: boolean; threeWay?: boolean; patchId?: string }
  ) =>
    request<{ result: ApplyResult }>(`/projects/${id}/apply`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  listSavedPatches: (id: string) => request<{ patches: PatchEntry[] }>(`/projects/${id}/saved`),

  getSavedPatch: (id: string, patchId: string) =>
    request<{ entry: PatchEntry; patchText: string }>(`/projects/${id}/saved/${patchId}`),

  deleteSavedPatch: (id: string, patchId: string) =>
    request<{ deleted: PatchEntry }>(`/projects/${id}/saved/${patchId}`, { method: 'DELETE' }),

  updateSavedPatchMeta: (
    id: string,
    patchId: string,
    opts: { name?: string; description?: string; tags?: string[] }
  ) =>
    request<{ entry: PatchEntry }>(`/projects/${id}/saved/${patchId}`, {
      method: 'PATCH',
      body: JSON.stringify(opts),
    }),

  copyPatchToProject: (id: string, patchId: string, targetId: string) =>
    request<{ entry: PatchEntry }>(`/projects/${id}/saved/${patchId}/copy-to/${targetId}`, {
      method: 'POST',
    }),

  applySavedPatch: (
    id: string,
    patchId: string,
    opts: { check?: boolean; reverse?: boolean; threeWay?: boolean } = {}
  ) =>
    request<{ result: ApplyResult }>(`/projects/${id}/saved/${patchId}/apply`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  preflightCheck: (id: string, patchText: string) =>
    request<{ results: PreflightResult[] }>(`/projects/${id}/preflight`, {
      method: 'POST',
      body: JSON.stringify({ patchText }),
    }),

  getBaseCompatibility: (id: string, patchId: string) =>
    request<{ compatibility: BaseCompatibility; baseSha: string | null }>(
      `/projects/${id}/saved/${patchId}/base-compatibility`
    ),

  exportBundle: (id: string, patchId: string) =>
    request<{ bundle: PatchBundle }>(`/projects/${id}/saved/${patchId}/bundle`),

  importBundle: (id: string, bundle: PatchBundle) =>
    request<{ saved: PatchEntry }>(`/projects/${id}/import-bundle`, {
      method: 'POST',
      body: JSON.stringify({ bundle }),
    }),

  createGist: (id: string, patchId: string, opts: { token: string; public?: boolean }) =>
    request<{ url: string; id: string }>(`/projects/${id}/saved/${patchId}/gist`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  browse: (path?: string) =>
    request<BrowseResult>(`/fs/browse${path ? `?path=${encodeURIComponent(path)}` : ''}`),

  getRoots: () => request<{ roots: FsRoot[] }>('/fs/roots'),
}
