import path from 'node:path';

export function suggestCommitMessage(stats) {
  if (!stats || !stats.length) {
    return { subject: 'chore: update files', type: 'chore', scope: null };
  }

  const files = stats.map((s) => s.file).filter(Boolean);
  const type = inferType(files, stats);
  const scope = inferScope(files);
  const summary = summarizeFiles(files);

  const scopePart = scope ? `(${scope})` : '';
  const subject = `${type}${scopePart}: ${summary}`;

  return { subject, type, scope, fileCount: files.length };
}

function inferType(files, stats) {
  const allNew = stats.every((s) => s.added !== null && s.removed === 0);
  const allDeleted = stats.every((s) => s.removed !== null && s.added === 0);

  if (allDeleted && files.length) return 'chore';
  if (allNew && files.length) {
    if (files.some(isTestFile)) return 'test';
    return 'feat';
  }

  if (files.every(isTestFile)) return 'test';
  if (files.every(isDocFile)) return 'docs';
  if (files.every(isConfigFile)) return 'chore';
  if (files.some((f) => /fix|bug|hotfix/i.test(f))) return 'fix';

  return 'fix';
}

function inferScope(files) {
  if (!files.length) return null;

  const segments = files.map((f) => f.split('/').filter(Boolean).slice(0, -1));
  const genericDirs = new Set([
    'src',
    'lib',
    'test',
    'tests',
    '__tests__',
    'packages',
    'apps',
    'app',
  ]);

  const first = segments[0];
  if (!first.length) return null;

  for (let depth = 0; depth < first.length; depth++) {
    const candidate = first[depth];
    if (genericDirs.has(candidate)) continue;
    const allMatch = segments.every((segs) => segs[depth] === candidate);
    if (allMatch) return candidate;
    break;
  }

  return null;
}

function summarizeFiles(files) {
  if (files.length === 1) {
    return `update ${path.basename(files[0])}`;
  }
  if (files.length <= 3) {
    return `update ${files.map((f) => path.basename(f)).join(', ')}`;
  }
  return `update ${files.length} files`;
}

function isTestFile(f) {
  return /(^|\/)(test|tests|__tests__)\//.test(f) || /\.(test|spec)\.[jt]sx?$/.test(f);
}

function isDocFile(f) {
  return /\.md$/i.test(f) || /(^|\/)docs?\//.test(f);
}

function isConfigFile(f) {
  return /\.(json|ya?ml|toml|ini|env)$/i.test(f) || /^\.[a-z]+rc$/.test(path.basename(f));
}
