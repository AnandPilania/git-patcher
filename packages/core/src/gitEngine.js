import { simpleGit } from 'simple-git';
import { spawn } from 'node:child_process';

function git(projectPath) {
  return simpleGit({ baseDir: projectPath, maxConcurrentProcesses: 1 });
}

/**
 * Returns working tree status: modified/added/deleted/renamed/untracked files.
 */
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

/**
 * Generate a unified diff patch.
 * scope: 'all' | 'staged' | 'unstaged' | 'files'
 * filePaths: required when scope === 'files' (relative paths)
 */
export async function generateDiff(projectPath, { scope = 'all', filePaths = [], contextLines = 3 } = {}) {
  const g = git(projectPath);
  const contextArg = `-U${contextLines}`;

  let args;
  if (scope === 'staged') {
    args = ['diff', contextArg, '--cached'];
  } else if (scope === 'unstaged') {
    args = ['diff', contextArg];
  } else if (scope === 'files') {
    if (!filePaths.length) return '';
    args = ['diff', contextArg, 'HEAD', '--', ...filePaths];
  } else {
    // 'all' -> full working tree diff against HEAD (staged + unstaged), includes untracked via separate step
    args = ['diff', contextArg, 'HEAD'];
  }

  const diff = await g.raw(args);

  if (scope === 'all' || scope === 'files') {
    const untrackedDiff = await generateUntrackedDiff(projectPath, scope === 'files' ? filePaths : null);
    return [diff, untrackedDiff].filter(Boolean).join('\n');
  }

  return diff;
}

/**
 * git diff doesn't include untracked files by default; synthesize a diff
 * for them using `git diff --no-index /dev/null <file>` equivalent via
 * intent-to-add so new files show up in generated patches too.
 */
async function generateUntrackedDiff(projectPath, restrictToFiles) {
  const g = git(projectPath);
  const status = await g.status();
  let untracked = status.not_added;

  if (restrictToFiles) {
    const set = new Set(restrictToFiles);
    untracked = untracked.filter((f) => set.has(f));
  }

  if (!untracked.length) return '';

  // Use intent-to-add in a way that doesn't mutate real index state permanently:
  // we add with --intent-to-add, diff, then reset just those paths.
  await g.raw(['add', '--intent-to-add', '--', ...untracked]);
  try {
    const diff = await g.raw(['diff', '--', ...untracked]);
    return diff;
  } finally {
    await g.raw(['reset', '--', ...untracked]);
  }
}

/**
 * Apply a patch (unified diff text) to the working tree.
 * options.check: true => dry-run only (git apply --check)
 * options.reverse: true => reverse-apply (undo a patch)
 * options.threeWay: attempt 3-way merge on conflicts
 */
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

export async function getFileDiffStat(projectPath, { scope = 'all', filePaths = [] } = {}) {
  const g = git(projectPath);
  let args;
  if (scope === 'staged') args = ['diff', '--numstat', '--cached'];
  else if (scope === 'unstaged') args = ['diff', '--numstat'];
  else if (scope === 'files') args = ['diff', '--numstat', 'HEAD', '--', ...filePaths];
  else args = ['diff', '--numstat', 'HEAD'];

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

export async function getCurrentBranch(projectPath) {
  const g = git(projectPath);
  const status = await g.status();
  return status.current;
}
