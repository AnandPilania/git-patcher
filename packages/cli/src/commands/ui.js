import chalk from 'chalk';
import open from 'open';
import { startServer } from '../../vendor/server/index.js';

export function registerUiCommand(program) {
  program
    .command('ui')
    .description('Launch the Git Patcher web UI (local server)')
    .option('-p, --port <port>', 'port to run on', '5177')
    .option('--no-open', 'do not automatically open the browser')
    .action(async (opts) => {
      const port = Number(opts.port) || 5177;
      const server = await startServer({ port });
      const url = `http://localhost:${server.port}`;

      console.log(chalk.green('✔'), `Git Patcher UI running at ${chalk.bold.underline(url)}`);
      console.log(chalk.dim('  Press Ctrl+C to stop'));

      if (opts.open !== false) {
        await open(url).catch(() => {});
      }
    });
}
