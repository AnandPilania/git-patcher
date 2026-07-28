import { Router } from 'express';
import { listProjects, searchAllPatches } from '@git-patcher/core';

export const searchRouter = Router();

searchRouter.get('/', async (req, res, next) => {
  try {
    const q = req.query.q;
    if (!q || !String(q).trim()) {
      return res.status(400).json({ error: 'q query param is required' });
    }
    const projects = await listProjects();
    const results = await searchAllPatches(projects, String(q));
    res.json({ results });
  } catch (err) {
    next(err);
  }
});
