# Verification

## 2026-05-14 API documentation review

Public Figma plugin API documentation confirms several probe assumptions:

- `InstanceNode.getMainComponentAsync()` returns the component an instance reflects, or `null`, and is the read path to prefer when the manifest uses `documentAccess: "dynamic-page"`.
- `InstanceNode.swapComponent(componentNode)` exists and uses the same override-preservation heuristics as the Figma editor's instance swap behavior.
- `InstanceNode.componentProperties` exposes attached component property values.
- `variantProperties` still exists on component and instance nodes, but is documented as deprecated in favor of `componentProperties`.
- `ComponentSetNode.componentPropertyDefinitions` exposes variant property definitions and options.
- `ComponentSetNode.defaultVariant` and component-set children can be used to enumerate valid sibling variants.

Documentation does not confirm whether a Figma "missing variant" instance exposes the deleted variant values through `componentProperties` or `variantProperties`, nor whether `getMainComponentAsync()` returns the previous component, the default variant, or `null`. That remains the central real-file test.

## 2026-05-14 local probe scaffold

Created a minimal Figma plugin probe:

- `manifest.json`
- `code.js`
- `ui.html`

The probe can inspect the current selection, recurse through selected containers, skip nested contents of ordinary component instances, display raw diagnostics, enumerate sibling variants when a component set is discoverable, and attempt a one-at-a-time `swapComponent()` repair.

## Next real-file verification

Ask Jason for a Figma file containing the fixtures listed in `specs/probe-plan.md`. Run the local plugin against that file and record:

- Missing variant API shape.
- Missing main component API shape.
- Whether the probe can classify both cases without false positives.
- Whether sibling variants are discoverable for the missing-variant case.
- Whether `swapComponent()` clears Figma's missing-variant state and preserves useful overrides.
- Whether Cmd+Z reverses the swap cleanly.

## 2026-05-14 real-file detection probe

Tested against Jason's Figma file `Test` (`[private file key removed]`) through Figma Console MCP and the live Plugin API.

Observed fixtures:

- `Button`: component set with 63 child components. Variant properties are exposed through `componentPropertyDefinitions` and `variantGroupProperties`.
- `healthy-variant`: ordinary instance. `getMainComponentAsync()` returns a component whose parent is the `Button` component set. `componentProperties` includes `VARIANT` entries, and `variantProperties` contains `{ type, size, state }`.
- `missing-variant`: instance whose selected variant was deleted. `getMainComponentAsync()` still returns a `COMPONENT`, but that component is orphaned with `parent: null`. The instance no longer exposes variant values through `componentProperties` or `variantProperties`. The returned main component name is `Button/.btn-primary/.btn-extra-large/.btn :enabled`, which encodes the deleted component set name and variant values.
- `missing-component`: instance whose main component is missing. Property reads throw `Component set for node has existing errors`. `getMainComponentAsync()` returns/encounters an errored component-set state rather than the clean orphan-component shape seen for missing variants.
- `healthy-variant-with-nested-missing-variant`: top-level instance is healthy. Its nested broken instances expose the same orphan-component shape as `missing-variant`, which confirms the scanner should skip nested contents of ordinary instances and only surface those children when scanning the main component source.

Detection viability:

1. Missing main components can be excluded by treating property/getMain errors containing component-set errors as not repairable missing-main cases.
2. Missing variants can be included when `getMainComponentAsync()` returns a `COMPONENT` with `parent: null` and an orphan variant-style name that can be mapped back to an existing component set.
3. Valid sibling variants can be listed from the matching component set.

## 2026-05-14 real-file repair probe

After Jason fixed the missing font, reran the safe clone-based repair test against `missing-variant`.

Test method:

1. Removed any stale temporary node named `probe-temp-swap-test`.
2. Loaded fonts used by `missing-variant`.
3. Cloned `missing-variant`.
4. Swapped the clone to valid sibling variant `type=.btn-primary, size=.btn-extra-large, state=.btn :hover`.
5. Captured before/after API state.
6. Removed the clone.

Result:

- `swapComponent()` succeeded with no error.
- Before swap, the clone had the missing-variant orphan component shape: main component `Button/.btn-primary/.btn-extra-large/.btn :enabled`, `parent: null`, and no `variantProperties`.
- After swap, the clone became a healthy `Button` instance: main component `1:159`, parent component set `Button`, and `variantProperties` `{ type: ".btn-primary", size: ".btn-extra-large", state: ".btn :hover" }`.
- Text content override `Label` remained present after swap.
- Boolean and instance-swap component properties were present after swap, though their internal property ids changed to the replacement component's property ids.

Repair viability is good enough for a one-at-a-time experimental repair action. The plugin should still avoid bulk repair until more fixture variations prove override preservation across text overrides, nested swaps, visibility booleans, and more complex component properties.

Previous blocked repair note: the first safe clone-based swap test failed because Figma could not load `SF Pro Text Medium` while cloning the fixture. That was resolved by replacing/fixing the font; the successful rerun loaded `Inter Medium`.

If further proof is needed, the next repair test should either:

- Run a live swap on `missing-variant`, then immediately swap it back to the orphan component in a `finally` block, with manual Cmd+Z as fallback.
- Use a fixture that only uses fonts the plugin runtime can load, so a clone/swap/remove test can run without touching the original fixture.

## 2026-05-15 v1 implementation checks

Implemented the v1 plugin workflow for GitHub issues #2-#14:

