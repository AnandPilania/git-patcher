import { Router } from 'express';
import {
  generateMultiRepoDiff,
  saveMultiRepoPatch,
  listMultiRepoPatches,
  getMultiRepoPatch,
  applyMultiRepoPatch,
  deleteMultiRepoPatch,
} from '@git-patcher/core';

export const multiRepoRouter = Router();

multiRepoRouter.post('/diff', async (req, res, next) => {
  try {
    const { requests } = req.body;
    if (!Array.isArray(requests) || !requests.length) {
      return res.status(400).json({ error: 'requests must be a non-empty array' });
    }
    const result = await generateMultiRepoDiff(requests);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

multiRepoRouter.post('/', async (req, res, next) => {
  try {
    const { name, description, tags, parts } = req.body;
    if (!Array.isArray(parts) || !parts.length) {
      return res.status(400).json({ error: 'parts must be a non-empty array' });
    }
    const entry = await saveMultiRepoPatch({ name, description, tags, parts });
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

multiRepoRouter.get('/', async (req, res, next) => {
  try {
    const entries = await listMultiRepoPatches();
    res.json({ entries });
  } catch (err) {
    next(err);
  }
});

multiRepoRouter.get('/:id', async (req, res, next) => {
  try {
    const { entry, parts } = await getMultiRepoPatch(req.params.id);
    res.json({ entry, parts });
  } catch (err) {
    next(err);
  }
});

multiRepoRouter.post('/:id/apply', async (req, res, next) => {
  try {
    const { check = false, reverse = false, threeWay = true } = req.body;
    const results = await applyMultiRepoPatch(req.params.id, { check, reverse, threeWay });
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

multiRepoRouter.delete('/:id', async (req, res, next) => {
  try {
    const entry = await deleteMultiRepoPatch(req.params.id);
    res.status(200).json({ deleted: entry });
  } catch (err) {
    next(err);
  }
});
