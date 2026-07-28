import chalk from 'chalk';
import Table from 'cli-table3';
import {
  listStashes,
  createStash,
  dropStash,
  applyStash,
  diffStash,
} from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerStashCommands(program) {
  const stash = program.command('stash').description('Manage git stashes for a project');

  stash
    .command('list [idOrDir]')
    .alias('ls')
    .description('List stashes for a project')
    .action(async (idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const stashes = await listStashes(project.path);
        if (!stashes.length) {
          console.log(chalk.yellow(`No stashes for ${project.name}.`));
          return;
        }
        const table = new Table({ head: ['Ref', 'Message', 'Author', 'Date'] });
        for (const s of stashes) {
          table.push([
            chalk.dim(s.ref),
            s.message,
            s.authorName,
            new Date(s.date).toLocaleString(),
          ]);
        }
        console.log(table.toString());
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  stash
    .command('push [idOrDir]')
    .description('Stash the working tree (or selected files)')
    .option('-m, --message <message>', 'stash message')
    .option(
      '--staged',
      'stash only unstaged changes, keep the index intact (git stash --keep-index)'
    )
    .option('-f, --files <files...>', 'stash only these files')
    .option('--no-untracked', 'do not include untracked files')
    .action(async (idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const scope = opts.files && opts.files.length ? 'files' : opts.staged ? 'unstaged' : 'all';
        const result = await createStash(project.path, {
          message: opts.message,
          scope,
          filePaths: opts.files || [],
          includeUntracked: opts.untracked !== false,
        });
        if (result.created) {
          console.log(chalk.green('✔'), result.message);
        } else {
          console.log(chalk.yellow(result.message));
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  stash
    .command('show <index> [idOrDir]')
    .description('Print the diff for a stash')
    .action(async (index, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const patchText = await diffStash(project.path, Number(index));
        console.log(patchText);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  stash
    .command('apply <index> [idOrDir]')
    .description('Apply a stash to the working tree (keeps the stash by default)')
    .option('--pop', 'also drop the stash after a successful apply')
    .action(async (index, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const result = await applyStash(project.path, Number(index), { pop: !!opts.pop });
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

  stash
    .command('pop <index> [idOrDir]')
    .description('Apply a stash and drop it (shorthand for `apply --pop`)')
    .action(async (index, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const result = await applyStash(project.path, Number(index), { pop: true });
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

  stash
    .command('drop <index> [idOrDir]')
    .description('Delete a stash without applying it')
    .action(async (index, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        await dropStash(project.path, Number(index));
        console.log(chalk.green('✔'), `Dropped stash@{${index}}`);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}
