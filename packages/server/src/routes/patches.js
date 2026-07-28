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
  updatePatchMeta,
  copyPatchToProject,
  getCommitSha,
  checkApplyPreflight,
  checkBaseCompatibility,
  exportPatchBundle,
  importPatchBundle,
  stageHunks,
  unstageHunks,
  amendCommit,
  checkDependenciesSatisfied,
  getApplyOrder,
  diffTwoSavedPatches,
  suggestCommitMessage,
  notifyWebhook,
  checkLineEndingRisk,
} from '@git-patcher/core';

export const patchesRouter = Router();

patchesRouter.post('/:id/saved-raw', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText, scope = 'files', filePaths = [], name, description, tags } = req.body;

    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }

    const stats = await getFileDiffStat(project.path, { scope: 'files', filePaths }).catch(
      () => []
    );
    const baseSha = await getCommitSha(project.path).catch(() => null);
    const saved = await savePatch(project.id, {
      name,
      scope,
      filePaths,
      patchText,
      stats,
      description,
      tags,
      baseSha,
    });

    res.status(201).json({ saved });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/stage-hunks', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText } = req.body;
    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }
    const result = await stageHunks(project.path, patchText);
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/unstage-hunks', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText } = req.body;
    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }
    const result = await unstageHunks(project.path, patchText);
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/amend', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText, message = null, force = false } = req.body;
    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }
    const result = await amendCommit(project.path, patchText, { message, force });
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/diff', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const {
      scope = 'all',
      filePaths = [],
      contextLines = 3,
      base = null,
      save = false,
      name,
      description,
      tags,
    } = req.body;

    const patchText = await generateDiff(project.path, { scope, filePaths, contextLines, base });
    const stats = await getFileDiffStat(project.path, { scope, filePaths, base }).catch(() => []);

    let saved = null;
    if (save && patchText.trim()) {
      const baseSha = await getCommitSha(
        project.path,
        base && base.trim() ? base.trim() : 'HEAD'
      ).catch(() => null);
      saved = await savePatch(project.id, {
        name,
        scope,
        filePaths,
        patchText,
        stats,
        description,
        tags,
        baseSha,
      });
    }

    res.json({ patchText, stats, saved });
  } catch (err) {
    next(err);
  }
});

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
      await notifyWebhook(project, { event: 'patch-applied', patchId, message: result.message });
    }

    res.json({ result });
  } catch (err) {
    next(err);
  }
});

patchesRouter.get('/:id/saved', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const entries = await listPatches(req.params.id);
    res.json({ patches: entries });
  } catch (err) {
    next(err);
  }
});

patchesRouter.get('/:id/saved/:patchId', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const { entry, text } = await getPatchText(req.params.id, req.params.patchId);
    res.json({ entry, patchText: text });
  } catch (err) {
    next(err);
  }
});

patchesRouter.patch('/:id/saved/:patchId', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const { name, description, tags, dependsOn } = req.body;
    const entry = await updatePatchMeta(req.params.id, req.params.patchId, {
      name,
      description,
      tags,
      dependsOn,
    });
    res.json({ entry });
  } catch (err) {
    next(err);
  }
});

patchesRouter.get('/:id/saved/:patchId/dependencies', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const status = await checkDependenciesSatisfied(req.params.id, req.params.patchId);
    res.json({ status });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/saved/apply-order', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const { patchIds } = req.body;
    if (!Array.isArray(patchIds) || !patchIds.length) {
      return res.status(400).json({ error: 'patchIds must be a non-empty array' });
    }
    const order = await getApplyOrder(req.params.id, patchIds);
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

patchesRouter.get('/:id/saved/:patchIdA/diff-against/:patchIdB', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const result = await diffTwoSavedPatches(
      req.params.id,
      req.params.patchIdA,
      req.params.patchIdB
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/suggest-message', async (req, res, next) => {
  try {
    // eslint-disable-next-line no-unused-vars
    const project = await getProject(req.params.id);
    const { patchId, stats: providedStats } = req.body;

    let stats = providedStats;
    if (!stats && patchId) {
      const { entry } = await getPatchText(req.params.id, patchId);
      stats = entry.stats;
    }
    if (!stats) {
      return res.status(400).json({ error: 'Either stats or patchId is required' });
    }

    const suggestion = suggestCommitMessage(stats);
    res.json({ suggestion });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/saved/:patchId/copy-to/:targetId', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const entry = await copyPatchToProject(req.params.id, req.params.patchId, req.params.targetId);
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

patchesRouter.delete('/:id/saved/:patchId', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const entry = await deletePatch(req.params.id, req.params.patchId);
    res.status(200).json({ deleted: entry });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/saved/:patchId/apply', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { check = false, reverse = false, threeWay = true } = req.body;
    const { entry, text } = await getPatchText(req.params.id, req.params.patchId);

    const depStatus = await checkDependenciesSatisfied(req.params.id, req.params.patchId).catch(
      () => null
    );

    const result = await applyPatch(project.path, text, { check, reverse, threeWay });

    if (result.success && !check) {
      await markApplied(project.id, entry.id, result);
      await notifyWebhook(project, {
        event: 'patch-applied',
        patchId: entry.id,
        message: result.message,
      });
    }

    res.json({
      result,
      dependencyWarning: depStatus && !depStatus.satisfied ? depStatus : null,
    });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/line-ending-check', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText } = req.body;
    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }
    const warnings = await checkLineEndingRisk(project.path, patchText);
    res.json({ warnings });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/preflight', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { patchText } = req.body;
    if (!patchText || !patchText.trim()) {
      return res.status(400).json({ error: 'patchText is required' });
    }
    const results = await checkApplyPreflight(project.path, patchText);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

patchesRouter.get('/:id/saved/:patchId/base-compatibility', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { entry } = await getPatchText(req.params.id, req.params.patchId);
    const compatibility = await checkBaseCompatibility(project.path, entry.baseSha);
    res.json({ compatibility, baseSha: entry.baseSha });
  } catch (err) {
    next(err);
  }
});

patchesRouter.get('/:id/saved/:patchId/bundle', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const sign = req.query.sign === 'true';
    const keyId = req.query.keyId || null;
    const bundle = await exportPatchBundle(req.params.id, req.params.patchId, { sign, keyId });
    res.json({ bundle });
  } catch (err) {
    next(err);
  }
});

patchesRouter.post('/:id/import-bundle', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const { bundle } = req.body;
    const { entry, verifiedSignature } = await importPatchBundle(req.params.id, bundle);
    res.status(201).json({ saved: entry, verifiedSignature });
  } catch (err) {
    next(err);
  }
});
