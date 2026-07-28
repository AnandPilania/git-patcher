import { Router } from 'express';
import {
  getProject,
  listStashes,
  createStash,
  dropStash,
  applyStash,
  diffStash,
} from '@git-patcher/core';

export const stashRouter = Router();

stashRouter.get('/:id/stash', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const stashes = await listStashes(project.path);
    res.json({ stashes });
  } catch (err) {
    next(err);
  }
});

stashRouter.post('/:id/stash', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { message, scope = 'all', filePaths = [], includeUntracked = true } = req.body;
    const result = await createStash(project.path, { message, scope, filePaths, includeUntracked });
    res.status(result.created ? 201 : 200).json({ result });
  } catch (err) {
    next(err);
  }
});

stashRouter.get('/:id/stash/:index/diff', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const index = Number(req.params.index);
    const contextLines = req.query.contextLines ? Number(req.query.contextLines) : 3;
    const patchText = await diffStash(project.path, index, { contextLines });
    res.json({ patchText });
  } catch (err) {
    next(err);
  }
});

stashRouter.post('/:id/stash/:index/apply', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const index = Number(req.params.index);
    const { pop = false } = req.body;
    const result = await applyStash(project.path, index, { pop });
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

stashRouter.delete('/:id/stash/:index', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const index = Number(req.params.index);
    const result = await dropStash(project.path, index);
    res.json({ result });
  } catch (err) {
    next(err);
  }
});