- Launch flow with Selection, Current page, and Whole file scan scopes.
- Whole-file pre-scan page checklist.
- Progressive, cancelable scan traversal with nested ordinary-instance child skipping.
- High-confidence missing-variant detector using the verified orphan-component shape.
- Diagnostics for excluded cases, including missing-main-component component-set errors.
- Grouped results with component-set grouping, done progress, page context, parent context, and selected occurrence details.
- Figma navigation by selecting and zooming to the target node.
- Done state, next/previous queue flow, same-session rescan reconciliation, and still-detected flags.
- Keyboard shortcuts for `N`, `P`, and `Space` when focus is not in a form control.
- One-at-a-time repair using explicit replacement selection, confirmation, `swapComponent()`, post-swap re-inspection, and Cmd+Z guidance.
- Closest sibling-variant suggestion by matching reconstructed variant property values.

Automated checks:

- `npm test` passed.
- `node --check code.js` passed.

Figma Console MCP smoke checks against disposable file `Test` (`[private file key removed]`):

- Local component search found the expected `Button` component set with 63 variants.
- Current-page scan simulation inspected 130 candidate instances and reported 409 skipped nested instance nodes.
- Detection found one high-confidence missing variant: `missing-variant` (`1:772`) in component set `Button`, reconstructed as `type=.btn-primary`, `size=.btn-extra-large`, `state=.btn :enabled`.
- Detection excluded `healthy-variant` and `healthy-variant-with-nested-missing-variant` from the queue.
- Detection classified `missing-component` as a missing-main-component diagnostic after Figma threw `Component set for node has existing errors` while reading variant/component properties.
- Navigation smoke selected and zoomed to `missing-variant`; screenshot export of node `1:772` succeeded.
- Repair smoke cloned `missing-variant` into temporary node `mcv-v1-temp-repair-smoke`, swapped the clone to sibling variant `type=.btn-primary, size=.btn-extra-large, state=.btn :hover`, verified the clone reattached to parent component set `Button`, preserved visible text `Label`, exposed healthy `variantProperties`, and removed the temporary clone.

Manual HITL issues #15-#17 remain open. The evidence above supports their future manual verification but does not close the required human checks for plugin loading, visual UI behavior, real keyboard handling, plugin resizing, native undo, and override preservation beyond the current clone fixture.

## 2026-05-15 Figma parser compatibility fix

After importing the development manifest, Figma reported:

- `Syntax error on line 211: Unexpected token ...`

Root cause:

- Figma's plugin parser rejected object/array spread syntax in `code.js`.

Fix and checks:

- Replaced spread syntax in shipped plugin sources with `Object.assign()` and `.slice()`.
- Added a regression test that rejects object/array spread syntax in `code.js` and `ui.html`.
- `npm test` passed with 11 tests.
- `node --check code.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.

## 2026-05-15 large-file scan responsiveness pass

Jason tested the plugin against `❖ Design System Public Web (Copy)` (`[private file key removed]`) and reported that starting a scan locked the file with no progress indication for several minutes.

Root causes found:

- The scanner synchronously collected every candidate before posting progress, so the UI could not show progress during traversal.
- The scanner called `figma.loadAllPagesAsync()` again at scan start even though launch had already loaded the page list.
- Manual recursive `children` traversal timed out in the large file through Figma Console MCP.
- Deep parent-chain filtering for nested instance overrides was also expensive in the large file.

Fixes:

- Removed the scan-start `figma.loadAllPagesAsync()` call.
- Replaced manual recursive pre-collection in the live scanner with page/root-level `findAllWithCriteria({ types: ["INSTANCE"] })`.
- Added progress messages before each selected root and before each candidate inspection, including current page/root name and candidate name.
- Added a UI status format that shows root progress and candidates checked.
- Added fast nested override filtering for Figma virtual instance ids (`I...` / semicolon ids), avoiding deep parent-chain walks.
- Short-circuited readable healthy variant instances before calling the heavier `getMainComponentAsync()` path.

Figma Console MCP evidence:

- Active file was `❖ Design System Public Web (Copy)`.
- Manual recursive traversal over the first five pages timed out after 30 seconds.
- `findAllWithCriteria` over sampled pages returned quickly enough to report page-level progress; the sampled first five pages completed in about 3.7 seconds with 96 accepted candidate instances and 677 skipped nested override instances.
- The `Design System` page showed 42 accepted top-level candidates after filtering virtual nested override instances.

Automated checks:

- `npm test` passed with 14 tests.
- `node --check code.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.

## 2026-05-15 large-file navigation fix

Jason reported that clicking a missing-variant row and the explicit `Go to` button did not navigate to the occurrence in `❖ Design System Public Web (Copy)`.

Fixes:

- `goToNode` now uses `figma.setCurrentPageAsync(page)` when available before selecting.
- Navigation scrolls to the nearest containing component, frame, or section for nested component-source findings, then selects the exact missing-variant instance.
- The plugin reports successful navigation in the status bar, so failures are no longer silent.

Figma Console MCP evidence:

- Located `_Video actions bar` missing-variant source instances on page `↳ Video`.
- Ran the hardened navigation path against node `9264:576679`.
- Result: current page switched to `↳ Video`, selection became `_Video actions bar` (`9264:576679`), and viewport focused on containing component `Size=md` (`9264:576755`).

Automated checks:

