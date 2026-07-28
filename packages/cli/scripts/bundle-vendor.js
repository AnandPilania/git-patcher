#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliRoot = path.resolve(__dirname, '..');
const packagesRoot = path.resolve(cliRoot, '..');
const vendorDir = path.join(cliRoot, 'vendor');

function rmrf(p) {
    fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        if (entry.name === 'node_modules') continue;
        const s = path.join(src, entry.name);
        const d = path.join(dest, entry.name);
        if (entry.isDirectory()) copyDir(s, d);
        else fs.copyFileSync(s, d);
    }
}

console.log('[bundle-vendor] Cleaning vendor directory...');
rmrf(vendorDir);
fs.mkdirSync(vendorDir, { recursive: true });

console.log('[bundle-vendor] Vendoring @git-patcher/core...');
copyDir(path.join(packagesRoot, 'core', 'src'), path.join(vendorDir, 'core'));

console.log('[bundle-vendor] Vendoring @git-patcher/server...');
copyDir(path.join(packagesRoot, 'server', 'src'), path.join(vendorDir, 'server'));

console.log('[bundle-vendor] Building UI for production...');
try {
    execSync('npm run build', { cwd: path.join(packagesRoot, 'ui'), stdio: 'inherit' });
} catch (err) {
    console.warn('[bundle-vendor] UI build failed or skipped:', err.message);
}

const uiDist = path.join(packagesRoot, 'ui', 'dist');
if (fs.existsSync(uiDist)) {
    console.log('[bundle-vendor] Vendoring built UI (dist)...');
    copyDir(uiDist, path.join(vendorDir, 'ui-dist'));
} else {
    console.warn('[bundle-vendor] No UI dist found, `git-patcher ui` will only serve the API.');
}

const vendoredAppPath = path.join(vendorDir, 'server', 'app.js');
let appSource = fs.readFileSync(vendoredAppPath, 'utf8');
appSource = appSource.replace(
    "path.resolve(__dirname, '..', '..', 'ui', 'dist')",
    "path.resolve(__dirname, '..', 'ui-dist')"
);
fs.writeFileSync(vendoredAppPath, appSource, 'utf8');

const vendoredServerFiles = walk(path.join(vendorDir, 'server'));
for (const file of vendoredServerFiles) {
    if (!file.endsWith('.js')) continue;
    let src = fs.readFileSync(file, 'utf8');
    if (src.includes('@git-patcher/core')) {
        const depth = path.relative(path.join(vendorDir, 'server'), path.dirname(file)).split(path.sep).filter(Boolean).length;
        const rel = '../'.repeat(depth + 1) + 'core/index.js';
        src = src.replaceAll('@git-patcher/core', rel);
        fs.writeFileSync(file, src, 'utf8');
    }
}

function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(p));
        else out.push(p);
    }
    return out;
}

console.log('[bundle-vendor] Done.');
