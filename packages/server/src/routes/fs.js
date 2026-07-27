import { Router } from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const fsRouter = Router();

async function listWindowsRoots() {
    try {
        const { stdout } = await execFileAsync('wmic', ['logicaldisk', 'get', 'name']);
        const letters = stdout
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => /^[A-Za-z]:$/.test(l));
        return letters.map((l) => ({ path: `${l}\\`, label: l }));
    } catch {
        // wmic is deprecated/absent on newer Windows builds; probe letters directly
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
        const results = await Promise.all(
            letters.map(async (letter) => {
                const drivePath = `${letter}:\\`;
                try {
                    await fs.stat(drivePath);
                    return { path: drivePath, label: `${letter}:` };
                } catch {
                    return null;
                }
            })
        );
        return results.filter((r) => r !== null);
    }
}

async function listMacRoots() {
    const roots = [{ path: '/', label: 'Macintosh HD' }];
    try {
        const entries = await fs.readdir('/Volumes', { withFileTypes: true });
        for (const e of entries) {
            if (e.isDirectory() || e.isSymbolicLink()) {
                roots.push({ path: `/Volumes/${e.name}`, label: e.name });
            }
        }
    } catch {
        // /Volumes should always exist on macOS, but don't crash if sandboxed
    }
    return roots;
}

async function listLinuxRoots() {
    const roots = [{ path: '/', label: 'Filesystem root' }];
    const mountBases = [`/media/${os.userInfo().username}`, '/media', '/mnt', '/run/media/' + os.userInfo().username];
    for (const base of mountBases) {
        try {
            const entries = await fs.readdir(base, { withFileTypes: true });
            for (const e of entries) {
                if (e.isDirectory()) {
                    roots.push({ path: path.join(base, e.name), label: e.name });
                }
            }
        } catch {
            // base doesn't exist on this system, skip
        }
    }
    return roots;
}

async function listRoots() {
    if (process.platform === 'win32') return listWindowsRoots();
    if (process.platform === 'darwin') return listMacRoots();
    return listLinuxRoots();
}

function isFsRoot(target) {
    if (process.platform === 'win32') return /^[A-Za-z]:\\$/.test(target);
    return target === '/';
}

fsRouter.get('/roots', async (_req, res, next) => {
    try {
        const roots = await listRoots();
        res.json({ roots });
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

        const atRoot = isFsRoot(target);
        const parentDir = path.dirname(target);

        res.json({
            current: target,
            parent: !atRoot && parentDir !== target ? parentDir : null,
            atRoot,
            isGitRepo: hasGit,
            directories: dirs,
        });
    } catch (err) {
        next(err);
    }
});
