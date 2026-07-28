import { nanoid } from 'nanoid';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getProject } from './registry.js';
import { generateDiff, getFileDiffStat, applyPatch, getCommitSha } from './gitEngine.js';
import { ensureDir, readJson, writeJson } from './jsonStore.js';
import { HOME_DIR } from './paths.js';

const MULTI_REPO_DIR = path.join(HOME_DIR, 'multi-repo-patches');
const MULTI_REPO_INDEX_FILE = path.join(MULTI_REPO_DIR, 'index.json');

async function loadIndex() {
  return readJson(MULTI_REPO_INDEX_FILE, { entries: [] });
}

async function saveIndex(index) {
  await writeJson(MULTI_REPO_INDEX_FILE, index);
}

export async function generateMultiRepoDiff(requests) {
  if (!requests || !requests.length) {
    throw new Error('At least one project request is required');
  }

  const parts = [];
  for (const req of requests) {
    const project = await getProject(req.projectId);
    const { scope = 'all', filePaths = [], contextLines = 3, base = null } = req;

    const patchText = await generateDiff(project.path, { scope, filePaths, contextLines, base });
    const stats = await getFileDiffStat(project.path, { scope, filePaths, base }).catch(() => []);
    const baseSha = await getCommitSha(
      project.path,
      base && base.trim() ? base.trim() : 'HEAD'
    ).catch(() => null);

    parts.push({
      projectId: project.id,
      projectName: project.name,
      scope,
      filePaths,
      patchText,
      stats,
      baseSha,
    });
  }

  return { parts };
}

export async function saveMultiRepoPatch({ name, description, tags, parts } = {}) {
  if (!parts || !parts.length) throw new Error('parts is required and must be non-empty');

  const id = nanoid(10);
  const createdAt = new Date().toISOString();
  const dir = MULTI_REPO_DIR;
  await ensureDir(dir);

  const partFiles = [];
  for (const part of parts) {
    const fileName = `${id}-${part.projectId}.patch`;
    await fs.writeFile(path.join(dir, fileName), part.patchText, 'utf8');
    partFiles.push({
      projectId: part.projectId,
      projectName: part.projectName,
      scope: part.scope,
      filePaths: part.filePaths || [],
      fileName,
      baseSha: part.baseSha || null,
      stats: part.stats || null,
    });
  }

  const entry = {
    id,
    name: name || `multi-repo-${id}`,
    description: description || '',
    tags: Array.isArray(tags) ? [...new Set(tags.map((t) => String(t).trim().toLowerCase()))] : [],
    parts: partFiles,
    createdAt,
  };

  const index = await loadIndex();
  index.entries.unshift(entry);
  await saveIndex(index);

  return entry;
}

export async function listMultiRepoPatches() {
  const index = await loadIndex();
  return index.entries;
}

export async function getMultiRepoPatch(id) {
  const index = await loadIndex();
  const entry = index.entries.find((e) => e.id === id);
  if (!entry) throw new Error(`Multi-repo patch not found: ${id}`);

  const parts = [];
  for (const part of entry.parts) {
    const text = await fs.readFile(path.join(MULTI_REPO_DIR, part.fileName), 'utf8');
    parts.push({ ...part, patchText: text });
  }

  return { entry, parts };
}

export async function applyMultiRepoPatch(id, options = {}) {
  const { parts } = await getMultiRepoPatch(id);
  const results = [];

  for (const part of parts) {
    const project = await getProject(part.projectId).catch(() => null);
    if (!project) {
      results.push({
        projectId: part.projectId,
        success: false,
        message: 'Project no longer registered',
      });
      continue;
    }
    const result = await applyPatch(project.path, part.patchText, options);
    results.push({ projectId: part.projectId, projectName: project.name, ...result });
  }

  return results;
}

export async function deleteMultiRepoPatch(id) {
  const index = await loadIndex();
  const idx = index.entries.findIndex((e) => e.id === id);
  if (idx === -1) throw new Error(`Multi-repo patch not found: ${id}`);
  const [entry] = index.entries.splice(idx, 1);
  await saveIndex(index);

  for (const part of entry.parts) {
    await fs.rm(path.join(MULTI_REPO_DIR, part.fileName), { force: true });
  }

  return entry;
}
