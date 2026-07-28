import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { getStatus, generateDiff, savePatch, getFileDiffStat } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerDiffCommand(program) {
  program
    .command('diff [idOrDir]')
    .description('Generate a git diff patch for a project (all files, or select interactively)')
    .option('-a, --all', 'include all changes (staged + unstaged + untracked)')
    .option('-s, --staged', 'only staged changes')
    .option('-u, --unstaged', 'only unstaged changes')
    .option('-f, --files <files...>', 'only these files (space separated relative paths)')
    .option('-i, --interactive', 'interactively pick files to include')
    .option('-o, --output <file>', 'write patch to this file instead of stdout')
    .option('--save [name]', 'save the patch into the project isolated patch history')
    .option('-c, --context <lines>', 'number of context lines', '3')
    .action(async (idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());

        let scope = 'all';
        let filePaths = [];

        if (opts.staged) scope = 'staged';
        else if (opts.unstaged) scope = 'unstaged';
        else if (opts.files) {
          scope = 'files';
          filePaths = opts.files;
        } else if (opts.interactive) {
          const status = await getStatus(project.path);
          if (!status.files.length) {
            console.log(chalk.yellow('No changes detected in this project.'));
            return;
          }
          const { selected } = await inquirer.prompt([
            {
              type: 'checkbox',
              name: 'selected',
              message: 'Select files to include in the patch:',
              choices: status.files.map((f) => ({
                name: `${f.path} ${chalk.dim(describeFileState(f))}`,
                value: f.path,
                checked: true,
              })),
            },
          ]);
          if (!selected.length) {
            console.log(chalk.yellow('No files selected. Aborting.'));
            return;
          }
          scope = 'files';
          filePaths = selected;
        }

        const contextLines = Number(opts.context) || 3;
        const patchText = await generateDiff(project.path, { scope, filePaths, contextLines });

        if (!patchText.trim()) {
          console.log(chalk.yellow('No differences found for the selected scope.'));
          return;
        }

        const stats = await getFileDiffStat(project.path, { scope, filePaths }).catch(() => null);

        if (opts.output) {
          const outPath = path.resolve(opts.output);
          await fs.writeFile(outPath, patchText, 'utf8');
          console.log(chalk.green('✔'), `Patch written to ${chalk.bold(outPath)}`);
        } else if (!opts.save) {
          console.log(patchText);
        }

        if (opts.save) {
          const name = typeof opts.save === 'string' ? opts.save : undefined;
          const entry = await savePatch(project.id, { name, scope, filePaths, patchText, stats });
          console.log(
            chalk.green('✔'),
            `Saved patch ${chalk.bold(entry.name)} ${chalk.dim(`(${entry.id})`)}`
          );
        }

        if (stats?.length) {
          printStatsSummary(stats);
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}

function describeFileState(f) {
  if (f.isNew) return '(new)';
  if (f.isDeleted) return '(deleted)';
  if (f.isRenamed) return '(renamed)';
  if (f.isModified) return '(modified)';
  return '';
}

function printStatsSummary(stats) {
  let added = 0;
  let removed = 0;
  for (const s of stats) {
    if (typeof s.added === 'number') added += s.added;
    if (typeof s.removed === 'number') removed += s.removed;
  }
  console.error(
    chalk.dim(`\n${stats.length} file(s) changed, `) +
      chalk.green(`+${added}`) +
      chalk.dim(' / ') +
      chalk.red(`-${removed}`)
  );
}
