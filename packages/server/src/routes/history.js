import { Router } from 'express';
import {
  getProject,
  getCommitLog,
  diffBetweenCommits,
  getCommitDiffStat,
  getBlame,
} from '@git-patcher/core';

export const historyRouter = Router();

historyRouter.get('/:id/log', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const skip = req.query.skip ? Number(req.query.skip) : 0;
    const limit = req.query.limit ? Number(req.query.limit) : 30;
    const filePath = req.query.filePath || null;

    const { commits, hasMore } = await getCommitLog(project.path, { skip, limit, filePath });
    res.json({ commits, hasMore });
  } catch (err) {
    next(err);
  }
});

historyRouter.get('/:id/log/:shaA/diff/:shaB', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const { shaA, shaB } = req.params;
    const contextLines = req.query.contextLines ? Number(req.query.contextLines) : 3;

    const [patchText, stats] = await Promise.all([
      diffBetweenCommits(project.path, shaA, shaB, { contextLines }),
      getCommitDiffStat(project.path, shaA, shaB),
    ]);

    res.json({ patchText, stats });
  } catch (err) {
    next(err);
  }
});

historyRouter.get('/:id/blame', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const filePath = req.query.filePath;
    if (!filePath) return res.status(400).json({ error: 'filePath query param is required' });

    const fromLine = req.query.from ? Number(req.query.from) : null;
    const toLine = req.query.to ? Number(req.query.to) : null;

    const entries = await getBlame(project.path, filePath, { fromLine, toLine });
    res.json({ entries });
  } catch (err) {
    next(err);
  }
});
