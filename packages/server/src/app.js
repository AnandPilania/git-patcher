import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { projectsRouter } from './routes/projects.js';
import { patchesRouter } from './routes/patches.js';
import { fsRouter } from './routes/fs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/projects', projectsRouter);
  app.use('/api/projects', patchesRouter);
  app.use('/api/fs', fsRouter);

  // Serve built UI if present (packages/ui/dist)
  const uiDist = path.resolve(__dirname, '..', '..', 'ui', 'dist');
  if (fs.existsSync(uiDist)) {
    app.use(express.static(uiDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(uiDist, 'index.html'));
    });
  }

  app.use((err, req, res, next) => {
    console.error(err);
    const status = err.name === 'ProjectNotFoundError' ? 404 : err.name === 'NotAGitRepoError' ? 400 : 500;
    res.status(status).json({ error: err.message });
  });

  return app;
}
