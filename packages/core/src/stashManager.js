import { simpleGit } from 'simple-git';

function git(projectPath) {
  return simpleGit({ baseDir: projectPath, maxConcurrentProcesses: 1 });
}

export async function listStashes(projectPath) {
  const g = git(projectPath);
  const sep = '\x1f';
  let raw;
  try {
    raw = await g.raw(['stash', 'list', `--format=%gd${sep}%H${sep}%an${sep}%aI${sep}%gs`]);
  } catch (err) {
    throw new Error(`Failed to list stashes: ${err.message}`);
  }

  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [ref, sha, authorName, date, message] = line.split(sep);
      const indexMatch = ref.match(/stash@\{(\d+)\}/);
      return {
        ref,
        index: indexMatch ? Number(indexMatch[1]) : null,
        sha,
        authorName,
        date,
        message,
      };
    });
}

export async function createStash(
  projectPath,
  { message = null, scope = 'all', filePaths = [], includeUntracked = true } = {}
) {
  const g = git(projectPath);
  const args = ['stash', 'push'];

  if (message) args.push('-m', message);
  if (includeUntracked && scope !== 'files') args.push('--include-untracked');
  if (scope === 'unstaged') args.push('--keep-index');
  if (scope === 'files') {
    if (!filePaths.length) throw new Error("scope 'files' requires at least one file path");
    args.push('--', ...filePaths);
  }

  const result = await g.raw(args);
  if (/No local changes to save/.test(result)) {
    return { created: false, message: result.trim() };
  }
  return { created: true, message: result.trim() };
}

export async function dropStash(projectPath, index) {
  const g = git(projectPath);
  await g.raw(['stash', 'drop', `stash@{${index}}`]);
  return { dropped: true, index };
}

export async function applyStash(projectPath, index, { pop = false } = {}) {
  const g = git(projectPath);
  const args = ['stash', pop ? 'pop' : 'apply', `stash@{${index}}`];
  try {
    const out = await g.raw(args);
    return { success: true, message: out.trim() || 'Stash applied' };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

export async function diffStash(projectPath, index, { contextLines = 3 } = {}) {
  const g = git(projectPath);
  const diff = await g.raw(['stash', 'show', `-U${contextLines}`, '-p', `stash@{${index}}`]);
  return diff;
}
