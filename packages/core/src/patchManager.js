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
    { name, scope, filePaths, patchText, stats, description, tags, baseSha } = {}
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

/**
 * Update a saved patch's name/description/tags (not its content).
 */
export async function updatePatchMeta(projectId, patchId, { name, description, tags } = {}) {
    const history = await loadHistory(projectId);
    const entry = history.entries.find((e) => e.id === patchId);
    if (!entry) throw new Error(`Patch not found: ${patchId}`);

    if (name !== undefined) entry.name = name || entry.name;
    if (description !== undefined) entry.description = description;
    if (tags !== undefined) entry.tags = normalizeTags(tags);

    await saveHistory(projectId, history);
    return entry;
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

const BUNDLE_FORMAT_VERSION = 1;

/**
 * Serialize a saved patch into a portable, self-describing JSON bundle:
 * the patch text itself, its metadata, the commit sha it was generated
 * against (if known), and a checksum of the patch text so a recipient can
 * detect corruption/tampering in transit before ever running git apply.
 */
export async function exportPatchBundle(projectId, patchId) {
    const { entry, text } = await getPatchText(projectId, patchId);
    const checksum = sha256Hex(text);

    return {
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
            createdAt: entry.createdAt,
        },
        patchText: text,
        checksum,
    };
}

/**
 * Validate and import a bundle (as produced by exportPatchBundle) into a
 * project's own saved-patch history. Verifies the checksum before writing
 * anything, and rejects bundles from a newer/unrecognized format version
 * rather than guessing at their shape.
 */
export async function importPatchBundle(projectId, bundle) {
    if (!bundle || typeof bundle !== 'object') {
        throw new Error('Invalid bundle: not a JSON object');
    }
    if (bundle.bundleFormatVersion !== BUNDLE_FORMAT_VERSION) {
        throw new Error(
            `Unsupported bundle format version: ${bundle.bundleFormatVersion ?? 'missing'} (expected ${BUNDLE_FORMAT_VERSION})`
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
        throw new Error('Bundle checksum mismatch — the patch content may be corrupted or was modified');
    }

    const p = bundle.patch || {};
    return savePatch(projectId, {
        name: p.name,
        description: p.description ? `${p.description} (imported bundle)` : 'Imported bundle',
        tags: p.tags,
        scope: p.scope || 'files',
        filePaths: p.filePaths || [],
        patchText: bundle.patchText,
        stats: p.stats || null,
        baseSha: p.baseSha || null,
    });
}

function sha256Hex(text) {
    return createHash('sha256').update(text, 'utf8').digest('hex');
}
