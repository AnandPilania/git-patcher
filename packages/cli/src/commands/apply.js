import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import { applyPatch, getPatchText, markApplied, amendCommit } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerApplyCommand(program) {
  program
    .command('apply <patchFileOrId> [idOrDir]')
    .description('Apply a patch (file path or saved patch id) to a project')
    .option('--check', 'dry run only, do not modify files')
    .option('--reverse', 'reverse-apply (undo) the patch')
    .option('--no-3way', 'disable 3-way merge fallback on conflicts')
    .action(async (patchFileOrId, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const { patchText, patchId } = await resolvePatchInput(project.id, patchFileOrId);

        const result = await applyPatch(project.path, patchText, {
          check: !!opts.check,
          reverse: !!opts.reverse,
          threeWay: opts.threeWay !== false,
        });

        if (result.success) {
          console.log(chalk.green('✔'), result.message);
          if (patchId && !opts.check) {
            await markApplied(project.id, patchId, result);
          }
        } else {
          console.error(chalk.red('✘'), result.message);
          process.exitCode = 1;
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  program
    .command('amend <patchFileOrId> [idOrDir]')
    .description('Apply a patch and fold it into the last commit instead of leaving it uncommitted')
    .option(
      '-m, --message <message>',
      'replace the commit message (default: keep the existing one)'
    )
    .option('--force', 'allow amending a commit that already looks pushed to its upstream branch')
    .action(async (patchFileOrId, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const { patchText } = await resolvePatchInput(project.id, patchFileOrId);

        const result = await amendCommit(project.path, patchText, {
          message: opts.message || null,
          force: !!opts.force,
        });

        if (result.success) {
          console.log(chalk.green('✔'), result.message);
        } else {
          console.error(chalk.red('✘'), result.message);
          process.exitCode = 1;
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}

async function resolvePatchInput(projectId, patchFileOrId) {
  const asPath = path.resolve(patchFileOrId);
  const exists = await fs
    .stat(asPath)
    .then((s) => s.isFile())
    .catch(() => false);

  if (exists) {
    const patchText = await fs.readFile(asPath, 'utf8');
    return { patchText, patchId: null };
  }

  const { entry, text } = await getPatchText(projectId, patchFileOrId);
  return { patchText: text, patchId: entry.id };
}
