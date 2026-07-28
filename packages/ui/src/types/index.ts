export interface Project {
  id: string;
  path: string;
  name: string;
  webhookUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StatusFile {
  path: string;
  index: string;
  workingDir: string;
  isNew: boolean;
  isDeleted: boolean;
  isModified: boolean;
  isRenamed: boolean;
  isStaged: boolean;
  isConflicted: boolean;
}

export interface ProjectStatus {
  current: string | null;
  tracking: string | null;
  ahead: number;
  behind: number;
  isClean: boolean;
  files: StatusFile[];
}

export interface DiffStat {
  file: string;
  added: number | null;
  removed: number | null;
  binary: boolean;
}

export type DiffScope = 'all' | 'staged' | 'unstaged' | 'files';

export interface PatchEntry {
  id: string;
  name: string;
  description?: string;
  tags?: string[];
  scope: DiffScope;
  filePaths: string[];
  fileName: string;
  baseSha?: string | null;
  stats: DiffStat[] | null;
  sizeBytes: number;
  dependsOn?: string[];
  createdAt: string;
  appliedAt?: string;
  lastApplyResult?: { success: boolean; message: string };
}

export interface PatchBundle {
  bundleFormatVersion: number;
  exportedAt: string;
  patch: {
    name: string;
    description: string;
    tags: string[];
    scope: DiffScope;
    filePaths: string[];
    baseSha: string | null;
    stats: DiffStat[] | null;
    dependsOn?: string[];
    createdAt: string;
  };
  patchText: string;
  checksum: string;
  signature?: string | null;
}

export type BaseCompatibilityStatus = 'same' | 'descendant' | 'ancestor' | 'diverged' | 'unknown';

export interface BaseCompatibility {
  status: BaseCompatibilityStatus;
  currentSha: string | null;
}

export type PreflightFileStatus = 'clean' | 'missing' | 'diverged' | 'conflict';

export interface PreflightResult {
  filePath: string;
  status: PreflightFileStatus;
  detail?: string;
}

export interface RefsResult {
  branches: string[];
  tags: string[];
  current: string | null;
}

export interface ConflictDetails {
  filePath: string;
  base: string | null;
  ours: string | null;
  theirs: string | null;
  current: string | null;
}

export interface ApplyResult {
  success: boolean;
  message: string;
  stdout?: string;
  stderr?: string;
  code?: number;
}

export interface BrowseResult {
  current: string;
  parent: string | null;
  isGitRepo: boolean;
  directories: string[];
}

export interface FsRoot {
  path: string;
  label: string;
}

export interface CommitLogEntry {
  sha: string;
  abbrevSha: string;
  authorName: string;
  authorEmail: string;
  date: string;
  subject: string;
  refs: string[];
}

export interface CommitLogResult {
  commits: CommitLogEntry[];
  hasMore: boolean;
}

export interface CommitDiffResult {
  patchText: string;
  stats: DiffStat[];
}

export interface BlameEntry {
  line: number;
  sha: string;
  abbrevSha: string;
  author: string | null;
  authorEmail: string | null;
  date: string | null;
  summary: string | null;
  content: string | null;
}

export interface StashEntry {
  ref: string;
  index: number;
  sha: string;
  authorName: string;
  date: string;
  message: string;
}

export interface DependencyStatus {
  satisfied: boolean;
  missing: string[];
  unapplied: { id: string; name: string }[];
}

export interface CommitMessageSuggestion {
  subject: string;
  type: string;
  scope: string | null;
  fileCount?: number;
}

export type LineEndingIssue =
  'mixed-line-endings' | 'crlf-conflicts-with-gitattributes' | 'crlf-no-gitattributes';

export interface LineEndingWarning {
  filePath: string;
  issue: LineEndingIssue;
  detail: string;
  gitattributes: string | null;
}

export interface MultiRepoPatchPart {
  projectId: string;
  projectName: string;
  scope: DiffScope;
  filePaths: string[];
  fileName?: string;
  baseSha: string | null;
  stats: DiffStat[] | null;
  patchText?: string;
}

export interface MultiRepoPatchEntry {
  id: string;
  name: string;
  description: string;
  tags: string[];
  parts: MultiRepoPatchPart[];
  createdAt: string;
}

export interface MultiRepoApplyResult extends ApplyResult {
  projectId: string;
  projectName?: string;
}

export interface GlobalSearchResult {
  projectId: string;
  projectName: string;
  entry: PatchEntry;
}

export interface VerifiedSignature {
  valid: boolean;
  signerKeyId: string | null;
  signerUid: string | null;
}

export interface DiffOfDiffsResult {
  labelA: string;
  labelB: string;
  diffText: string;
}
