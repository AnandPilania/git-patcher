import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { projectsRouter } from './routes/projects.js';
import { patchesRouter } from './routes/patches.js';
import { fsRouter } from './routes/fs.js';
import { gistRouter } from './routes/gist.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
    const app = express();

    app.use(cors());
    app.use(express.json({ limit: '25mb' }));

    app.get('/api/health', (req, res) => res.json({ ok: true }));
    app.use('/api/projects', projectsRouter);
    app.use('/api/projects', patchesRouter);
    app.use('/api/projects', gistRouter);
    app.use('/api/fs', fsRouter);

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
        const knownBadRequest =
            /^Invalid base ref:/.test(err.message || '') ||
            /^Patch not found:/.test(err.message || '') ||
            /requires either 'content' or side/.test(err.message || '') ||
            /Source and target project are the same/.test(err.message || '') ||
            /^Invalid bundle:/.test(err.message || '') ||
            /^Unsupported bundle format version:/.test(err.message || '') ||
            /^Bundle checksum mismatch/.test(err.message || '') ||
            /^GitHub token is required/.test(err.message || '') ||
            /^GitHub API error/.test(err.message || '');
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
