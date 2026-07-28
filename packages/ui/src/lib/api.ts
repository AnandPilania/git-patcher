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
  CommitLogResult,
  CommitDiffResult,
  BlameEntry,
  StashEntry,
  DependencyStatus,
  CommitMessageSuggestion,
  LineEndingWarning,
  MultiRepoPatchEntry,
  MultiRepoPatchPart,
  MultiRepoApplyResult,
  GlobalSearchResult,
  VerifiedSignature,
  DiffOfDiffsResult,
} from '@/types';

const BASE = '/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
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
      scope: DiffScope;
      filePaths?: string[];
      contextLines?: number;
      base?: string;
      save?: boolean;
      name?: string;
      description?: string;
      tags?: string[];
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
    request<{ result: { filePath: string; resolved: boolean } }>(
      `/projects/${id}/conflicts/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(opts),
      }
    ),

  saveRawPatch: (
    id: string,
    opts: {
      patchText: string;
      scope?: DiffScope;
      filePaths?: string[];
      name?: string;
      description?: string;
      tags?: string[];
    }
  ) =>
    request<{ saved: PatchEntry }>(`/projects/${id}/saved-raw`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  applyPatch: (
    id: string,
    opts: {
      patchText: string;
      check?: boolean;
      reverse?: boolean;
      threeWay?: boolean;
      patchId?: string;
    }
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
    opts: { name?: string; description?: string; tags?: string[]; dependsOn?: string[] }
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
    request<{ result: ApplyResult; dependencyWarning: DependencyStatus | null }>(
      `/projects/${id}/saved/${patchId}/apply`,
      { method: 'POST', body: JSON.stringify(opts) }
    ),

  preflightCheck: (id: string, patchText: string) =>
    request<{ results: PreflightResult[] }>(`/projects/${id}/preflight`, {
      method: 'POST',
      body: JSON.stringify({ patchText }),
    }),

  getBaseCompatibility: (id: string, patchId: string) =>
    request<{ compatibility: BaseCompatibility; baseSha: string | null }>(
      `/projects/${id}/saved/${patchId}/base-compatibility`
    ),

  exportBundle: (id: string, patchId: string, opts: { sign?: boolean; keyId?: string } = {}) => {
    const params = new URLSearchParams();
    if (opts.sign) params.set('sign', 'true');
    if (opts.keyId) params.set('keyId', opts.keyId);
    const qs = params.toString();
    return request<{ bundle: PatchBundle }>(
      `/projects/${id}/saved/${patchId}/bundle${qs ? `?${qs}` : ''}`
    );
  },

  importBundle: (id: string, bundle: PatchBundle) =>
    request<{ saved: PatchEntry; verifiedSignature: VerifiedSignature | null }>(
      `/projects/${id}/import-bundle`,
      { method: 'POST', body: JSON.stringify({ bundle }) }
    ),

  createGist: (id: string, patchId: string, opts: { token: string; public?: boolean }) =>
    request<{ url: string; id: string }>(`/projects/${id}/saved/${patchId}/gist`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  browse: (path?: string) =>
    request<BrowseResult>(`/fs/browse${path ? `?path=${encodeURIComponent(path)}` : ''}`),

  getRoots: () => request<{ roots: FsRoot[] }>('/fs/roots'),

  getCommitLog: (id: string, opts: { skip?: number; limit?: number; filePath?: string } = {}) => {
    const params = new URLSearchParams();
    if (opts.skip) params.set('skip', String(opts.skip));
    if (opts.limit) params.set('limit', String(opts.limit));
    if (opts.filePath) params.set('filePath', opts.filePath);
    const qs = params.toString();
    return request<CommitLogResult>(`/projects/${id}/log${qs ? `?${qs}` : ''}`);
  },

  diffBetweenCommits: (id: string, shaA: string, shaB: string, contextLines?: number) =>
    request<CommitDiffResult>(
      `/projects/${id}/log/${shaA}/diff/${shaB}${contextLines ? `?contextLines=${contextLines}` : ''}`
    ),

  getBlame: (id: string, filePath: string, opts: { from?: number; to?: number } = {}) => {
    const params = new URLSearchParams({ filePath });
    if (opts.from) params.set('from', String(opts.from));
    if (opts.to) params.set('to', String(opts.to));
    return request<{ entries: BlameEntry[] }>(`/projects/${id}/blame?${params.toString()}`);
  },

  listStashes: (id: string) => request<{ stashes: StashEntry[] }>(`/projects/${id}/stash`),

  createStash: (
    id: string,
    opts: {
      message?: string;
      scope?: DiffScope;
      filePaths?: string[];
      includeUntracked?: boolean;
    } = {}
  ) =>
    request<{ result: { created: boolean; message: string } }>(`/projects/${id}/stash`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  diffStash: (id: string, index: number) =>
    request<{ patchText: string }>(`/projects/${id}/stash/${index}/diff`),

  applyStash: (id: string, index: number, pop = false) =>
    request<{ result: { success: boolean; message: string } }>(
      `/projects/${id}/stash/${index}/apply`,
      {
        method: 'POST',
        body: JSON.stringify({ pop }),
      }
    ),

  dropStash: (id: string, index: number) =>
    request<{ result: { dropped: boolean; index: number } }>(`/projects/${id}/stash/${index}`, {
      method: 'DELETE',
    }),

  stageHunks: (id: string, patchText: string) =>
    request<{ result: ApplyResult }>(`/projects/${id}/stage-hunks`, {
      method: 'POST',
      body: JSON.stringify({ patchText }),
    }),

  unstageHunks: (id: string, patchText: string) =>
    request<{ result: ApplyResult }>(`/projects/${id}/unstage-hunks`, {
      method: 'POST',
      body: JSON.stringify({ patchText }),
    }),

  amendCommit: (id: string, patchText: string, opts: { message?: string; force?: boolean } = {}) =>
    request<{ result: ApplyResult & { sha?: string } }>(`/projects/${id}/amend`, {
      method: 'POST',
      body: JSON.stringify({ patchText, ...opts }),
    }),

  getPatchDependencies: (id: string, patchId: string) =>
    request<{ status: DependencyStatus }>(`/projects/${id}/saved/${patchId}/dependencies`),

  getApplyOrder: (id: string, patchIds: string[]) =>
    request<{ order: string[] }>(`/projects/${id}/saved/apply-order`, {
      method: 'POST',
      body: JSON.stringify({ patchIds }),
    }),

  diffTwoSavedPatches: (id: string, patchIdA: string, patchIdB: string) =>
    request<DiffOfDiffsResult>(`/projects/${id}/saved/${patchIdA}/diff-against/${patchIdB}`),

  suggestCommitMessage: (id: string, opts: { patchId?: string; stats?: DiffStat[] }) =>
    request<{ suggestion: CommitMessageSuggestion }>(`/projects/${id}/suggest-message`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  checkLineEndings: (id: string, patchText: string) =>
    request<{ warnings: LineEndingWarning[] }>(`/projects/${id}/line-ending-check`, {
      method: 'POST',
      body: JSON.stringify({ patchText }),
    }),

  generateMultiRepoDiff: (
    requests: {
      projectId: string;
      scope?: DiffScope;
      filePaths?: string[];
      contextLines?: number;
      base?: string;
    }[]
  ) =>
    request<{ parts: MultiRepoPatchPart[] }>('/multi-repo/diff', {
      method: 'POST',
      body: JSON.stringify({ requests }),
    }),

  saveMultiRepoPatch: (opts: {
    name?: string;
    description?: string;
    tags?: string[];
    parts: MultiRepoPatchPart[];
  }) =>
    request<{ entry: MultiRepoPatchEntry }>('/multi-repo', {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  listMultiRepoPatches: () => request<{ entries: MultiRepoPatchEntry[] }>('/multi-repo'),

  getMultiRepoPatch: (id: string) =>
    request<{ entry: MultiRepoPatchEntry; parts: MultiRepoPatchPart[] }>(`/multi-repo/${id}`),

  applyMultiRepoPatch: (
    id: string,
    opts: { check?: boolean; reverse?: boolean; threeWay?: boolean } = {}
  ) =>
    request<{ results: MultiRepoApplyResult[] }>(`/multi-repo/${id}/apply`, {
      method: 'POST',
      body: JSON.stringify(opts),
    }),

  deleteMultiRepoPatch: (id: string) =>
    request<{ deleted: MultiRepoPatchEntry }>(`/multi-repo/${id}`, { method: 'DELETE' }),

  searchAllPatches: (q: string) =>
    request<{ results: GlobalSearchResult[] }>(`/search?q=${encodeURIComponent(q)}`),

  setWebhookUrl: (id: string, webhookUrl: string | null) =>
    request<{ project: Project }>(`/projects/${id}/webhook`, {
      method: 'PATCH',
      body: JSON.stringify({ webhookUrl }),
    }),

  isGpgAvailable: () => request<{ available: boolean }>('/system/gpg-available'),
};
