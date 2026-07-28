#!/usr/bin/env node
import { Command } from 'commander';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { registerProjectCommands } from './commands/project.js';
import { registerDiffCommand } from './commands/diff.js';
import { registerApplyCommand } from './commands/apply.js';
import { registerPatchesCommands } from './commands/patches.js';
import { registerStatusCommand } from './commands/status.js';
import { registerUiCommand } from './commands/ui.js';
import { registerWatchCommand } from './commands/watch.js';
import { registerStashCommands } from './commands/stash.js';
import { registerLogCommand } from './commands/log.js';
import { registerBlameCommand } from './commands/blame.js';
import { registerStageCommand } from './commands/stage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const program = new Command();

program
  .name('git-patcher')
  .description('Isolated multi-project git diff/patch generator and applier — CLI + Web UI')
  .version(pkg.version);

registerProjectCommands(program);
registerDiffCommand(program);
registerApplyCommand(program);
registerPatchesCommands(program);
registerStatusCommand(program);
registerUiCommand(program);
registerWatchCommand(program);
registerStashCommands(program);
registerLogCommand(program);
registerBlameCommand(program);
registerStageCommand(program);

program.parseAsync(process.argv);
