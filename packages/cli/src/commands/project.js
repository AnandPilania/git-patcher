import path from 'node:path';
import chalk from 'chalk';
import Table from 'cli-table3';
import {
  registerProject,
  listProjects,
  removeProject,
  renameProject,
  getProjectByPath,
  setWebhookUrl,
} from '../../vendor/core/index.js';

export function registerProjectCommands(program) {
  const project = program.command('project').description('Manage isolated project registrations');

  project
    .command('add [dir]')
    .description('Register a git repo as an isolated project (defaults to cwd)')
    .option('-n, --name <name>', 'display name for the project')
    .action(async (dir, opts) => {
      const target = path.resolve(dir || process.cwd());
      try {
        const p = await registerProject(target, { name: opts.name });
        console.log(chalk.green('✔'), `Registered project ${chalk.bold(p.name)}`);
        console.log(chalk.dim(`  id:   ${p.id}`));
        console.log(chalk.dim(`  path: ${p.path}`));
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  project
    .command('list')
    .alias('ls')
    .description('List all registered isolated projects')
    .action(async () => {
      const projects = await listProjects();
      if (!projects.length) {
        console.log(
          chalk.yellow('No projects registered yet. Use `git-patcher project add` to register one.')
        );
        return;
      }

      const table = new Table({ head: ['Name', 'ID', 'Path', 'Updated'] });
      for (const p of projects) {
        table.push([p.name, chalk.dim(p.id), p.path, new Date(p.updatedAt).toLocaleString()]);
      }
      console.log(table.toString());
    });

  project
    .command('remove <idOrDir>')
    .alias('rm')
    .description('Unregister a project and delete its isolated storage (patches/history)')
    .option('--keep-storage', 'keep patch history/storage on disk')
    .action(async (idOrDir, opts) => {
      try {
        const p = await resolveProjectArg(idOrDir);
        await removeProject(p.id, { deleteStorage: !opts.keepStorage });
        console.log(chalk.green('✔'), `Removed project ${chalk.bold(p.name)}`);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  project
    .command('rename <idOrDir> <newName>')
    .description('Rename a registered project')
    .action(async (idOrDir, newName) => {
      try {
        const p = await resolveProjectArg(idOrDir);
        const updated = await renameProject(p.id, newName);
        console.log(chalk.green('✔'), `Renamed to ${chalk.bold(updated.name)}`);
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  project
    .command('webhook <idOrDir> [url]')
    .description(
      'Set (or, with no url, clear) the webhook notified when a patch is applied to this project'
    )
    .action(async (idOrDir, url) => {
      try {
        const p = await resolveProjectArg(idOrDir);
        const updated = await setWebhookUrl(p.id, url || null);
        if (updated.webhookUrl) {
          console.log(chalk.green('✔'), `Webhook set to ${chalk.bold(updated.webhookUrl)}`);
        } else {
          console.log(chalk.green('✔'), 'Webhook cleared');
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });
}

export async function resolveProjectArg(idOrDir) {
  const projects = await listProjects();
  const byId = projects.find((p) => p.id === idOrDir);
  if (byId) return byId;

  const absPath = path.resolve(idOrDir);
  return getProjectByPath(absPath);
}
