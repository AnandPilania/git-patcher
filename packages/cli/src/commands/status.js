import chalk from 'chalk';
import { getStatus } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

const STATE_COLORS = {
  '(new)': chalk.green,
  '(deleted)': chalk.red,
  '(renamed)': chalk.cyan,
  '(modified)': chalk.yellow,
};

export function registerStatusCommand(program) {
  program
    .command('status [idOrDir]')
    .description('Show working tree status for a project')
    .action(async (idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const status = await getStatus(project.path);

        console.log(chalk.bold(project.name), chalk.dim(`(${status.current || 'detached HEAD'})`));

        if (!status.files.length) {
          console.log(chalk.green('Working tree clean.'));
          return;
        }

        for (const f of status.files) {
          const label = f.isNew
            ? '(new)'
            : f.isDeleted
              ? '(deleted)'
              : f.isRenamed
                ? '(renamed)'
                : f.isModified
                  ? '(modified)'
                  : '';
          const color = STATE_COLORS[label] || ((s) => s);
          console.log(`  ${color(label.padEnd(11))} ${f.path}`);
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}
