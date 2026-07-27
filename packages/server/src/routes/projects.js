import { Router } from 'express';
import {
  registerProject,
  listProjects,
  removeProject,
  renameProject,
  getProject,
  getStatus,
} from '@git-patcher/core';

export const projectsRouter = Router();

projectsRouter.get('/', async (req, res, next) => {
  try {
    const projects = await listProjects();
    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/', async (req, res, next) => {
  try {
    const { path: dirPath, name } = req.body;
    if (!dirPath) return res.status(400).json({ error: 'path is required' });
    const project = await registerProject(dirPath, { name });
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id/status', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const status = await getStatus(project.path);
    res.json({ status });
  } catch (err) {
    next(err);
  }
});

projectsRouter.patch('/:id', async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    const project = await renameProject(req.params.id, name);
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete('/:id', async (req, res, next) => {
  try {
    const keepStorage = req.query.keepStorage === 'true';
    await removeProject(req.params.id, { deleteStorage: !keepStorage });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
