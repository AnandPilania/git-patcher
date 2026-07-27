import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const HOME_DIR = path.join(os.homedir(), '.git-patcher');
export const PROJECTS_DIR = path.join(HOME_DIR, 'projects');
export const REGISTRY_FILE = path.join(HOME_DIR, 'registry.json');

export function hashPath(absolutePath) {
  return crypto.createHash('sha256').update(absolutePath).digest('hex').slice(0, 16);
}

export function projectStorageDir(projectId) {
  return path.join(PROJECTS_DIR, projectId);
}

export function projectPatchesDir(projectId) {
  return path.join(projectStorageDir(projectId), 'patches');
}

export function projectMetaFile(projectId) {
  return path.join(projectStorageDir(projectId), 'meta.json');
}

export function projectHistoryFile(projectId) {
  return path.join(projectStorageDir(projectId), 'history.json');
}
