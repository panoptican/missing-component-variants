# Agent instructions

Missing Component Variants is a Figma plugin that finds component instances whose variant was deleted from a still-existing component set, and repairs them one at a time or as a confirmed bulk swap. It ships as two files with no build step and no runtime dependencies: `code.js` (plugin sandbox) and `ui.html` (panel). [README.md](README.md) covers what it does and doesn't do; [CONTEXT.md](CONTEXT.md) is the domain glossary; `specs/` holds the requirements, plans and the launch packet.

## Layout

- `code.js`, `ui.html`, `manifest.json`: the plugin.
- `tests/`: `core.test.js` and `panel-logic.test.js` (logic), `e2e.test.js` (the real plugin in headless Chrome against the fake Figma document in `tests/harness/`), `browser-support.test.js` (the browser driver in `tests/support/`).
- `community/`: Figma Community listing assets and the scripts that render them.
- `specs/`: requirements, verification notes, plans and `community-launch.md`.
- `product-description/`: outside-in user-experience specifications and verification checklists.

## Checks

```bash
npm test
node --check code.js
git diff --check
```

`npm test` needs Google Chrome or Chromium for the browser tests (`tests/e2e.test.js`, `tests/browser-support.test.js`); set `CHROME_PATH` if it is not in a standard place. Without a browser those tests skip, so say so if that happens. The harness cannot show how Figma itself behaves (undo, canvas, libraries); those need a manual pass in Figma Desktop, recorded in `specs/verification.md`. Figma Desktop loads `manifest.json`, `code.js` and `ui.html` live from the folder where the manifest was imported, so branch work in `.claude/worktrees/<name>` keeps the root checkout intact and gives its own `<worktree>/manifest.json` to import when testing unmerged changes. Run the `harness` preview in `.claude/launch.json` and open `/tests/harness/index.html?scenario=basic` to click through the panel.

## Ship

- **Deploys by:** not published yet. It will ship as a Figma Community plugin published by hand from Figma Desktop; the blockers (real plugin id in `manifest.json`, final Desktop QA, listing media) are in `specs/community-launch.md`.
- **Merge:** merge commits from pull requests.
- **Check live:** nothing is live until the Community listing exists.
- **Checks:** `npm test`, `node --check code.js` and `git diff --check` before a pull request. CI (`.github/workflows/test.yml`) runs `npm test` with Chrome on pushes to `main` and on pull requests.

## Agent skills

### Issue tracker

Issues and PRDs are tracked in GitHub Issues for `panoptican/missing-component-variants`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default five-label triage vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repo: use root `CONTEXT.md`, and any architectural decisions under `docs/adr/` once that directory exists. See `docs/agents/domain.md`.