- `npm test` passed with 15 tests.
- `node --check code.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.

## 2026-05-15 large-file scan bottleneck diagnosis

Jason asked which specific feature was the source of the scan slowness after a one-page scan appeared to run for over an hour and may have crashed Figma.

Measured in `❖ Design System Public Web (Copy)` on page `↳ Table`:

- Candidate discovery was not the bottleneck: `findAllWithCriteria({ types: ["INSTANCE"] })` found 941 raw instances in about 14 ms and filtered them to 402 top-level candidates in about 40 ms.
- Reading `variantProperties` was not intrinsically slow when batched: 50 candidates took about 2 ms without per-candidate yielding.
- Per-candidate yielding/progress was a bottleneck: the same 50 cheap reads took about 28 seconds when yielding after every candidate.
- `getMainComponentAsync()` was not the primary bottleneck in the sampled table-cell candidates: 10 suspicious candidates took about 10 ms.
- The main bottleneck was repeated whole-file component-set lookup. `findComponentSetByName()` used `page.findOne(...)` across all 71 pages for each suspicious candidate. Individual lookups measured at about 1.2-4.0 seconds.
- A one-time component-set index using `findAllWithCriteria({ types: ["COMPONENT_SET"] })` across all pages took about 45 ms and found 199 component-set names.
- With that index, classifying the first 100 `↳ Table` candidates took about 15 ms after the 45 ms index build.

Fixes:

- Build a component-set index once per scan and use map lookups instead of repeated whole-file `findOne` scans.
- Cache component-set summaries and sibling variant lists by component-set id.
- Remove per-candidate progress/yielding; progress is now batched again to avoid making cheap work expensive.

## 2026-05-15 long-list polish pass

Implemented the pass-2 critique plan for the plugin UI:

- Added a sticky active occurrence rail in the results pane with `Go to`, done toggle, `Next`, and `Return to active`.
- Reworked the details pane into a fixed header, scrollable body, and footer confirmation area so the active decision and swap action stay visible.
- Added large-group subgrouping for groups over 40 findings, keyed by missing signature or parent context.
- Quieted repeated row warning chips while preserving stronger warning/error treatment in the selected detail pane.
- Replaced designer-facing `Unknown dimension N` labels with `Extra value from deleted variant`.
- Added `aria-live="polite"` for status updates and visible focus styling for keyboard users.

Automated checks:

- `npm test` passed with 23 tests.
- `node --check code.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.

Detector note:

- `npx impeccable detect --json ui.html` still reports the known Inter/Helvetica/Arial font-stack findings, which remain accepted false positives for a native-feeling Figma plugin.

## 2026-05-15 issue #19 launch-screen layout pass

Implemented GitHub issue #19's start-screen restructuring:

- The launch screen now hides the redundant top chrome so the scan setup is the first visible surface.
- The default whole-file launch height is taller (`720 x 680`) and the minimum launch height is `520 x 420`.
- The plugin automatically resizes the launch screen: whole-file mode gets the taller window, while Selection and Current page collapse back to the compact minimum height.
- The whole-file page checklist is taller than the original cramped version but capped at 320px so it does not push the primary action below the viewport.
- The page checklist now shows selected/total page count beside Select all and Deselect all.
- The start button footer now includes the active scan scope summary inline, replaces the hidden launch-only status bar, and stays visible below the page list.
- Scope cards now align content to the top so Selection and Current page no longer look vertically stretched when no page list is shown.

Automated checks:

- `npm test` passed with 27 tests.
- `node --check code.js` passed.
- `node --check tests/core.test.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.

## 2026-05-15 long-list polish follow-up tweaks

Addressed Jason's follow-up QA on the long-list polish pass:

- Bounded the workspace to the plugin viewport so the active occurrence rail can stay sticky inside the results pane.
- Made `Scan options` clear result state before returning to the launch screen.
- Added a draggable splitter between the results pane and details pane.
- Changed the default split so the details pane is wider than the results pane.
- Added a `Collapse all` control to the active rail.
- Kept `Return to active` visible in the active rail.
- Adjusted warning/danger chip and missing-row colors so dark-mode yellow backgrounds no longer rely on white warning text.

Automated checks:

- `npm test` passed with 25 tests.
- `node --check code.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.

Detector note:

- `npx impeccable detect --json ui.html` still reports only the known font-stack false positives.

## 2026-05-15 issue #18 instance-list regression fixes

Addressed the Instance List regressions Jason reported after v1 verification:

- Group and subgroup headers no longer force themselves open when they contain the active row, so selected sections can still be collapsed.
- Header toggles preserve the current results-pane scroll position across the workspace re-render.
- `Return to active` now expands both the active group and the active subgroup before scrolling.
- Group headers are no longer sticky, preventing a re-rendered section header from overlaying the next result row after swaps or accordion changes.

Automated checks:

- `npm test` passed with 26 tests.

## 2026-05-15 issue #20 excluded-instance grouping

Implemented GitHub issue #20's excluded-instance grouping:

- Removed the standalone skipped nested contents footer from the results list.
- Folded skipped nested contents into the existing excluded/unknown disclosure.
- The excluded/unknown headline now counts diagnostics plus skipped nested contents.
- The expanded disclosure renders skipped nested contents as the same compact row style as other excluded/unknown reasons.

Automated checks:

- `npm test` passed with 27 tests.

## 2026-05-15 issue #21 startup loading screen

Implemented GitHub issue #21's dedicated pre-launch loading state:

