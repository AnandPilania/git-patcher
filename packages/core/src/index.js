export {
  registerProject,
  listProjects,
  getProject,
  getProjectByPath,
  removeProject,
  renameProject,
  setWebhookUrl,
  notifyWebhook,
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
  getCommitLog,
  diffBetweenCommits,
  getCommitDiffStat,
  stageHunks,
  unstageHunks,
  amendCommit,
  getBlame,
  checkLineEndingRisk,
} from './gitEngine.js';

export { signText, verifyText, isGpgAvailable } from './gpgSigner.js';

export { listStashes, createStash, dropStash, applyStash, diffStash } from './stashManager.js';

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
  checkDependenciesSatisfied,
  getApplyOrder,
  searchAllPatches,
  diffTwoSavedPatches,
} from './patchManager.js';

export { suggestCommitMessage } from './commitMessageGen.js';

export {
  generateMultiRepoDiff,
  saveMultiRepoPatch,
  listMultiRepoPatches,
  getMultiRepoPatch,
  applyMultiRepoPatch,
  deleteMultiRepoPatch,
} from './multiRepoPatch.js';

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
