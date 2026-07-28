export {
  registerProject,
  listProjects,
  getProject,
  getProjectByPath,
  removeProject,
  renameProject,
  ProjectNotFoundError,
  NotAGitRepoError,
} from './registry.js';

export {
  getStatus,
  generateDiff,
  applyPatch,
  getFileDiffStat,
  getCurrentBranch,
  getCommitSha,
  checkApplyPreflight,
  checkBaseCompatibility,
  listRefs,
  getConflictDetails,
  resolveConflict,
} from './gitEngine.js';

export {
  savePatch,
  listPatches,
  getPatchText,
  deletePatch,
  markApplied,
  updatePatchMeta,
  copyPatchToProject,
  exportPatchBundle,
  importPatchBundle,
} from './patchManager.js';

export {
  HOME_DIR,
  PROJECTS_DIR,
  REGISTRY_FILE,
  hashPath,
  projectStorageDir,
  projectPatchesDir,
  projectMetaFile,
  projectHistoryFile,
} from './paths.js';
