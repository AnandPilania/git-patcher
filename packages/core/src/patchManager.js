import fs from 'node:fs/promises';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { projectPatchesDir, projectHistoryFile } from './paths.js';
import { ensureDir, readJson, writeJson } from './jsonStore.js';
import { getProject } from './registry.js';

async function loadHistory(projectId) {
  return readJson(projectHistoryFile(projectId), { entries: [] });
}

async function saveHistory(projectId, history) {
  await writeJson(projectHistoryFile(projectId), history);
}

/**
 * Persist a generated patch under the project's isolated storage dir and
 * record it in that project's history log. Returns the saved patch entry.
 */
export async function savePatch(projectId, { name, scope, filePaths, patchText, stats } = {}) {
  await getProject(projectId); // throws if unknown project

  const id = nanoid(10);
  const createdAt = new Date().toISOString();
  const fileName = `${id}.patch`;
  const dir = projectPatchesDir(projectId);
  await ensureDir(dir);
  await fs.writeFile(path.join(dir, fileName), patchText, 'utf8');

  const entry = {
    id,
    name: name || `patch-${id}`,
    scope,
    filePaths: filePaths || [],
    fileName,
    stats: stats || null,
    sizeBytes: Buffer.byteLength(patchText, 'utf8'),
    createdAt,
  };

  const history = await loadHistory(projectId);
  history.entries.unshift(entry);
  await saveHistory(projectId, history);

  return entry;
}

export async function listPatches(projectId) {
  const history = await loadHistory(projectId);
  return history.entries;
}

export async function getPatchText(projectId, patchId) {
  const history = await loadHistory(projectId);
  const entry = history.entries.find((e) => e.id === patchId);
  if (!entry) throw new Error(`Patch not found: ${patchId}`);
  const filePath = path.join(projectPatchesDir(projectId), entry.fileName);
  const text = await fs.readFile(filePath, 'utf8');
  return { entry, text };
}

export async function deletePatch(projectId, patchId) {
  const history = await loadHistory(projectId);
  const idx = history.entries.findIndex((e) => e.id === patchId);
  if (idx === -1) throw new Error(`Patch not found: ${patchId}`);
  const [entry] = history.entries.splice(idx, 1);
  await saveHistory(projectId, history);
  const filePath = path.join(projectPatchesDir(projectId), entry.fileName);
  await fs.rm(filePath, { force: true });
  return entry;
}

export async function markApplied(projectId, patchId, result) {
  const history = await loadHistory(projectId);
  const entry = history.entries.find((e) => e.id === patchId);
  if (!entry) return;
  entry.appliedAt = new Date().toISOString();
  entry.lastApplyResult = { success: result.success, message: result.message };
  await saveHistory(projectId, history);
}
