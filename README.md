# Missing Component Variants

Missing Component Variants is a Figma plugin for finding and carefully repairing component instances whose component set still exists, but whose selected variant has been deleted.

The plugin is built for design-system cleanup work. It scans a selection, the current page, or selected pages in a file; groups missing variant occurrences by component set; helps you navigate through each occurrence; and lets you swap one occurrence immediately on click or swap all unresolved matching occurrences within the same bulk swap set after two-click confirmation.

## What it does

- Finds high-confidence missing variant occurrences.
- Excludes missing main components from the repair queue, and lists them, with instances it cannot classify, in a footer under the queue. Each one opens a read-only card and can be revealed in Figma, to fix by hand.
- Shows grouped results with page and parent context, sub-grouped by bulk swap set when a component set holds more than one, so `Swap all N` points at N rows that sit together.
- Provides a queue workflow with skip, next/previous navigation, rescan (including automatic rescanning when switching pages during a `Current page` scan), keyboard shortcuts, and Figma viewport navigation.
- Suggests the closest valid sibling variant using simple property matching, and renders an offline visual preview of the selected replacement variant below the comparison table.
- Applies single-click single repairs (`Swap this one` / `Swap instance`) or two-click confirmed matching-set bulk repairs (`Swap all N` -> `Confirm swap of N`) using Figma's native `swapComponent()` behavior.
- Shows Cmd+Z guidance after repair instead of implementing a custom undo system.

## What it does not do

- It does not repair missing main components.
- It does not detach instances.
- It does not promise perfect override preservation for every component architecture.
- It does not perform global or cross-component-set "fix everything" automation.
- It does not send data to any external service.

## Local development

1. Open Figma Desktop.
2. Go to `Plugins > Development > Import plugin from manifest...`.
3. Select `manifest.json` from this repo.
4. Run the plugin from `Plugins > Development`.

Run the automated checks with:

```bash
npm test
node --check code.js
node --check tests/core.test.js
git diff --check
```

`npm test` runs three kinds of test:

- `tests/core.test.js`: the scan and classification logic in `code.js`, plus checks on the shipped source.
- `tests/panel-logic.test.js`: the panel's queue order, counts, labels and occurrence status, loaded from the `panel-logic` script block in `ui.html`.
- `tests/e2e.test.js`: the real `code.js` and `ui.html` running together in headless Chrome against a fake Figma document. These need Google Chrome or Chromium; set `CHROME_PATH` if it is not in a standard location. Without Chrome they are skipped.

The fake document lives in `tests/harness/`. It stands in for the Figma API, so it cannot confirm how Figma itself behaves (undo history, the canvas, libraries). Check those by hand in Figma Desktop.

To click through the panel in a browser without Figma, serve the repo root and open the harness:

```bash
python3 -m http.server 8123
```

Then open `http://localhost:8123/tests/harness/index.html?scenario=basic`. Other scenarios are `bulkSets`, `excluded`, `interleavedSets`, `large`, `manyExcluded`, `manyPages`, `manyVariants`, `nestedFrames` and `slash`; add `&select=Card|Label` to start with layers selected.

To save a screenshot of each end-to-end test's final state into the ignored `qa/` folder:

```bash
SCREENSHOTS=qa/e2e node --test tests/e2e.test.js
```

## Support

For reproducible bugs and feature requests, use GitHub issues:

https://github.com/panoptican/missing-component-variants/issues

Figma Community comments are also expected after launch, but GitHub issues are the preferred place for actionable reports because they can include reproduction steps, file shape, expected behavior, and screenshots.

## Community launch status

The [Community submission packet](community/launch/listing.md) includes the listing copy, icon, thumbnail, previews, walkthrough, and editable Figma playground.

Before submitting to Figma Community, replace the development manifest `id` with the real Figma-generated plugin id and complete the final Figma Desktop manual QA pass. See the [launch checklist](specs/community-launch.md).