- The plugin now renders a loading-only screen immediately after startup, before the Figma launch state has finished loading.
- The topbar, window controls, and inactive scan options stay hidden while `state.launch` is still unavailable.
- Once launch state arrives, the existing launch screen renders normally and removes loading mode.

Automated checks:

- `npm test` passed with 28 tests.
- `git diff --check` passed.

Manual render check:

- Served the plugin locally at `http://127.0.0.1:8000/ui.html`.
- Verified with Playwright's bundled Chromium that the startup screen has `loading-mode`, hides the topbar, shows `Loading file`, and has no horizontal overflow.

## 2026-05-15 issue #21 scan loading correction

Corrected the issue #21 behavior after Jason tested Whole file scanning:

- Scan start and scan progress now keep the plugin in the dedicated loading-only screen.
- The inactive results workspace is not rendered while `scanStatus` is `scanning`.
- Scan progress still updates the loading copy so the user can see which root is being checked.
- Results render only after scan completion, cancellation, or error.

Automated checks:

- `npm test` passed with 29 tests.
- `git diff --check` passed.

## 2026-05-15 Community launch preparation

Prepared the repo for Figma Community submission:

- Added explicit no-network access declaration to `manifest.json` with `networkAccess.allowedDomains: ["none"]`.
- Added public-facing README with local development, support, scope, and Community launch status.
- Added `specs/community-launch.md` with listing copy, support copy, media requirements, playground-file requirements, marketing positioning, and submission notes.
- Added `specs/launch-readiness-audit.md` with the final code audit checklist and launch constraints.

Automated checks:

- `npm test` passed with 32 tests.
- `node --check code.js` passed.
- `node --check tests/core.test.js` passed.
- Extracted `ui.html` script parsed successfully with `new Function(...)`.
- `git diff --check` passed.

Focused source audit:

- No network calls, remote assets, telemetry, ads, payments, licensing checks, or third-party account requirements were found in shipped plugin sources.
- No object or array spread syntax was found in shipped plugin sources.
- The plugin declares no network access, matching the current implementation.

Pre-submission blockers:

- Replace the development manifest id `missing-component-variants` with the real Figma-generated plugin id before publishing.
- Complete final Figma Desktop manual QA from `specs/community-launch.md` and record exact file names/results here.
- Create the 128 x 128 icon, 1920 x 1080 thumbnail, carousel media, and optional playground file using public or synthetic content only.

## 2026-11-10 workspace hierarchy and UI3 pass

Built the changes in `specs/proposal-workspace-hierarchy.md` in place, in `ui.html`. `code.js` is unchanged.

What changed in the panel:

- The "Selected item" rail is gone from the list. The details pane has a header instead: the layer name, where it is, its place in the queue, previous and next, and `Go to layer`. The name scrolls the list back to the active row.
- The missing variant and its replacements are one table under shared columns. Only a value that is gone is tagged.
- Replacements are ordered by match. A set with more than six variants folds its lower tier behind one line; a smaller set shows it under "Other variants". A value the swap would change is bold.
- The footer says what the swap changes, then offers it. The two presses read `Swap instance`, then `Confirm swap`. Messages about the last action (`Applied. Use Cmd+Z to undo.`, failures) appear in the footer, not the top bar.
- One filled button at a time: the swap while there is work, `Rescan` once the queue is empty.
- Queue rows are one line with their queue position. A place every row in a group shares is written once under the group header.
- The top bar leads with the count. Excluded and nested counts are pinned under the list.
- Type, control sizes, radii and spacing follow Figma's UI3 (11px on a 16px line, 24px controls and rows). The workspace opens at 880 by 760 with the list at 30%.

Automated checks:

- `npm test` passed with 130 tests: 50 source and logic tests, 78 end-to-end tests in headless Chrome, and 2 tests of the test driver. Six of the logic tests and nine of the end-to-end tests are new.
- `node --check code.js` and `node --check tests/core.test.js` passed.
- The new end-to-end tests cover the details header, the shared place under a group header, queue positions on identical rows, folding and unfolding replacements, column alignment across the header, the missing variant and all sixteen candidates, the single filled button, the armed footer, and the panel at 520 by 420 with no page scrollbars.
- A new harness scenario, `manyVariants`, reproduces the case the redesign started from: seven identical occurrences of a sixteen-variant set.

Screenshots, from `SCREENSHOTS=qa/workspace-hierarchy/after node --test tests/e2e.test.js`:

- Before: `qa/workspace-hierarchy/before/`, taken from the same tests before the change.
- After: `qa/workspace-hierarchy/after/`.

Not verified:

- Nothing was run inside Figma Desktop. The harness cannot confirm how the real theme variables, the real undo history or a real file behave.
- Dark theme was checked only against approximate values (`dark-approx-*.png`), which shows the layout holds and no color is hard-coded, not that Figma's real dark values read well. The warning and danger tints need a look in Figma.
- Keyboard order was not walked by hand after the controls moved. The existing keyboard tests pass.
- `emil-color` and `emil-surfaces` were not run, so the color and surface choices are still the provisional ones in the proposal.

## 2026-11-10 scan options follow-up

Changes Jason asked for after running the redesign in Figma Desktop.

