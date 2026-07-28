import { simpleGit } from 'simple-git';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

function git(projectPath) {
  return simpleGit({ baseDir: projectPath, maxConcurrentProcesses: 1 });
}

export async function getStatus(projectPath) {
  const s = await git(projectPath).status();
  const files = [];

  for (const f of s.files) {
    files.push({
      path: f.path,
      index: f.index,
      workingDir: f.working_dir,
      isNew: s.not_added.includes(f.path) || s.created.includes(f.path),
      isDeleted: s.deleted.includes(f.path),
      isModified: s.modified.includes(f.path),
      isRenamed: s.renamed.some((r) => r.to === f.path),
      isStaged: s.staged.includes(f.path),
      isConflicted: s.conflicted.includes(f.path),
    });
  }

  return {
    current: s.current,
    tracking: s.tracking,
    ahead: s.ahead,
    behind: s.behind,
    isClean: s.isClean(),
    files,
  };
}

export async function generateDiff(
  projectPath,
  { scope = 'all', filePaths = [], contextLines = 3, base = null } = {}
) {
  const g = git(projectPath);
  const contextArg = `-U${contextLines}`;
  const baseRef = base && base.trim() ? base.trim() : 'HEAD';

  if (base && base.trim()) {
    await assertValidRef(g, baseRef);
  }

  let args;
  if (scope === 'staged') {
    args = ['diff', contextArg, '--cached'];
  } else if (scope === 'unstaged') {
    args = ['diff', contextArg];
  } else if (scope === 'files') {
    if (!filePaths.length) return '';
    args = ['diff', contextArg, baseRef, '--', ...filePaths];
  } else {
    args = ['diff', contextArg, baseRef];
  }

  const diff = await g.raw(args);

  if (scope === 'all' || scope === 'files') {
    const untrackedDiff = await generateUntrackedDiff(
      projectPath,
      scope === 'files' ? filePaths : null
    );
    return [diff, untrackedDiff].filter(Boolean).join('\n');
  }

  return diff;
}

async function assertValidRef(g, ref) {
  try {
    await g.raw(['rev-parse', '--verify', `${ref}^{commit}`]);
  } catch {
    throw new Error(`Invalid base ref: ${ref}`);
  }
}

async function generateUntrackedDiff(projectPath, restrictToFiles) {
  const g = git(projectPath);
  const status = await g.status();
  let untracked = status.not_added;

  if (restrictToFiles) {
    const set = new Set(restrictToFiles);
    untracked = untracked.filter((f) => set.has(f));
  }

  if (!untracked.length) return '';

  await g.raw(['add', '--intent-to-add', '--', ...untracked]);
  try {
    const diff = await g.raw(['diff', '--', ...untracked]);
    return diff;
  } finally {
    await g.raw(['reset', '--', ...untracked]);
  }
}

export function applyPatch(projectPath, patchText, options = {}) {
  return applyPatchViaStdin(projectPath, patchText, options);
}

function applyPatchViaStdin(projectPath, patchText, options = {}) {
  const { check = false, reverse = false, threeWay = true, cached = false } = options;
  const args = ['apply'];
  if (check) args.push('--check');
  if (reverse) args.push('--reverse');
  if (threeWay) args.push('--3way');
  if (cached) args.push('--cached');
  args.push('--whitespace=nowarn');
  args.push('-');

  return new Promise((resolve) => {
    const proc = spawn('git', args, { cwd: projectPath });
    let stderr = '';
    let stdout = '';

    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));

    proc.on('close', (code) => {
      if (code === 0) {
        resolve({
          success: true,
          message: check ? 'Patch applies cleanly' : 'Patch applied successfully',
          stdout,
        });
      } else {
        resolve({
          success: false,
          message: stderr.trim() || 'Failed to apply patch',
          stderr,
          code,
        });
      }
    });

    proc.on('error', (err) => {
      resolve({ success: false, message: err.message });
    });

    proc.stdin.write(patchText);
    proc.stdin.end();
  });
}

export function stageHunks(projectPath, patchText) {
  return applyPatchViaStdin(projectPath, patchText, { cached: true, threeWay: false });
}

export function unstageHunks(projectPath, patchText) {
  return applyPatchViaStdin(projectPath, patchText, {
    cached: true,
    reverse: true,
    threeWay: false,
  });
}

