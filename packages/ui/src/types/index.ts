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

export interface RootEntry {
    path: string
    label: string
}

export interface PatchEntry {
    id: string
    name: string
    scope: DiffScope
    filePaths: string[]
    fileName: string
    stats: DiffStat[] | null
    sizeBytes: number
    createdAt: string
    appliedAt?: string
    lastApplyResult?: { success: boolean; message: string }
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
