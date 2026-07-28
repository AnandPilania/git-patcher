import chalk from 'chalk';
import Table from 'cli-table3';
import { getCommitLog, diffBetweenCommits } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerLogCommand(program) {
  program
    .command('log [idOrDir]')
    .description('Show the commit history for a project')
    .option('-n, --limit <count>', 'number of commits to show', '20')
    .option('-s, --skip <count>', 'number of commits to skip (pagination offset)', '0')
    .option('-f, --file <path>', 'only show commits touching this file')
    .action(async (idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const { commits, hasMore } = await getCommitLog(project.path, {
          skip: Number(opts.skip) || 0,
          limit: Number(opts.limit) || 20,
          filePath: opts.file || null,
        });

        if (!commits.length) {
          console.log(chalk.yellow('No commits yet.'));
          return;
        }

        const table = new Table({ head: ['SHA', 'Subject', 'Author', 'Date', 'Refs'] });
        for (const c of commits) {
          table.push([
            chalk.dim(c.abbrevSha),
            c.subject,
            c.authorName,
            new Date(c.date).toLocaleString(),
            c.refs.length ? chalk.cyan(c.refs.join(', ')) : '',
          ]);
        }
        console.log(table.toString());

        if (hasMore) {
          const nextSkip = (Number(opts.skip) || 0) + (Number(opts.limit) || 20);
          console.log(
            chalk.dim(`  ... more commits available. Use --skip ${nextSkip} to continue.`)
          );
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  program
    .command('log-diff <shaA> <shaB> [idOrDir]')
    .description('Show the diff between two commits (shaA = before, shaB = after)')
    .option('-c, --context <lines>', 'context lines', '3')
    .action(async (shaA, shaB, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const patchText = await diffBetweenCommits(project.path, shaA, shaB, {
          contextLines: Number(opts.context) || 3,
        });
        console.log(patchText);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}
