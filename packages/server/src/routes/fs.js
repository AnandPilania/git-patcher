import { Router } from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const fsRouter = Router();

async function listRoots() {
    const roots = [];
    const seen = new Set();

    function add(p, label) {
        if (!p || seen.has(p)) return;
        seen.add(p);
        roots.push({ path: p, label: label || p });
    }

    if (process.platform === 'win32') {
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        await Promise.all(
            [...letters].map(async (letter) => {
                const drive = `${letter}:\\`;
                const ok = await fs
                    .stat(drive)
                    .then((s) => s.isDirectory())
                    .catch(() => false);
                if (ok) add(drive, drive);
            })
        );
    } else {
        add('/', '/ (filesystem root)');

        const mountParents = ['/media', `/media/${os.userInfo().username}`, '/mnt', '/run/media', '/Volumes'];
        for (const parent of mountParents) {
            const entries = await fs.readdir(parent, { withFileTypes: true }).catch(() => []);
            for (const entry of entries) {
                if (!entry.isDirectory()) continue;
                add(path.join(parent, entry.name), entry.name);
            }
        }
    }

    add(os.homedir(), `${os.homedir()} (home)`);

    return roots;
}

fsRouter.get('/roots', async (_req, res, next) => {
    try {
        res.json({ roots: await listRoots() });
    } catch (err) {
        next(err);
    }
});

fsRouter.get('/browse', async (req, res, next) => {
    try {
        const target = req.query.path ? path.resolve(String(req.query.path)) : os.homedir();

        const stat = await fs.stat(target).catch(() => null);
        if (!stat || !stat.isDirectory()) {
            return res.status(400).json({ error: 'Not a valid directory' });
        }

        const entries = await fs.readdir(target, { withFileTypes: true });
        const dirs = entries
            .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
            .map((e) => e.name)
            .sort((a, b) => a.localeCompare(b));

        const hasGit = await fs
            .stat(path.join(target, '.git'))
            .then((s) => s.isDirectory())
            .catch(() => false);

        res.json({
            current: target,
            parent: path.dirname(target) !== target ? path.dirname(target) : null,
            isGitRepo: hasGit,
            directories: dirs,
        });
    } catch (err) {
        next(err);
    }
});
