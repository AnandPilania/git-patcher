import fs from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import Table from 'cli-table3';
import {
  listPatches,
  getPatchText,
  deletePatch,
  updatePatchMeta,
  checkDependenciesSatisfied,
  getApplyOrder,
  exportPatchBundle,
  importPatchBundle,
  isGpgAvailable,
} from '../../vendor/core/index.js';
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
        const table = new Table({
          head: ['Name', 'ID', 'Scope', 'Size', 'Created', 'Applied', 'Depends on'],
        });
        for (const e of entries) {
          table.push([
            e.name,
            chalk.dim(e.id),
            e.scope,
            formatBytes(e.sizeBytes),
            new Date(e.createdAt).toLocaleString(),
            e.appliedAt ? chalk.green(new Date(e.appliedAt).toLocaleString()) : chalk.dim('—'),
            e.dependsOn && e.dependsOn.length ? chalk.dim(e.dependsOn.join(', ')) : '',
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

  patches
    .command('depends-on <patchId> [dependsOnIds...]')
    .description(
      'Mark a saved patch as depending on other saved patches (advisory — apply will warn, not block)'
    )
    .option('--project <idOrDir>', 'project (defaults to cwd)')
    .option('--clear', 'clear all dependencies instead of setting the given ids')
    .action(async (patchId, dependsOnIds, opts) => {
      try {
        if (!opts.clear && (!dependsOnIds || !dependsOnIds.length)) {
          console.error(chalk.red('✘'), 'Provide one or more dependsOnIds, or pass --clear.');
          process.exitCode = 1;
          return;
        }
        const project = await resolveProjectArg(opts.project || process.cwd());
        const entry = await updatePatchMeta(project.id, patchId, {
          dependsOn: opts.clear ? [] : dependsOnIds,
        });
        console.log(
          chalk.green('✔'),
          entry.dependsOn.length
            ? `${chalk.bold(entry.name)} now depends on: ${entry.dependsOn.join(', ')}`
            : `Cleared dependencies for ${chalk.bold(entry.name)}`
        );
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  patches
    .command('check-deps <patchId> [idOrDir]')
    .description("Check whether a saved patch's declared dependencies have already been applied")
    .action(async (patchId, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const status = await checkDependenciesSatisfied(project.id, patchId);
        if (status.satisfied) {
          console.log(chalk.green('✔'), 'All dependencies satisfied (or none declared).');
        } else {
          if (status.missing.length) {
            console.log(
              chalk.red('✘'),
              `Missing (deleted) dependencies: ${status.missing.join(', ')}`
            );
          }
          if (status.unapplied.length) {
            console.log(
              chalk.yellow('!'),
              `Not yet applied: ${status.unapplied.map((d) => `${d.name} (${d.id})`).join(', ')}`
            );
          }
          process.exitCode = 1;
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  patches
    .command('apply-order <patchIds...>')
    .description('Order a set of saved patch ids so dependencies apply before their dependents')
    .option('--project <idOrDir>', 'project (defaults to cwd)')
    .action(async (patchIds, opts) => {
      try {
        const project = await resolveProjectArg(opts.project || process.cwd());
        const order = await getApplyOrder(project.id, patchIds);
        console.log(order.join('\n'));
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  patches
    .command('export <patchId> [idOrDir]')
    .description('Export a saved patch as a portable, checksummed JSON bundle')
    .option('-o, --output <file>', 'write the bundle here instead of stdout')
    .option('--sign', 'GPG-sign the bundle checksum (requires gpg on PATH)')
    .option('--key-id <keyId>', 'GPG key id to sign with (defaults to your configured default key)')
    .action(async (patchId, idOrDir, opts) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());

        if (opts.sign && !(await isGpgAvailable())) {
          console.error(
            chalk.red('✘'),
            'GPG signing requested but no `gpg` binary was found on PATH.'
          );
          process.exitCode = 1;
          return;
        }

        const bundle = await exportPatchBundle(project.id, patchId, {
          sign: !!opts.sign,
          keyId: opts.keyId || null,
        });
        const json = JSON.stringify(bundle, null, 2);

        if (opts.output) {
          await fs.writeFile(path.resolve(opts.output), json, 'utf8');
          console.log(
            chalk.green('✔'),
            `Wrote bundle to ${opts.output}${opts.sign ? ' (signed)' : ''}`
          );
        } else {
          console.log(json);
        }
      } catch (err) {
        console.error(chalk.red('✘'), err.message);
        process.exitCode = 1;
      }
    });

  patches
    .command('import <bundleFile> [idOrDir]')
    .description('Import a bundle (as produced by `patches export`) into a project')
    .action(async (bundleFile, idOrDir) => {
      try {
        const project = await resolveProjectArg(idOrDir || process.cwd());
        const bundle = JSON.parse(await fs.readFile(path.resolve(bundleFile), 'utf8'));
        const { entry, verifiedSignature } = await importPatchBundle(project.id, bundle);

        console.log(chalk.green('✔'), `Imported as ${chalk.bold(entry.name)} (${entry.id})`);
        if (verifiedSignature) {
          if (verifiedSignature.valid) {
            console.log(
              chalk.green('✔'),
              `Signature verified — signed by ${verifiedSignature.signerUid || verifiedSignature.signerKeyId}`
            );
          } else {
            console.log(
              chalk.yellow('!'),
              'Bundle carries a signature, but it could not be verified against your keyring.'
            );
          }
        }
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
