import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import chalk from 'chalk';
import { generateDiff, getFileDiffStat } from '../../vendor/core/index.js';
import { resolveProjectArg } from './project.js';

const DEFAULT_DEBOUNCE_MS = 400;

export function registerWatchCommand(program) {
    program
        .command('watch [idOrDir]')
        .description('Watch the working tree and continuously regenerate a live patch file')
        .option('-o, --output <file>', 'patch file to keep up to date', 'live.patch')
        .option('-c, --context <lines>', 'number of context lines', '3')
        .option('-b, --base <ref>', 'diff against this ref instead of HEAD')
        .option('-d, --debounce <ms>', 'debounce window in milliseconds', String(DEFAULT_DEBOUNCE_MS))
        .action(async (idOrDir, opts) => {
            try {
                const project = await resolveProjectArg(idOrDir || process.cwd());
                const outPath = path.resolve(opts.output);
                const contextLines = Number(opts.context) || 3;
                const debounceMs = Number(opts.debounce) || DEFAULT_DEBOUNCE_MS;
                const base = opts.base;

                console.log(chalk.cyan('◆'), `Watching ${chalk.bold(project.path)}`);
                console.log(chalk.dim(`  Live patch will be written to ${outPath}`));
                console.log(chalk.dim('  Press Ctrl+C to stop.\n'));

                let regenerating = false;
                let pending = false;
                let debounceTimer = null;
                let lastWrittenSize = 0;

                async function regenerate(reason) {
                    if (regenerating) {
                        pending = true;
                        return;
                    }
                    regenerating = true;
                    try {
                        const patchText = await generateDiff(project.path, { scope: 'all', contextLines, base });
                        await fsp.writeFile(outPath, patchText, 'utf8');
                        lastWrittenSize = Buffer.byteLength(patchText, 'utf8');

                        const stats = await getFileDiffStat(project.path, { scope: 'all', base }).catch(() => []);
                        const fileCount = stats.length;
                        const timestamp = new Date().toLocaleTimeString();

                        if (patchText.trim()) {
                            console.log(
                                chalk.green('●'),
                                chalk.dim(`[${timestamp}]`),
                                `${fileCount} file(s) changed`,
                                chalk.dim(`(${reason})`),
                                '→',
                                chalk.bold(`${lastWrittenSize}B`),
                                'written'
                            );
                        } else {
                            console.log(chalk.dim(`○ [${timestamp}] no differences — cleared ${path.basename(outPath)}`));
                        }
                    } catch (err) {
                        console.error(chalk.red('✘'), `Failed to regenerate patch: ${err.message}`);
                    } finally {
                        regenerating = false;
                        if (pending) {
                            pending = false;
                            regenerate('follow-up change');
                        }
                    }
                }

                function scheduleRegenerate(reason) {
                    if (debounceTimer) clearTimeout(debounceTimer);
                    debounceTimer = setTimeout(() => regenerate(reason), debounceMs);
                }

                await regenerate('initial');

                let watcher;
                try {
                    watcher = fs.watch(project.path, { recursive: true }, (_eventType, filename) => {
                        if (!filename) {
                            scheduleRegenerate('change detected');
                            return;
                        }
                        const normalized = filename.split(path.sep).join('/');
                        if (normalized.startsWith('.git/')) return;
                        if (path.resolve(project.path, filename) === outPath) return;

                        scheduleRegenerate(normalized);
                    });
                } catch (err) {
                    console.log(
                        chalk.yellow('!'),
                        `Recursive file watching unavailable here (${err.message}); falling back to polling every ${debounceMs * 5}ms.`
                    );
                    const pollTimer = setInterval(() => regenerate('poll'), debounceMs * 5);
                    watcher = { close: () => clearInterval(pollTimer) };
                }

                process.on('SIGINT', () => {
                    console.log('\n' + chalk.dim('Stopped watching.'));
                    watcher.close();
                    process.exit(0);
                });

                await new Promise(() => { });
            } catch (err) {
                console.error(chalk.red('✘'), err.message);
                process.exitCode = 1;
            }
        });
}
