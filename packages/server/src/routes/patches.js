import { Router } from 'express';
import {
  getProject,
  generateDiff,
  getFileDiffStat,
  applyPatch,
  savePatch,
  listPatches,
  getPatchText,
  deletePatch,
  markApplied,
} from '@git-patcher/core';

export const patchesRouter = Router();

// Generate a diff/patch preview for a project (does not persist unless save=true)
patchesRouter.post('/:id/diff', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { scope = 'all', filePaths = [], contextLines = 3, save = false, name } = req.body;

    const patchText = await generateDiff(project.path, { scope, filePaths, contextLines });
    const stats = await getFileDiffStat(project.path, { scope, filePaths }).catch(() => []);

    let saved = null;
    if (save && patchText.trim()) {
      saved = await savePatch(project.id, { name, scope, filePaths, patchText, stats });
    }

    res.json({ patchText, stats, saved });
  } catch (err) {
    next(err);
  }
});

// Apply a raw patch text (not necessarily saved) to a project
patchesRouter.post('/:id/apply', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText, check = false, reverse = false, threeWay = true, patchId = null } = req.body;

    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }

    const result = await applyPatch(project.path, patchText, { check, reverse, threeWay });

    if (result.success && patchId && !check) {
      await markApplied(project.id, patchId, result);
    }

    res.json({ result });
  } catch (err) {
    next(err);
  }
});

// List saved patches for a project
patchesRouter.get('/:id/saved', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const entries = await listPatches(req.params.id);
    res.json({ patches: entries });
  } catch (err) {
    next(err);
  }
});

// Get a specific saved patch's text
patchesRouter.get('/:id/saved/:patchId', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const { entry, text } = await getPatchText(req.params.id, req.params.patchId);
    res.json({ entry, patchText: text });
  } catch (err) {
    next(err);
  }
});

// Delete a saved patch
patchesRouter.delete('/:id/saved/:patchId', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const entry = await deletePatch(req.params.id, req.params.patchId);
    res.status(200).json({ deleted: entry });
  } catch (err) {
    next(err);
  }
});

// Apply a saved patch by id
patchesRouter.post('/:id/saved/:patchId/apply', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { check = false, reverse = false, threeWay = true } = req.body;
    const { entry, text } = await getPatchText(req.params.id, req.params.patchId);

    const result = await applyPatch(project.path, text, { check, reverse, threeWay });

    if (result.success && !check) {
      await markApplied(project.id, entry.id, result);
    }

    res.json({ result });
  } catch (err) {
    next(err);
  }
});
