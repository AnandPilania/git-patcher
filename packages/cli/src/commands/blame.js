import chalk from 'chalk';
import { getBlame } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerBlameCommand(program) {
  program
    .command('blame <file> [idOrDir]')
    .description('Show who last touched each line of a file, at HEAD')
    .option('--from <line>', 'first line of the range (1-indexed)')
    .option('--to <line>', 'last line of the range (1-indexed)')
    .action(async (file, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const entries = await getBlame(project.path, file, {
          fromLine: opts.from ? Number(opts.from) : null,
          toLine: opts.to ? Number(opts.to) : null,
        });

        if (!entries.length) {
          console.log(chalk.yellow(`No blame info for ${file}.`));
          return;
        }

        const shaWidth = Math.max(...entries.map((e) => e.abbrevSha.length));
        const authorWidth = Math.min(18, Math.max(...entries.map((e) => (e.author || '').length)));
        for (const e of entries) {
          const sha = chalk.yellow(e.abbrevSha.padEnd(shaWidth));
          const author = (e.author || '').slice(0, authorWidth).padEnd(authorWidth);
          const line = String(e.line).padStart(5);
          console.log(`${chalk.dim(line)}  ${sha}  ${chalk.cyan(author)}  ${e.content ?? ''}`);
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}