- The panel is 800 by 480 on every screen: scan options, the page list and the workspace. It was 560 by 440, 560 by 760 and 880 by 760. The smallest size it can be dragged to is now 520 by 360. The page list takes the height that is left and scrolls inside it, so scan options is the same size with and without the list.
- On scan options, `Select all` and `Deselect all` sit above the list on the left. The page count is under the list on the left. What `Start scan` will do, or why it cannot, is directly beside the button. With pages ticked that text now reads `Ready to scan 3 pages`, because the count is on the same row.
- A page that Figma draws as a divider is drawn as a divider in the page list. It cannot be ticked and is not counted. `code.js` marks a page as a divider when Figma's `isPageDivider` is true, or when the page is empty and its name is only hyphens, en dashes, em dashes, asterisks or spaces. The name check is there because Figma's documentation for the flag does not list hyphens.
- The footer caption in the workspace is shorter, "This instance only. Overrides kept where Figma can.", so it stays on one line at the new width.
- The height is 480 because that is the smallest at which Jason's real case fits the details pane without scrolling: five best matches, the fold line and the raw name need 314px, and 480 leaves 317. At 400 the pane has 237; at 540 it has 377.
- The loading screen holds still. The counts and the place being scanned are separate lines, each one line tall and cut short with an ellipsis, so a long page or layer name no longer wraps the text and moves the Cancel button. The block is centered in the panel; it used to sit at the top.
- A button marked `hidden` is no longer drawn. The redesign's button style overrode the browser's rule for `hidden`, so the first loading screen, before scan options, would have shown a Cancel button with nothing to cancel.
- The resize grip is an arc that follows the panel's rounded corner. Figma rounds the panel by 13px, measured from a screenshot of the plugin running. The arc shares that corner's center and sits 4px inside it.

Automated checks:

- `npm test` passed with 135 tests. Five end-to-end tests are new: dividers in the page list, where the three pieces of text sit, the page list fitting the panel, the shape and place of the resize grip, and the Cancel button staying put while the progress text changes.
- `node --check code.js`, `node --check tests/core.test.js` and `git diff --check` passed.
- A new harness scenario, `manyPages`, has a flagged divider, an empty page named `---`, and a page named `---` with a frame on it, which stays a page.

Screenshots: `qa/scan-options/before/` and `qa/scan-options/after/`.

Not verified:

- Not yet run in Figma Desktop with these changes. In particular, whether Figma's `isPageDivider` is true for a page named with hyphens was not checked in a real file; the name check covers it either way.

## 2026-11-13 bulk instance swap on UI3 workspace (issue 61)

Ported scoped bulk instance swap onto the UI3 redesigned workspace in `code.js` and `ui.html`.

What changed:

- Added `repair-occurrences` and `repair-progress` messaging backed by shared `repairInstanceWithComponent()`, `runBulkRepair()`, and `summarizeRepairResults()` helpers in `code.js`. Pre-swap refusal (issue 40) and post-swap classification are identical between single and bulk paths.
- Framed bulk swaps in a single undo batch by calling `commitUndoStep()` once before the first swap executes and once after the batch finishes when at least one swap ran, omitting undo calls when zero swaps run.
- Added `Swap this one` and primary `Swap all N` footer controls (with separate `Confirm swap` and `Confirm swap of N` states and double-click guard) when 2 or more unresolved occurrences match the active bulk swap set; singleton occurrences keep `Swap instance`.
- Locked navigation, row selection, variant picking, `mark done`, `go to`, and `rescan` with live `Applying k of N…` progress while a bulk run is active, and ignored late responses if the user returns to scan options or starts another scan.
- Surfaced differing property chips on queue rows using neutral `.row-chip` dots (even for surviving properties) whenever a component-set group contains 2 or more distinct bulk swap sets.
- Kept clean swaps visible in the queue as `Repaired` (issue 39), ticked off pre-swap healthy refusals as `Done`, left failures and still-missing or unverified rows unresolved, and focused the first item needing review.

Automated checks:

- `npm test` passed with 179 tests, 0 failures, and 0 skipped tests in headless Chrome and Node. Sixteen new unit and end-to-end tests cover `runBulkRepair` undo batching, failure continuation, `PanelLogic` bulk signatures/row chips/result reconciliation, footer button hierarchy, done-row exclusion, double-click safety, live progress and control freezing, late-answer isolation, queue row disambiguation (`bulkSets` scenario), and `520 by 360` minimum layout overflow checks.
- `node --check code.js`, `node --check tests/core.test.js`, `node --check tests/e2e.test.js`, extracted `<script>` parsing via `vm.Script` on `ui.html`, and `git diff --check` all passed.

Not verified:

- Not yet run in live Figma Desktop with these changes. In particular, confirming that one `Cmd+Z` undoes an entire `Swap all N` batch cleanly in Figma's native undo history and checking override preservation on multi-instance production sets still require manual Figma Desktop QA.

## 2026-11-15 automatic page-switch rescan for Current page scope (issue 64)

Added automatic page-switch rescanning when working in `Current page` scope in `code.js` and `ui.html`.

What changed:

- `code.js` tracks `lastObservedPageId` alongside `currentpagechange` and posts `{ type: "page-changed", payload: { pageId, pageName } }` only when `figma.currentPage.id` actually changes, preventing same-page `setCurrentPageAsync` calls during `Go to layer` from triggering redundant page-change events. Starting a new scan also marks any still-active scan canceled on the main thread.
- `ui.html` listens for `page-changed`, updates `state.launch.currentPageId`, and automatically starts a fresh `Current page` scan whenever `state.scope === "current-page"` and a scan or workspace is open on a different page.
- Switching pages mid-scan cancels the superseded scan and scans the newly selected page without bouncing back to `Scan options`; switching pages while a single or bulk swap is in flight defers the rescan until the swap finishes and keeps the canvas on the page the user switched to.
- `Selection` scans, `Whole file` scans, and `Scan options` remain unaffected by page switches, and user-set `Done` marks survive switching away from a page and back during the same session.