export async function amendCommit(projectPath, patchText, { message = null, force = false } = {}) {
  const g = git(projectPath);

  if (!force) {
    const status = await g.status();
    if (status.tracking && status.ahead === 0) {
      throw new Error(
        'HEAD appears to already be pushed to its upstream branch; amending would rewrite shared history. Pass force to override.'
      );
    }
  }

  const stageResult = await stageHunks(projectPath, patchText);
  if (!stageResult.success) {
    return stageResult;
  }

  const args = ['commit', '--amend'];
  if (message) {
    args.push('-m', message);
  } else {
    args.push('--no-edit');
  }

  try {
    const out = await g.raw(args);
    const newSha = await getCommitSha(projectPath);
    return { success: true, message: out.trim() || 'Amended into last commit', sha: newSha };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

export async function getFileDiffStat(
  projectPath,
  { scope = 'all', filePaths = [], base = null } = {}
) {
  const g = git(projectPath);
  const baseRef = base && base.trim() ? base.trim() : 'HEAD';
  let args;
  if (scope === 'staged') args = ['diff', '--numstat', '--cached'];
  else if (scope === 'unstaged') args = ['diff', '--numstat'];
  else if (scope === 'files') args = ['diff', '--numstat', baseRef, '--', ...filePaths];
  else args = ['diff', '--numstat', baseRef];

  const raw = await g.raw(args);
  const tracked = parseNumstat(raw);

  if (scope === 'all' || scope === 'files') {
    const untrackedStats = await getUntrackedDiffStat(
      projectPath,
      scope === 'files' ? filePaths : null
    );
    return [...tracked, ...untrackedStats];
  }

  return tracked;
}

function parseNumstat(raw) {
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [added, removed, file] = line.split('\t');
      return {
        file,
        added: added === '-' ? null : Number(added),
        removed: removed === '-' ? null : Number(removed),
        binary: added === '-',
      };
    });
}

async function getUntrackedDiffStat(projectPath, restrictToFiles) {
  const g = git(projectPath);
  const status = await g.status();
  let untracked = status.not_added;

  if (restrictToFiles) {
    const set = new Set(restrictToFiles);
    untracked = untracked.filter((f) => set.has(f));
  }

  if (!untracked.length) return [];

  await g.raw(['add', '--intent-to-add', '--', ...untracked]);
  try {
    const raw = await g.raw(['diff', '--numstat', '--', ...untracked]);
    return parseNumstat(raw);
  } finally {
    await g.raw(['reset', '--', ...untracked]);
  }
}

export async function checkBaseCompatibility(projectPath, baseSha) {
  if (!baseSha)
    return { status: 'unknown', currentSha: await getCommitSha(projectPath).catch(() => null) };

  const g = git(projectPath);
  const currentSha = await getCommitSha(projectPath);

  if (currentSha === baseSha) return { status: 'same', currentSha };

  try {
    await g.raw(['cat-file', '-e', baseSha]);
  } catch {
    return { status: 'unknown', currentSha };
  }

  const isAncestor = async (a, b) => {
    try {
      await g.raw(['merge-base', '--is-ancestor', a, b]);
      return true;
    } catch {
      return false;
    }
  };

  if (await isAncestor(baseSha, currentSha)) return { status: 'descendant', currentSha };
  if (await isAncestor(currentSha, baseSha)) return { status: 'ancestor', currentSha };
  return { status: 'diverged', currentSha };
}

export async function getCurrentBranch(projectPath) {
  const g = git(projectPath);
  const status = await g.status();
  return status.current;
}

export async function getCommitSha(projectPath, ref = 'HEAD') {
  const g = git(projectPath);
  const sha = await g.raw(['rev-parse', ref]);
  return sha.trim();
}

