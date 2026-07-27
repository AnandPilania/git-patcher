import fs from 'node:fs/promises';
import path from 'node:path';
import { simpleGit } from 'simple-git';
import {
  HOME_DIR,
  PROJECTS_DIR,
  REGISTRY_FILE,
  hashPath,
  projectStorageDir,
  projectPatchesDir,
  projectMetaFile,
} from './paths.js';
import { ensureDir, readJson, writeJson } from './jsonStore.js';

export class ProjectNotFoundError extends Error {
  constructor(id) {
    super(`Project not found: ${id}`);
    this.name = 'ProjectNotFoundError';
  }
}

export class NotAGitRepoError extends Error {
  constructor(dir) {
    super(`Not a git repository (or no .git found): ${dir}`);
    this.name = 'NotAGitRepoError';
  }
}

async function loadRegistry() {
  return readJson(REGISTRY_FILE, { projects: {} });
}

async function saveRegistry(registry) {
  await ensureDir(HOME_DIR);
  await writeJson(REGISTRY_FILE, registry);
}

async function assertGitRepo(absPath) {
  const git = simpleGit(absPath);
  const isRepo = await git.checkIsRepo().catch(() => false);
  if (!isRepo) throw new NotAGitRepoError(absPath);
}

/**
 * Register a project (a git repo directory) for isolated tracking.
 * Each project gets its own storage namespace under ~/.git-patcher/projects/<id>
 * so patches/history from one project never leak into another, even if
 * two projects share a display name.
 */
export async function registerProject(dirPath, { name } = {}) {
  const absPath = path.resolve(dirPath);
  await assertGitRepo(absPath);

  const stat = await fs.stat(absPath).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error(`Path does not exist or is not a directory: ${absPath}`);
  }

  const id = hashPath(absPath);
  const registry = await loadRegistry();

  const existing = registry.projects[id];
  const project = {
    id,
    path: absPath,
    name: name || existing?.name || path.basename(absPath),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  registry.projects[id] = project;
  await saveRegistry(registry);

  await ensureDir(projectStorageDir(id));
  await ensureDir(projectPatchesDir(id));
  await writeJson(projectMetaFile(id), project);

  return project;
}

export async function listProjects() {
  const registry = await loadRegistry();
  return Object.values(registry.projects).sort(
    (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
  );
}

export async function getProject(id) {
  const registry = await loadRegistry();
  const project = registry.projects[id];
  if (!project) throw new ProjectNotFoundError(id);
  return project;
}

export async function getProjectByPath(dirPath) {
  const absPath = path.resolve(dirPath);
  const id = hashPath(absPath);
  return getProject(id);
}

export async function removeProject(id, { deleteStorage = true } = {}) {
  const registry = await loadRegistry();
  if (!registry.projects[id]) throw new ProjectNotFoundError(id);
  delete registry.projects[id];
  await saveRegistry(registry);

  if (deleteStorage) {
    await fs.rm(projectStorageDir(id), { recursive: true, force: true });
  }
}

export async function renameProject(id, newName) {
  const registry = await loadRegistry();
  const project = registry.projects[id];
  if (!project) throw new ProjectNotFoundError(id);
  project.name = newName;
  project.updatedAt = new Date().toISOString();
  registry.projects[id] = project;
  await saveRegistry(registry);
  await writeJson(projectMetaFile(id), project);
  return project;
}

export { PROJECTS_DIR };