Automated checks:

- `npm test` passed with 181 tests, 0 failures, and 0 skipped tests across `tests/core.test.js`, `tests/panel-logic.test.js`, and headless Chrome `tests/e2e.test.js`.
- `node --check code.js`, `node --check tests/core.test.js`, `node --check tests/e2e.test.js`, extracted `<script>` parsing via `vm.Script` on `ui.html`, and `git diff --check` all passed.

Not verified:

- Not yet run in live Figma Desktop with these changes. Manual Figma Desktop QA is needed to confirm page-switching feel across large multi-page files and divider pages.

### Follow-up from review: a deferred swap's result is carried to the new page

A swap that finished after the user had switched pages started the deferred scan and dropped its own answer, so a failed or partly failed swap left no trace. `ui.html` now puts the answer into words before the scan replaces the list (`leftPageRepairNotice()`, `leftPageBulkNotice()`), keeps it in `state.carriedNotice`, and shows it when the new page's results appear. The message names the page that was left and does not point at a highlighted row. If the scan ends on scan options instead, the message goes in front of the scan's own notice. The canvas still stays on the page the user switched to.

- `npm test` passed with 189 tests, 0 failures, and 0 skipped tests. New end-to-end cases cover a single swap that fails, a bulk swap run that partly fails, and the message clearing on the next Go to; the existing mid-swap case now also checks the success message.
- Not covered: a swap whose answer reaches the panel a moment before Figma reports the page change. Its message is shown on the old list and the scan that follows clears it, as it clears any notice.

## 2026-11-15 visual preview for selected replacement variant (issue 65)

Added an offline visual preview below the `Replace with` table for the selected replacement variant in `code.js` and `ui.html`.

What changed:

- `code.js` handles `preview-variant` via `buildPreviewExportSettings()` and `inspectVariantPreview()`, exporting the selected sibling `ComponentNode` with `exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } })` for standard components and clamping oversized components (`max(width, height) * 2 > 800`) to an `800px` `WIDTH` or `HEIGHT` constraint. `manifest.json` remains `networkAccess.allowedDomains: ["none"]`.
- `ui.html` renders `#variant-preview-slot` inside `.details-body` directly below the `Replace with` table (and above `Raw orphan component name`), displaying a `Preview` header with `W × H` dimensions, a theme-aware transparency checkerboard stage sized at `1x` CSS dimensions for crisp `@2x` Retina rendering, a `prefers-reduced-motion` safe skeleton while exporting, calm prompt/fallback states when unselected or if export fails, and automatic omission on repaired rows.
- Previews are cached per `componentId` using `Blob` object URLs, revoked on `clearResults()` and `resetForScan()`, and patched into `#variant-preview-slot` in place when `variant-preview-result` arrives so keyboard focus, `.details-body` scroll position, and armed swap states remain undisturbed.
- `Scan options` keeps its compact `800 by 480` startup height while entering the swap workspace expands the default window height to `800 by 960` (`MAX_PLUGIN_SIZE` raised to `1200 by 1200`) so the comparison table, preview stage, and raw orphan disclosure fit comfortably without scrolling; returning to `Scan options` restores `800 by 480` unless the user manually resized the panel.

Automated checks:

- `npm test` passed with 187 tests, 0 failures, and 0 skipped tests across `tests/core.test.js`, `tests/panel-logic.test.js`, and headless Chrome `tests/e2e.test.js`.
- `node --check code.js`, `node --check tests/core.test.js`, `node --check tests/e2e.test.js`, extracted `<script>` parsing via `vm.Script` on `ui.html`, and `git diff --check` all passed.

Not verified:

- Not yet run in live Figma Desktop with these changes. Manual Figma Desktop QA is needed to check light and dark theme contrast of white-on-transparent and dark-on-transparent variants over the checkerboard stage and verify `exportAsync` speed on complex production components.

## 2026-11-15 immediate single swap and confirmed bulk swap (issue 68)

Updated the swap footer behavior in `ui.html` so single-occurrence swaps execute immediately while bulk swaps keep two-step confirmation.

What changed:

- `Swap instance` (singleton occurrences) and `Swap this one` (when `bulkCount >= 2`) now dispatch `repair-occurrence` on the first press without an intermediate `Confirm swap` / `Cancel` prompt, showing `Applying…` on `#repair` for that occurrence while in flight and ignoring trailing clicks of a multi-click (`event.detail > 1`) so advancing to the next occurrence never swaps a second instance unintentionally.
- `Swap all N` (`#repair-bulk`) retains two-step confirmation (`Confirm swap of N` alongside `#cancel-swap`) and the `400ms` arming / multi-click guard (`isPartOfArmingGesture`), with `#cancel-swap` focus fallback updated to return keyboard focus to `#repair-bulk`.

Automated checks:

- `npm test` passed with 187 tests, 0 failures, and 0 skipped tests across `tests/core.test.js`, `tests/panel-logic.test.js`, and headless Chrome `tests/e2e.test.js`.
- `node --check code.js`, `node --check tests/core.test.js`, `node --check tests/e2e.test.js`, extracted `<script>` parsing via `vm.Script` on `ui.html`, and `git diff --check` all passed.