export async function checkApplyPreflight(projectPath, patchText) {
  const g = git(projectPath);
  const filePatches = splitPatchByFile(patchText);
  const results = [];

  for (const { filePath, text } of filePatches) {
    const single = await applyPatchViaStdin(projectPath, text, { check: true, threeWay: false });
    if (single.success) {
      results.push({ filePath, status: 'clean' });
      continue;
    }

    let existsOnDisk = true;
    try {
      await g.raw(['cat-file', '-e', `HEAD:${filePath}`]);
    } catch {
      existsOnDisk = false;
    }

    const threeWayCheck = await applyPatchViaStdin(projectPath, text, {
      check: true,
      threeWay: true,
    });

    results.push({
      filePath,
      status: existsOnDisk === false ? 'missing' : threeWayCheck.success ? 'diverged' : 'conflict',
      detail: single.message,
    });
  }

  return results;
}

function splitPatchByFile(patchText) {
  const lines = patchText.split('\n');
  const files = [];
  let current = null;

  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      if (current) files.push(current);
      const match = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
      current = { filePath: match ? match[2] : 'unknown', lines: [line] };
      continue;
    }
    if (current) current.lines.push(line);
  }
  if (current) files.push(current);

  return files.map((f) => ({ filePath: f.filePath, text: f.lines.join('\n') + '\n' }));
}

export async function getCommitLog(projectPath, { skip = 0, limit = 30, filePath = null } = {}) {
  const g = git(projectPath);
  const sep = '\x1f';
  const format = ['%H', '%h', '%an', '%ae', '%aI', '%s', '%D'].join(sep);
  const args = ['log', `--format=${format}`, `--skip=${skip}`, `--max-count=${limit + 1}`];
  if (filePath) args.push('--', filePath);

  let raw;
  try {
    raw = await g.raw(args);
  } catch (err) {
    if (/does not have any commits yet/.test(err.message || '')) {
      return { commits: [], hasMore: false };
    }
    throw err;
  }

  const lines = raw.split('\n').filter(Boolean);
  const hasMore = lines.length > limit;
  const commits = lines.slice(0, limit).map((line) => {
    const [sha, abbrevSha, authorName, authorEmail, date, subject, refsRaw] = line.split(sep);
    const refs = (refsRaw || '')
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
    return { sha, abbrevSha, authorName, authorEmail, date, subject, refs };
  });

  return { commits, hasMore };
}

export async function diffBetweenCommits(projectPath, shaA, shaB, { contextLines = 3 } = {}) {
  const g = git(projectPath);
  await assertValidRef(g, shaA);
  await assertValidRef(g, shaB);

  const diff = await g.raw(['diff', `-U${contextLines}`, shaA, shaB]);
  return diff;
}

export async function getCommitDiffStat(projectPath, shaA, shaB) {
  const g = git(projectPath);
  await assertValidRef(g, shaA);
  await assertValidRef(g, shaB);
  const raw = await g.raw(['diff', '--numstat', shaA, shaB]);
  return parseNumstat(raw);
}

export async function checkLineEndingRisk(projectPath, patchText) {
  const filePatches = splitPatchByFile(patchText);
  const attributes = await parseGitattributes(projectPath);
  const warnings = [];

  for (const { filePath, text } of filePatches) {
    const addedLines = text.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'));
    if (!addedLines.length) continue;

    const hasCRLF = addedLines.some((l) => l.endsWith('\r'));
    const hasLF = addedLines.some((l) => !l.endsWith('\r'));
    const mixed = hasCRLF && hasLF;

    const attr = matchGitattributes(filePath, attributes);

    if (mixed) {
      warnings.push({
        filePath,
        issue: 'mixed-line-endings',
        detail: "This file's added lines mix CRLF and LF endings.",
        gitattributes: attr,
      });
    } else if (hasCRLF && attr && /text(?!=)|eol=lf/.test(attr)) {
      warnings.push({
        filePath,
        issue: 'crlf-conflicts-with-gitattributes',
        detail: `Added lines use CRLF, but .gitattributes specifies "${attr}" for this path.`,
        gitattributes: attr,
      });
    } else if (hasCRLF && !attr) {
      warnings.push({
        filePath,
        issue: 'crlf-no-gitattributes',
        detail:
          'Added lines use CRLF and this repo has no .gitattributes rule for this path -- ' +
          'this may introduce line-ending churn for other contributors.',
        gitattributes: null,
      });
    }
  }

  return warnings;
}

async function parseGitattributes(projectPath) {
  try {
    const content = await readFile(path.join(projectPath, '.gitattributes'), 'utf8');
    return content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => {
        const [pattern, ...rest] = l.split(/\s+/);
        return { pattern, rule: rest.join(' ') };
      });
  } catch {
    return [];
  }
}

