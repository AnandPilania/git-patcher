import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { projectsRouter } from './routes/projects.js';
import { patchesRouter } from './routes/patches.js';
import { fsRouter } from './routes/fs.js';
import { gistRouter } from './routes/gist.js';
import { historyRouter } from './routes/history.js';
import { stashRouter } from './routes/stash.js';
import { multiRepoRouter } from './routes/multiRepo.js';
import { searchRouter } from './routes/search.js';
import { systemRouter } from './routes/system.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/projects', projectsRouter);
  app.use('/api/projects', patchesRouter);
  app.use('/api/projects', gistRouter);
  app.use('/api/projects', historyRouter);
  app.use('/api/projects', stashRouter);
  app.use('/api/multi-repo', multiRepoRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/system', systemRouter);
  app.use('/api/fs', fsRouter);

  const uiDist = path.resolve(__dirname, '..', '..', 'ui', 'dist');
  if (fs.existsSync(uiDist)) {
    app.use(express.static(uiDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(uiDist, 'index.html'));
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    const knownBadRequest =
      /^Invalid base ref:/.test(err.message || '') ||
      /^Patch not found:/.test(err.message || '') ||
      /requires either 'content' or side/.test(err.message || '') ||
      /Source and target project are the same/.test(err.message || '') ||
      /^Invalid bundle:/.test(err.message || '') ||
      /^Unsupported bundle format version:/.test(err.message || '') ||
      /^Bundle checksum mismatch/.test(err.message || '') ||
      /^GitHub token is required/.test(err.message || '') ||
      /^GitHub API error/.test(err.message || '') ||
      /already be pushed to its upstream branch/.test(err.message || '') ||
      /requires at least one file path/.test(err.message || '') ||
      /^Circular patch dependency detected/.test(err.message || '') ||
      /cannot depend on itself/.test(err.message || '') ||
      /^Multi-repo patch not found:/.test(err.message || '') ||
      /^At least one project request is required/.test(err.message || '') ||
      /^parts is required/.test(err.message || '');
    const status =
      err.name === 'ProjectNotFoundError'
        ? 404
        : err.name === 'NotAGitRepoError' || knownBadRequest
          ? 400
          : 500;
    res.status(status).json({ error: err.message });
  });

  return app;
}
