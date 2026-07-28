export interface Project {
  id: string
  path: string
  name: string
  createdAt: string
  updatedAt: string
}

export interface StatusFile {
  path: string
  index: string
  workingDir: string
  isNew: boolean
  isDeleted: boolean
  isModified: boolean
  isRenamed: boolean
  isStaged: boolean
  isConflicted: boolean
}

export interface ProjectStatus {
  current: string | null
  tracking: string | null
  ahead: number
  behind: number
  isClean: boolean
  files: StatusFile[]
}

export interface DiffStat {
  file: string
  added: number | null
  removed: number | null
  binary: boolean
}

export type DiffScope = 'all' | 'staged' | 'unstaged' | 'files'

export interface PatchEntry {
  id: string
  name: string
  description?: string
  tags?: string[]
  scope: DiffScope
  filePaths: string[]
  fileName: string
  baseSha?: string | null
  stats: DiffStat[] | null
  sizeBytes: number
  createdAt: string
  appliedAt?: string
  lastApplyResult?: { success: boolean; message: string }
}

export interface PatchBundle {
  bundleFormatVersion: number
  exportedAt: string
  patch: {
    name: string
    description: string
    tags: string[]
    scope: DiffScope
    filePaths: string[]
    baseSha: string | null
    stats: DiffStat[] | null
    createdAt: string
  }
  patchText: string
  checksum: string
}

export type BaseCompatibilityStatus = 'same' | 'descendant' | 'ancestor' | 'diverged' | 'unknown'

export interface BaseCompatibility {
  status: BaseCompatibilityStatus
  currentSha: string | null
}

export type PreflightFileStatus = 'clean' | 'missing' | 'diverged' | 'conflict'

export interface PreflightResult {
  filePath: string
  status: PreflightFileStatus
  detail?: string
}

export interface RefsResult {
  branches: string[]
  tags: string[]
  current: string | null
}

export interface ConflictDetails {
  filePath: string
  base: string | null
  ours: string | null
  theirs: string | null
  current: string | null
}

export interface ApplyResult {
  success: boolean
  message: string
  stdout?: string
  stderr?: string
  code?: number
}

export interface BrowseResult {
  current: string
  parent: string | null
  isGitRepo: boolean
  directories: string[]
}

export interface FsRoot {
  path: string
  label: string
}
