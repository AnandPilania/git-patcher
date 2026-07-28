import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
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

export async function savePatch(
  projectId,
  { name, scope, filePaths, patchText, stats, description, tags, baseSha, dependsOn } = {}
) {
  await getProject(projectId);

  const id = nanoid(10);
  const createdAt = new Date().toISOString();
  const fileName = `${id}.patch`;
  const dir = projectPatchesDir(projectId);
  await ensureDir(dir);
  await fs.writeFile(path.join(dir, fileName), patchText, 'utf8');

  const entry = {
    id,
    name: name || `patch-${id}`,
    description: description || '',
    tags: normalizeTags(tags),
    scope,
    filePaths: filePaths || [],
    fileName,
    baseSha: baseSha || null,
    stats: stats || null,
    sizeBytes: Buffer.byteLength(patchText, 'utf8'),
    dependsOn: Array.isArray(dependsOn) ? [...new Set(dependsOn)] : [],
    createdAt,
  };

  const history = await loadHistory(projectId);
  history.entries.unshift(entry);
  await saveHistory(projectId, history);

  return entry;
}

function normalizeTags(tags) {
  if (!tags) return [];
  const list = Array.isArray(tags) ? tags : String(tags).split(',');
  return [...new Set(list.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 20);
}

export async function updatePatchMeta(
  projectId,
  patchId,
  { name, description, tags, dependsOn } = {}
) {
  const history = await loadHistory(projectId);
  const entry = history.entries.find((e) => e.id === patchId);
  if (!entry) throw new Error(`Patch not found: ${patchId}`);

  if (name !== undefined) entry.name = name || entry.name;
  if (description !== undefined) entry.description = description;
  if (tags !== undefined) entry.tags = normalizeTags(tags);
  if (dependsOn !== undefined) {
    if (dependsOn.includes(patchId)) throw new Error('A patch cannot depend on itself');
    entry.dependsOn = [...new Set(dependsOn)];
  }

  await saveHistory(projectId, history);
  return entry;
}

export async function checkDependenciesSatisfied(projectId, patchId) {
  const history = await loadHistory(projectId);
  const entry = history.entries.find((e) => e.id === patchId);
  if (!entry) throw new Error(`Patch not found: ${patchId}`);

  const byId = new Map(history.entries.map((e) => [e.id, e]));
  const missing = [];
  const unapplied = [];

  for (const depId of entry.dependsOn || []) {
    const dep = byId.get(depId);
    if (!dep) missing.push(depId);
    else if (!dep.appliedAt) unapplied.push({ id: dep.id, name: dep.name });
  }

  return { satisfied: missing.length === 0 && unapplied.length === 0, missing, unapplied };
}

export async function getApplyOrder(projectId, patchIds) {
  const history = await loadHistory(projectId);
  const byId = new Map(history.entries.map((e) => [e.id, e]));
  const requested = new Set(patchIds);

  const visited = new Set();
  const visiting = new Set();
  const order = [];

  function visit(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error(`Circular patch dependency detected involving: ${id}`);
    const entry = byId.get(id);
    if (!entry) throw new Error(`Patch not found: ${id}`);

    visiting.add(id);
    for (const depId of entry.dependsOn || []) {
      if (requested.has(depId)) visit(depId);
    }
    visiting.delete(id);
    visited.add(id);
    order.push(id);
  }

  for (const id of patchIds) visit(id);
  return order;
}

export async function copyPatchToProject(sourceProjectId, patchId, targetProjectId) {
  if (sourceProjectId === targetProjectId) {
    throw new Error('Source and target project are the same');
  }
  await getProject(targetProjectId);

  const { entry, text } = await getPatchText(sourceProjectId, patchId);

  return savePatch(targetProjectId, {
    name: entry.name,
    description: entry.description
      ? `${entry.description} (copied from another project)`
      : 'Copied from another project',
    tags: entry.tags,
    scope: entry.scope,
    filePaths: entry.filePaths,
    patchText: text,
    stats: entry.stats,
    baseSha: entry.baseSha,
  });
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

const BUNDLE_FORMAT_VERSION = 2;
const MIN_SUPPORTED_BUNDLE_FORMAT_VERSION = 1;

export async function exportPatchBundle(projectId, patchId, { sign = false, keyId = null } = {}) {
  const { entry, text } = await getPatchText(projectId, patchId);
  const checksum = sha256Hex(text);

  const bundle = {
    bundleFormatVersion: BUNDLE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    patch: {
      name: entry.name,
      description: entry.description || '',
      tags: entry.tags || [],
      scope: entry.scope,
      filePaths: entry.filePaths || [],
      baseSha: entry.baseSha || null,
      stats: entry.stats || null,
      dependsOn: entry.dependsOn || [],
      createdAt: entry.createdAt,
    },
    patchText: text,
    checksum,
    signature: null,
  };

  if (sign) {
    const { signText } = await import('./gpgSigner.js');
    bundle.signature = await signText(checksum, { keyId });
  }

  return bundle;
}

export async function importPatchBundle(projectId, bundle) {
  if (!bundle || typeof bundle !== 'object') {
    throw new Error('Invalid bundle: not a JSON object');
  }
  if (
    typeof bundle.bundleFormatVersion !== 'number' ||
    bundle.bundleFormatVersion < MIN_SUPPORTED_BUNDLE_FORMAT_VERSION ||
    bundle.bundleFormatVersion > BUNDLE_FORMAT_VERSION
  ) {
    throw new Error(
      `Unsupported bundle format version: ${bundle.bundleFormatVersion ?? 'missing'} ` +
        `(supported: ${MIN_SUPPORTED_BUNDLE_FORMAT_VERSION}-${BUNDLE_FORMAT_VERSION})`
    );
  }
  if (typeof bundle.patchText !== 'string' || !bundle.patchText.trim()) {
    throw new Error('Invalid bundle: missing patchText');
  }
  if (typeof bundle.checksum !== 'string') {
    throw new Error('Invalid bundle: missing checksum');
  }

  const actualChecksum = sha256Hex(bundle.patchText);
  if (actualChecksum !== bundle.checksum) {
    throw new Error(
      'Bundle checksum mismatch — the patch content may be corrupted or was modified'
    );
  }

  let verifiedSignature = null;
  if (bundle.signature) {
    const { verifyText } = await import('./gpgSigner.js');
    verifiedSignature = await verifyText(bundle.checksum, bundle.signature);
  }

  const p = bundle.patch || {};
  const entry = await savePatch(projectId, {
    name: p.name,
    description: p.description ? `${p.description} (imported bundle)` : 'Imported bundle',
    tags: p.tags,
    scope: p.scope || 'files',
    filePaths: p.filePaths || [],
    patchText: bundle.patchText,
    stats: p.stats || null,
    baseSha: p.baseSha || null,
    dependsOn: [],
  });

  return { entry, verifiedSignature };
}

function sha256Hex(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export async function diffTwoSavedPatches(projectId, patchIdA, patchIdB) {
  const { entry: entryA, text: textA } = await getPatchText(projectId, patchIdA);
  const { entry: entryB, text: textB } = await getPatchText(projectId, patchIdB);

  const linesA = textA.split('\n');
  const linesB = textB.split('\n');
  const lineDiff = simpleLineDiff(linesA, linesB);

  return {
    labelA: entryA.name,
    labelB: entryB.name,
    diffText: lineDiff,
  };
}

function simpleLineDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push(`  ${a[i]}`);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push(`- ${a[i]}`);
      i++;
    } else {
      out.push(`+ ${b[j]}`);
      j++;
    }
  }
  while (i < n) {
    out.push(`- ${a[i]}`);
    i++;
  }
  while (j < m) {
    out.push(`+ ${b[j]}`);
    j++;
  }

  return out.join('\n');
}

export async function searchAllPatches(projects, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];

  const results = [];
  for (const project of projects) {
    const history = await loadHistory(project.id);
    for (const entry of history.entries) {
      const haystack = [
        entry.name,
        entry.description,
        ...(entry.tags || []),
        ...(entry.filePaths || []),
      ]
        .join(' ')
        .toLowerCase();

      if (haystack.includes(q)) {
        results.push({ projectId: project.id, projectName: project.name, entry });
      }
    }
  }

  return results;
}
