import chalk from 'chalk';
import Table from 'cli-table3';
import { listPatches, getPatchText, deletePatch } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerPatchesCommands(program) {
  const patches = program.command('patches').description('Manage saved patches for a project');

  patches
    .command('list [idOrDir]')
    .alias('ls')
    .description('List saved patches for a project')
    .action(async (idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const entries = await listPatches(project.id);
        if (!entries.length) {
          console.log(chalk.yellow(`No saved patches for ${project.name}.`));
          return;
        }
        const table = new Table({ head: ['Name', 'ID', 'Scope', 'Size', 'Created', 'Applied'] });
        for (const e of entries) {
          table.push([
            e.name,
            chalk.dim(e.id),
            e.scope,
            formatBytes(e.sizeBytes),
            new Date(e.createdAt).toLocaleString(),
            e.appliedAt ? chalk.green(new Date(e.appliedAt).toLocaleString()) : chalk.dim('—'),
          ]);
        }
        console.log(table.toString());
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  patches
    .command('show <patchId> [idOrDir]')
    .description('Print the contents of a saved patch')
    .action(async (patchId, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const { text } = await getPatchText(project.id, patchId);
        console.log(text);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  patches
    .command('rm <patchId> [idOrDir]')
    .description('Delete a saved patch')
    .action(async (patchId, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const entry = await deletePatch(project.id, patchId);
        console.log(chalk.green('✔'), `Deleted patch ${chalk.bold(entry.name)}`);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