Not verified:

- Not yet run in live Figma Desktop with these changes. Manual Figma Desktop QA is needed to confirm the feel of rapid one-click occurrence cleanup alongside two-click `Swap all N` confirmation.

### Follow-up from review: the double-click guard and the swap lock

- The guard that stops a double-click on `Swap this one` from also pressing `Mark done` expired `400ms` after the swap was sent, so the second click of a slow double-click got through and marked the next occurrence done. It now follows the gesture: it holds from the click that sent the swap until the next fresh press (`singleSwapGesture`), however late the later clicks arrive.
- A scan, or leaving for scan options, released the single-swap lock while the main thread was still applying the swap. Another swap could then start, and the first swap's answer released the second one's lock. The lock now stays until the answer to its own request arrives (`handleRepairResult()` matches `requestId`), so an occurrence re-listed by a Rescan keeps showing `Applying…` and no second swap or bulk swap run can start meanwhile.
- `npm test` passed with 191 tests, 0 failures, and 0 skipped tests. New end-to-end cases cover a slow double-click (which fails with the guard switched off) and a Rescan pressed during a single swap.

## 2026-11-15 redundancy redesign: every fact has one owner

Rebuilt the workspace in `ui.html` to the plan in `specs/plan-workspace-redundancy.md`. `code.js` is unchanged.

What changed:

- **Queue order.** `PanelLogic.displayOrder()` puts a finished scan's findings in the order the list draws them: component set, then subgroup, then document order. Row numbers, Next, Previous, and the advance after a swap or a skip read that one order.
- **Subgroups.** `PanelLogic.subgroupsOf()` divides a component set by bulk swap set whenever it holds two or more, and by frame for a single set above 40 rows. Labels say only what differs between the sets.
- **Status and counts.** An occurrence is open, repaired, fixed on canvas, or skipped (`PanelLogic.statusOf()`). The top bar and the headers count down what remains and name skips apart (`queueStatus()`, `headerCount()`). `stillDetected` and `keepNotDoneById` are gone.
- **Left pane.** A single component set gets a plain title. Rows print their number and layer name, plus their place when it is not written once above them, and carry an accessible name that starts with the number. (The first build left out a layer name that only repeated the set's; Jason put it back after seeing the screenshots.) The scan note is gone.
- **Right pane.** A one-line toolbar replaces the two-row header: the reveal button, the frames between the page and the nearest frame, the status tag, `Skip`, Previous and Next. The footer is one row with a single left slot. The raw-name disclosure, the `Go to layer` button, the swap summary and the overrides note are gone.
- **Keyboard.** `G` goes to the current layer. `Space` skips and moves on, and ignores key repeat.

Automated checks:

- `npm test` passed with 205 tests, 0 failures, and 0 skipped tests across `tests/core.test.js`, `tests/panel-logic.test.js`, and headless Chrome `tests/e2e.test.js`. The full suite was run four times in a row to look for timing failures; one run of an earlier state failed once on a double-click assertion that depended on a redraw landing between two clicks, and that assertion was rewritten to hold either way.
- `node --check code.js`, `node --check` on each test file, and `git diff --check` passed.
- `SCREENSHOTS=qa/e2e node --test tests/e2e.test.js` wrote a screenshot per test. The redesign's own are `interleaved-sets`, `interleaved-sets-armed`, `interleaved-sets-skipped`, `identical-occurrences`, `bulk-set-subgroups`, `skipped-occurrence`, `fixed-on-canvas`, `toolbar-sub-path` and `missing-value-no-note`. They were looked at; the skip notice lost its check icon as a result.
- New scenarios in `tests/harness/scenarios.js`: `interleavedSets` (the plan's seven-occurrence example) and `nestedFrames`.

Wording Jason picked on 2026-11-23, applied on 2026-11-30:

- The empty details pane with skips reads "Skipped occurrences are still broken" with "Click one in the list to repair it, or Rescan to check the file again." The skip notice reads `Skipped row 7.` The row badge for an occurrence fixed on canvas reads `Fixed`, with `Fixed on canvas` as the badge's tooltip; the toolbar tag and the row's spoken name still say `Fixed on canvas`.
- `npm test` passed with 205 tests, 0 failures, and 0 skipped tests, headless Chrome included. `node --check code.js` and `git diff --check` passed.
- `SCREENSHOTS=qa/after-361 node --test --test-name-pattern="going to an occurrence that was fixed by hand|interleaved|skip" tests/e2e.test.js` wrote `interleaved-sets-skipped.png` and `fixed-on-canvas.png`, which were looked at beside the same shots from before the change. With `Fixed`, the selected row's target icon is in view again at the default 800px width.
- Not seen in Figma Desktop, and the badge's tooltip is asserted as an attribute, not seen on screen.

Not verified:

- **Not run in Figma Desktop.** Everything above ran against the fake Figma document in headless Chrome.
- **Dark theme.** The selected row tint, the `Fixed on canvas` and `Skipped` badges, the status tag, and the footer prompt were only seen in the light theme.
- **520px minimum width with a long notice.** The stacked footer was seen at 520 by 360 with the short prompt. A long error message there was not.
- **Multi-set scrolling in a real file**, and a component set above 40 rows with several bulk swap sets.
- **The raw-name fallback.** No test scenario produces an occurrence whose values cannot be read, so the row that shows the raw name as text has no end-to-end coverage. The tooltip is covered.
- **Tooltips.** `title` tooltips (Rescan, the reveal button, the subgroup signature, the sub-path trail, `Go to layer (G)`) are asserted as attributes, not seen on screen.
- **The proposed wording** in the plan is built as written and has not been confirmed by Jason.

## 2026-11-20 nested-instances explanation

Under "N nested instances not scanned" the excluded footer now shows the line Jason chose on 2026-11-19: "These sit inside other instances, which the scan doesn't open. To check one, select it and rescan." It shows whenever the count does, in the footer's caption style. `code.js` is unchanged.

Automated checks:

- `npm test` passed with 205 tests, 0 failures, and 0 skipped tests, headless Chrome included. Two end-to-end tests now check the line: it shows under the count in the `basic` and `nested` scenarios, and is gone when a directly selected nested instance leaves nothing skipped.
- `node --check code.js` and `git diff --check` passed.
- `SCREENSHOTS=qa/after-309 node --test --test-name-pattern="excluded footer leaves out" tests/e2e.test.js` wrote `excluded-footer.png`, which was looked at.

Found while checking:

- **Rescan does not scan a newly selected nested instance.** Rescan repeats the scan before it: the page, or the layers originally selected (`getScanRoots` in `code.js`). In the harness, selecting the nested instance and pressing Rescan left it unscanned after both a Current page and a Selection scan. Checking one takes Scan options, then Selection, then Start scan. The line is built as worded; this is flagged for Jason.

Not verified:

- **Not run in Figma Desktop.** The line's wrap at the 520px minimum width and its colour in the dark theme were not seen.

## 2026-11-20 browse excluded instances (missing main components and unknowns)

Rebuilt the May feature on the current panel, narrowed as Jason decided on 2026-11-19. The plan's status section in `specs/plan-browse-excluded-instances.md` says where the build differs from the May decisions.

What changed:

- **`code.js`.** Each diagnostic carries `componentName`: the set's name, or the component's own, for the component a broken instance last pointed at. An instance whose variant properties cannot be read now has its main component read once for that name. Healthy instances are classified as before, without the read.
- **Excluded footer.** Each reason opens to its instances, grouped by `componentName` in name order, with "Unknown component" last. Reasons start closed; a reason with more than 40 instances opens with its groups closed. The footer keeps its scroll across redraws. The open reasons and groups, and the card, survive a rescan.
- **Card.** Clicking an instance goes to it (select and zoom) and shows a read-only card in the details pane: layer name, page and path, reason, last known component, raw error in a closed disclosure, `Reveal in Figma`, `Close`. The active occurrence stays as it was underneath.
- **Keyboard.** With the card open, `G` goes to the excluded instance and `Space` with nothing focused does nothing. `N`, `P` and a queue row close the card.
- **Harness.** New scenarios `excluded` and `manyExcluded`; `instance.__setMissingMain()` lets a test mend a broken instance between scans.

Automated checks:

- `npm test` passed with 212 tests, 0 failures, and 0 skipped tests, headless Chrome included. New: two unit tests in `tests/panel-logic.test.js` (grouping and order; the page-and-path line), written before the code, and five end-to-end tests (the list and the card; keyboard with the card open; a late swap answer leaves the card and the canvas alone; rescan keeps then closes the card; a reason above 40 opens with its groups closed, and the footer keeps its scroll). The late-swap test was checked to fail without its fix. Two older end-to-end tests read the reason rows through the new markup.
- The first build keyed groups with a NUL separator, which an HTML attribute turns into U+FFFD, so a group above 40 could not be opened. The end-to-end test caught it; keys are now JSON.
- `node --check code.js` and `git diff --check` passed.
- Screenshots looked at: `qa/after-90/excluded-card.png` (800 by 960) and `qa/after-90/excluded-card-520.png` (520 by 600, panes stacked, raw error open, no horizontal overflow).

Not verified:

- **Not run in Figma Desktop.** In particular, whether Figma lets the plugin read the main component of an instance whose component set has errors is assumed by the harness, not checked. If it cannot, those instances group under "Unknown component" and the card says "Unknown".
- **Scan time on a large file** with many instances of a broken set, where each now costs one more read.
- **Dark theme** and **real canvas selection and zoom**: the harness logs the selection and zoom calls; it does not show them.

## 2026-11-30 nested-instances explanation, second sentence revised

Jason picked new wording on 2026-11-23, because Rescan does not scan a newly selected nested instance (see the finding above). The line now reads: "These sit inside other instances, which the scan doesn't open. To check one, select it, then scan the selection from Scan options." `code.js` is unchanged.

Automated checks:

- A new end-to-end test follows the line step by step in the `nested` scenario: a Current page scan lists nothing, then selecting the nested instance, pressing Scan options, choosing Selection and starting a scan lists it.
- `npm test`, `node --check code.js` and `git diff --check` passed, headless Chrome included.
- `SCREENSHOTS=qa/after-309-rev node --test --test-name-pattern="excluded footer leaves out" tests/e2e.test.js` wrote `excluded-footer.png`, which was looked at: at the default 800px width the line wraps to four lines in the 240px list, in the caption grey.

Not verified:

- **Not run in Figma Desktop.** The line's wrap at the 520px minimum width and its colour in the dark theme were not seen.
