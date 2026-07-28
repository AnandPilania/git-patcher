import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import { stageHunks, unstageHunks } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

export function registerStageCommand(program) {
  program
    .command('stage <patchFile> [idOrDir]')
    .description("Stage a patch file's changes directly against the index (git add -p equivalent)")
    .option('--unstage', 'unstage instead of stage (reverse the operation against the index)')
    .action(async (patchFile, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const patchText = await fs.readFile(path.resolve(patchFile), 'utf8');

        const result = opts.unstage
          ? await unstageHunks(project.path, patchText)
          : await stageHunks(project.path, patchText);

        if (result.success) {
          console.log(chalk.green('✔'), opts.unstage ? 'Unstaged' : 'Staged', result.message || '');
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
