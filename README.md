# Git Patcher

Isolated multi-project git diff/patch generator and applier — usable as a **CLI** (`npx git-patcher`) or as a local **web UI** (React + shadcn/ui).

## Features

- **Project isolation** — every registered repo gets its own storage namespace under `~/.git-patcher/projects/<id>/` (patch history, metadata). Nothing from one project ever leaks into another, even if two repos share a folder name.
- **Diff/patch generation** — generate a unified diff from the whole working tree, staged-only, unstaged-only, or a hand-picked set of files (including untracked/new files).
- **Patch application** — apply any generated or saved patch to a project, with:
  - `--check` dry-run (verify it applies cleanly without touching files)
  - `--reverse` (undo an already-applied patch)
  - automatic 3-way merge fallback on conflicts
- **Patch history** — save named patches per project, list them, view their contents, re-apply them later, or delete them.
- **Web UI** — project switcher, a directory browser to register new projects, a checkbox file picker, a syntax-highlighted diff viewer, and one-click apply/save/download.
- **CLI** — every feature above is scriptable: `project`, `status`, `diff`, `apply`, `patches`, `ui`.

## Quick start

### As a CLI

```bash
npx git-patcher project add /path/to/your/repo --name "My Project"
npx git-patcher status
npx git-patcher diff --all --save my-patch
npx git-patcher patches list
npx git-patcher apply my-patch
npx git-patcher apply my-patch --reverse   # undo it
```

Every command accepts an optional project argument (an id or a directory path) so you don't have to `cd` into the repo first:

```bash
npx git-patcher status /path/to/other/repo
```

### As a web UI

```bash
npx git-patcher ui
```

This starts a local server (default port `5177`) and opens your browser. From there you can register projects, pick files, preview diffs, and apply/save patches visually.

## CLI reference

```
git-patcher project add [dir] [--name <name>]     Register a repo as an isolated project
git-patcher project list                          List all registered projects
git-patcher project rename <idOrDir> <newName>     Rename a project
git-patcher project remove <idOrDir> [--keep-storage]

git-patcher status [idOrDir]                      Show working tree status

git-patcher diff [idOrDir]
  --all | --staged | --unstaged                   Scope of the diff
  -f, --files <files...>                           Only these files
  -i, --interactive                                Pick files interactively (checkbox prompt)
  -o, --output <file>                              Write patch to a file
  --save [name]                                    Save into the project's patch history
  -c, --context <lines>                            Context lines (default 3)

git-patcher apply <patchFileOrId> [idOrDir]
  --check                                          Dry run, don't modify files
  --reverse                                         Reverse-apply (undo)
  --no-3way                                        Disable 3-way merge fallback

git-patcher patches list [idOrDir]
git-patcher patches show <patchId> [idOrDir]
git-patcher patches rm <patchId> [idOrDir]

git-patcher ui [--port <port>] [--no-open]         Launch the web UI
```

`<patchFileOrId>` in `apply` accepts either a path to a `.patch` file on disk **or** a saved patch's id from `patches list`.

## How project isolation works

Each registered project is keyed by a SHA-256 hash of its resolved absolute path. That hash becomes a folder name under `~/.git-patcher/projects/<hash>/`, containing:

```
~/.git-patcher/
  registry.json              # id -> { name, path, timestamps }
  projects/
    <hash>/
      meta.json
      history.json            # saved patch metadata (name, scope, stats, applied status)
      patches/
        <patchId>.patch        # the actual patch text
```

Removing a project deletes its storage folder (unless `--keep-storage` is passed). The actual git repository on disk is never touched by registration/removal — only the tracking metadata is.

## Repository layout (for contributors)

```
packages/
  core/     Pure Node engine: project registry, git diff/apply, patch manager (no UI deps)
  server/   Express API wrapping core, serves the built UI in production
  cli/      Commander-based CLI; vendors core+server+built UI for standalone npm publishing
  ui/       React 19 + Vite + Tailwind v4 + shadcn-style components
```

### Development

```bash
npm install          # installs all workspaces
npm run dev          # runs the API server (5177) and Vite dev server (5173) concurrently
```

The Vite dev server proxies `/api/*` to `http://localhost:5177`, so the UI talks to a live server with HMR.

### Building for production / publishing the CLI

```bash
npm run bundle       # builds the UI, then vendors core+server+ui/dist into packages/cli/vendor
cd packages/cli
npm publish          # `prepack` re-runs the bundle step automatically
```

The published `git-patcher` package is fully self-contained — it does not depend on `@git-patcher/core` or `@git-patcher/server` as npm packages; those are vendored directly into `packages/cli/vendor` at pack time so `npx git-patcher` works with zero workspace resolution.

## API (used by the web UI)

The local server exposes a small REST API under `/api`:

- `GET/POST/PATCH/DELETE /api/projects[/:id]`
- `GET /api/projects/:id/status`
- `POST /api/projects/:id/diff` — `{ scope, filePaths, contextLines, save, name }`
- `POST /api/projects/:id/apply` — `{ patchText, check, reverse, threeWay }`
- `GET /api/projects/:id/saved` / `GET|DELETE /api/projects/:id/saved/:patchId`
- `POST /api/projects/:id/saved/:patchId/apply`
- `GET /api/fs/browse?path=<dir>` — directory listing for the "add project" folder picker

## License

MIT