function matchGitattributes(filePath, attributes) {
  for (const { pattern, rule } of attributes) {
    if (gitattributesPatternMatches(pattern, filePath)) return rule;
  }
  return null;
}

function gitattributesPatternMatches(pattern, filePath) {
  if (pattern === filePath) return true;
  if (pattern.startsWith('*.')) {
    const ext = pattern.slice(1);
    return filePath.endsWith(ext);
  }
  if (pattern.endsWith('/')) {
    return filePath.startsWith(pattern);
  }
  return false;
}

export async function listRefs(projectPath) {
  const g = git(projectPath);
  const [branchSummary, tagsRaw] = await Promise.all([
    g.branchLocal(),
    g.raw(['tag', '--list']).catch(() => ''),
  ]);

  const branches = Object.keys(branchSummary.branches);
  const tags = tagsRaw
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean);

  return { branches, tags, current: branchSummary.current };
}

export async function getBlame(projectPath, filePath, { fromLine = null, toLine = null } = {}) {
  const g = git(projectPath);
  const args = ['blame', '--porcelain'];
  if (fromLine && toLine) args.push('-L', `${fromLine},${toLine}`);
  args.push('--', filePath);

  let raw;
  try {
    raw = await g.raw(args);
  } catch (err) {
    if (/no such path|fatal: no such/i.test(err.message || '')) {
      return [];
    }
    throw err;
  }

  return parsePorcelainBlame(raw);
}

function parsePorcelainBlame(raw) {
  const lines = raw.split('\n');
  const commitMeta = new Map();
  const entries = [];

  let i = 0;
  while (i < lines.length) {
    const header = lines[i];
    const headerMatch = header.match(/^([0-9a-f]{40}) (\d+) (\d+)(?: (\d+))?$/);
    if (!headerMatch) {
      i++;
      continue;
    }
    const [, sha, , finalLine] = headerMatch;
    i++;

    let meta = commitMeta.get(sha) || {};
    let lineContent = null;

    while (i < lines.length && !lines[i].startsWith('\t')) {
      const l = lines[i];
      if (l.startsWith('author ')) meta.author = l.slice('author '.length);
      else if (l.startsWith('author-mail '))
        meta.authorMail = l.slice('author-mail '.length).replace(/[<>]/g, '');
      else if (l.startsWith('author-time '))
        meta.authorTime = Number(l.slice('author-time '.length));
      else if (l.startsWith('summary ')) meta.summary = l.slice('summary '.length);
      i++;
    }
    if (i < lines.length && lines[i].startsWith('\t')) {
      lineContent = lines[i].slice(1);
      i++;
    }

    commitMeta.set(sha, meta);
    entries.push({
      line: Number(finalLine),
      sha,
      abbrevSha: sha.slice(0, 7),
      author: meta.author || null,
      authorEmail: meta.authorMail || null,
      date: meta.authorTime ? new Date(meta.authorTime * 1000).toISOString() : null,
      summary: meta.summary || null,
      content: lineContent,
    });
  }

  return entries;
}

export async function getConflictDetails(projectPath, filePath) {
  const g = git(projectPath);

  async function showStage(stage) {
    try {
      return await g.raw(['show', `:${stage}:${filePath}`]);
    } catch {
      return null;
    }
  }

  const [base, ours, theirs] = await Promise.all([showStage(1), showStage(2), showStage(3)]);

  let currentContent = null;
  try {
    currentContent = await readFile(path.join(projectPath, filePath), 'utf8');
  } catch {
    currentContent = null;
  }

  return { filePath, base, ours, theirs, current: currentContent };
}

export async function resolveConflict(projectPath, filePath, { side = null, content = null } = {}) {
  const g = git(projectPath);
  const absPath = path.join(projectPath, filePath);

  if (content !== null) {
    await writeFile(absPath, content, 'utf8');
  } else if (side === 'ours' || side === 'theirs') {
    await g.raw(['checkout', `--${side}`, '--', filePath]);
  } else {
    throw new Error("resolveConflict requires either 'content' or side: 'ours'|'theirs'");
  }

  await g.add([filePath]);
  return { filePath, resolved: true };
}
