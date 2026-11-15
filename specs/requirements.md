# Missing Component Variants plugin requirements

Last brought in line with the plugin as built on 15 November 2026 (including the redesigned workspace, scoped bulk swap, automatic page-switch rescanning for Current page scope, and selected replacement variant preview). Where the plugin deliberately departs from the first version of this document, the text below describes the plugin, and [Decisions since the first version](#decisions-since-the-first-version) says what changed and when.

## Purpose

Build a Figma plugin for systematically finding and working through instances whose component still exists, but whose selected component variant no longer exists.

The plugin is intentionally scoped to missing component variants. It should not attempt to repair instances whose main component is missing. Those have a different Figma repair path, different user intent, and different risk profile.

## Core problem

Existing missing-component plugins can find broken instances, but they do not support a cleanup workflow. The current pain points are:

- The plugin window is too small and cannot be resized.
- Results repeat the same component name over and over without enough context to tell occurrences apart.
- The list does not update or track progress as the user fixes items.
- The user has no reliable next/previous queue flow.
- Missing variants often require resetting to default in Figma, then manually recreating intended properties.

## Product scope

The plugin should handle:

- Missing component variants only.
- Current selection, current page, and whole-file scan scopes.
- Deep scans through selected frames, groups, sections, pages, and main components.
- Skipping nested contents inside ordinary component instances.
- A resizable, two-pane UI.
- A grouped, alphabetized results list.
- A queue workflow with next/previous navigation.
- A done state per occurrence.
- One-at-a-time variant repair by swapping an occurrence to a selected valid sibling variant from the same component set.

The plugin should not handle in v1:

- Missing main components.
- Detaching instances.
- Bulk repair across all occurrences.
- Persistent state across plugin runs.
- Search.
- Mid-scan page checklist changes.
- Custom undo.

## Launch workflow

On launch, the user chooses scan scope:

- Selection
- Current page
- Whole file

If Selection is unavailable because nothing is selected, show it disabled.

Whole-file scans should show a page checklist before scanning. All pages should be selected by default. The checklist is chosen before scan start only. If the user wants to change pages after scanning begins, they should cancel and scan again.

The launch screen should include a short boundary statement:

> This scans for instances whose component exists but selected variant is missing.

## Scanning behavior

The scanner should:

- Show a loading screen with progress while scanning, and show the results when the scan completes or is canceled. Findings are collected as the scan runs, but the list is not shown until then.
- Keep the UI responsive during large scans.
- Allow canceling an active scan. A canceled scan shows what was found so far and says the list is partial.
- Sort the findings before showing them.
- When a scan finishes, keep the occurrence the user was on if it is still listed. Otherwise start on the first occurrence not marked done.

For Selection scope, scanning should include all descendants inside selected frames, groups, sections, pages, and selected main components or component sets.

The scanner should not descend into ordinary component instances. If broken instances exist inside an instance, the plugin should not surface them from that instance. The user should select or inspect the actual main component source instead.

The excluded-instances footer under the queue shows how many nested instances were skipped on its own count line, alongside a collapsible summary of other excluded or unknown instances.

## Detection requirements

The plugin must distinguish missing variants from missing main components before including an occurrence.

Expected classification:

- Include: instance is still associated with an existing component/component set, but its selected variant combination is invalid or missing.
- Exclude: instance's main component is missing and Figma offers Restore Component instead of Reset to default.

The completed probe in `specs/verification.md` proved a reliable v1 detection path for the tested fixture:

- Healthy variants: `getMainComponentAsync()` returns a component whose parent is the original component set, and variant properties match one valid sibling component.
- Missing variants: `getMainComponentAsync()` returns a `COMPONENT` with `parent: null`. The orphan component name encodes the original component set name and deleted variant values, such as `Button/.btn-primary/.btn-extra-large/.btn :enabled`.
- Missing main components: property reads or main-component reads can throw component-set errors such as `Component set for node has existing errors`. These should be excluded from the product workflow instead of shown as repairable missing variants.

The v1 detector should include only high-confidence missing variants where all of these are true:

- The selected node is an instance.
- `getMainComponentAsync()` returns an orphan component with `type: "COMPONENT"` and no parent.
- The orphan component name can be parsed into a component set name plus variant values.
- A component set with that name can be found in the file.
- Valid sibling variants can be enumerated from that component set.

If any of those conditions fail, the occurrence should be excluded from the main queue or shown only in a diagnostics/debug surface, not treated as a repairable v1 item.

The orphan name keeps the deleted variant's values but not their property names, and the set may have gained, lost, or reordered properties since.

When there are as many values as variant properties, position is evidence. Reconstruct the pairing in this order:

1. By position. A value stays under the property in its position if that property still has it among the current variants. Properties can share values (two booleans), and a value can be deleted from one and live on under the other, so value alone would move it to the wrong property.
2. By value. A value its own property does not have goes to the one free property that has it, if no other value wants that property. This reads a set whose properties were reordered. It contradicts position, so it is a best guess and is flagged as one.
3. A value no free property has is a missing value of the property in its position.

When the counts differ, properties were added or removed and position says nothing. Only step 2 applies.

Anything still unplaced is shown as a deleted value (`Deleted value` column). Do not guess a property for it.

The raw orphan component name should remain available in details as a fallback because the probe only verified one real component-set naming pattern.

## Results layout

Use a grouped results list:

- Top-level groups are component sets, sorted alphabetically; large groups can be sub-grouped by missing signature or parent context.
- Each group and subgroup shows its count and done progress.
- Collapsing and expanding groups keeps the scroll position and selection state intact.
- Occurrences within a group are sorted by page order, then layer/document order.

Each occurrence row stays compact and scannable:

- Queue position index (`1..N`) or a check mark when done or repaired
- Occurrence layer name
- `Repaired` or `Still detected` badge when applicable (`Done` is shown in the details header, and done rows are visually dimmed)
- Page and nearest meaningful parent context (hoisted above rows when shared by every row in that section, or inline when neighbors differ)
- Distinguishing missing-value chips when occurrences inside a group differ
- Layer breadcrumb trail (on the location tooltip) and collapsible raw orphan name in details

The nearest meaningful parent container should be the nearest useful ancestor, preferring:

- Frame
- Section
- Component
- Component set
- Page

Groups and auto-layout wrappers can be skipped unless there is no better parent.

## Main UI

The plugin opens compact at `800 by 480` on scan options (and while scanning from scan options), then expands vertically to `800 by 960` when loading the swap workspace so the comparison table and visual preview fit comfortably (returning to `800 by 480` if the user navigates back to scan options). It is user-resizable between `520 by 360` and `1200 by 1200` via the resize grip, and remembers user resizing during the session.

The primary workspace layout is two-pane with a draggable and keyboard-adjustable splitter:

- Left pane: grouped results list with an excluded/skipped footer and a scan-snapshot note under the list.
- Right pane: sticky occurrence details header (name button to reveal in list, Done/Repaired tag, queue position `k of N`, `Previous`/`Next`, and `Go to layer`), scrolling comparison body, and sticky decision footer with notice slot, `Mark done`, and swap confirmation controls.

At narrow widths, the panes stack cleanly without causing whole-panel scrolling.

Selecting a row immediately navigates to that occurrence in Figma. The plugin selects and zooms to the target node. Include an explicit `Go to layer` control as well, for clarity and keyboard accessibility.

## Queue workflow

Each occurrence has a single done state. It is set from the selected item's `Mark done` control or with `Space`. Rows have no checkbox of their own.

Done means the user is done with that item, whether because they fixed it, deleted it, accepted it, or intentionally chose not to handle it.

Not done means the user wants it to remain in the queue.

Done rows stay visible, dimmed with a check mark in the row index. Do not move them to a separate completed area in v1.

Next should navigate to the next item that is not done. Previous should navigate to the previous one.

If the user clicks Next and the current item was fixed manually or removed, the plugin should mark that item done before moving on.

If the current item is still broken and not done, Next should still move forward and leave it not done. The skipped item remains in the queue and can be revisited later.

Same-session done state should be preserved by node id across rescans where possible. Do not persist it across plugin runs in v1.

## Repaired occurrences

An occurrence repaired by a swap stays in the list, dimmed with a check mark and labelled `Repaired`, and counts toward its group's done progress. Next and Previous skip it.

Opening a repaired occurrence shows what it was swapped to and keeps the sticky header and footer notice slot. It offers no further swap and no done toggle: its done state is the plugin's, not the user's note.

The status line counts repairs against what the scan found, for example `2 of 6 missing variants repaired`. A queue with everything repaired keeps its rows; it must not read as a scan that found nothing.

A new scan forgets repairs. A repaired occurrence is then either healthy and no longer found, or found again because its swap was undone, in which case it is an open occurrence, not a done one.

## Staying in step with the file

The plugin does not listen for document changes. The list is a snapshot of the last scan, and a line under the list says so. It is brought up to date where the user is looking:

- Going to an occurrence re-inspects it. One fixed by hand is marked done. A repaired one that is a missing variant again, because its swap was undone, becomes an open occurrence again.
- A done mark a re-check sets is the plugin's, like a repair, and not the user's note. A later re-check that finds a missing variant again takes it back, and a new scan forgets it. A mark the user sets or clears is theirs and is left alone.
- Next also re-inspects the occurrence it leaves.
- Just before a swap, the occurrence is re-inspected, and the swap is refused if it is no longer a missing variant. A hand fix is never overwritten.

Other canvas changes show up on Rescan.

After a clean swap the panel and the canvas move to the next occurrence that is not done.

## Rescan behavior

During scanning, show Cancel.

After scan completion, show Rescan.

Rescan should repeat the scan before it, covering the same selection, active page, or chosen pages, while preserving same-session done state for matching node ids where possible.

When a scan was started with `Current page` scope, switching pages in Figma while the scan or workspace is open automatically scans the newly active page (deferring until any in-flight single or bulk swap settles, and ignoring `Selection`, `Whole file`, `Scan options`, and same-page navigation). What a deferred swap came to is not lost with the old list: its message names the page it happened on and is shown with the new page's results, for example `Repair failed on "WIP": …` or `On "WIP": 2 swapped, 1 failed. Go back to that page to check.`

If a node the user marked done still appears broken after rescan, keep it done but indicate that it is still detected so the user can reconsider.

## Variant repair

The first full plugin should be primarily a navigator/checklist, with a one-at-a-time repair action:

> Swap this occurrence to a selected valid variant from the same component set.

Repair should be one occurrence at a time in v1.

Scoped bulk swap (`Swap all N` when 2 or more unresolved occurrences share the same component set, missing property reconstruction, and broken variant) is supported alongside single-occurrence swap (`Swap this one`), while broad cross-set or unconfirmed automation remains out of scope.

The deleted variant and replacement candidates share one unified comparison table with a column for each current variant property (plus `Deleted value` columns for unplaced values). The reference row marks only gone, missing, guessed (`Best guess`), or ambiguous (`Unclear`) values; each candidate row highlights changed values, carries its raw variant name as tooltip, and marks the top match with `Suggested`. Lower-tier candidates are folded behind an expander when more than 6 variants exist.

Below the `Replace with` table inside `.details-body`, a compact `Preview` stage lazily exports and renders a `@2x` PNG visual preview of the currently selected replacement variant component (clamped to an `800px` max edge for oversized components, cached per `componentId` via `Blob` object URLs with zero network access, and updated in place so keyboard focus, scroll position, and armed swap states remain intact).

The plugin can suggest a closest valid variant. Single-occurrence swaps (`Swap instance` or `Swap this one`) apply immediately on one click since a single swap is directly reversible with `Cmd+Z`, while bulk swaps (`Swap all N`) require a second click to confirm (`Confirm swap of N` or `Cancel`).

- A variant that matches none of the deleted variant's values is not suggested.
- The suggestion is chosen for the user only when every value of the deleted variant sits under a property that still has it, and position was not contradicted. If some values are gone, could not be placed, or were paired against their position, the closest variant is marked `Suggested` as a hint, the choice is left empty, and a note explains why.

Closest-match scoring should be simple and explainable:

- Prefer the valid variant with the most matching variant properties.
- Resolve ties by document order or default variant preference.

Repair should rely on Figma's `swapComponent()` behavior to preserve overrides. The real-file repair probe confirmed that swapping a clone of the missing variant to a valid sibling:

- Cleared the missing-variant orphan state.
- Reattached the instance to the `Button` component set.
- Preserved the visible text override.
- Preserved boolean and instance-swap component properties, while remapping their internal property ids to the replacement component.

Manual replay of component properties should not be added in v1 unless later fixtures prove a specific, repeatable gap in `swapComponent()` preservation.

After applying a repair, show lightweight undo guidance:

> Applied. Use Cmd+Z to undo.

Do not build a custom undo system in v1.

Repair remains explicitly experimental in copy and UI treatment. Before applying a swap, the detail panel should show:

- Current missing variant values reconstructed from the orphan component name.
- Selected replacement variant values.
- A short note that Figma's instance-swap behavior is used to preserve overrides.

After applying a swap, the plugin should re-inspect the occurrence and only count it as repaired if it now reads as healthy. If it cannot be read, say the swap was applied but could not be confirmed.

## Keyboard shortcuts

Support simple queue shortcuts when focus is not inside a form control:

- `N`: next occurrence that is not done
- `P`: previous occurrence that is not done
- `Space`: toggle done for current occurrence
- `1` through `9`: pick a numbered replacement candidate when details are active

Avoid ambiguous Enter-key behavior in v1.

## Large-file behavior

The plugin should be designed for large design-system files.

Priorities:

- Progress shown while scanning.
- Cancelable scans.
- Responsive UI during scanning.
- Stable active item across a rescan.
- Page checklist for whole-file scans.

Search is intentionally deferred. Alphabetized groups and page-order occurrence sorting are enough for v1.

## Probe conclusion

The probe is complete enough to proceed to the full v1 plugin:

- Detection passed for the tested real file: missing variants can be separated from healthy variants and missing main components.
- Valid sibling variants can be discovered from the matching component set.
- One-at-a-time repair passed on a safe clone of a real missing-variant fixture using `swapComponent()`.

The remaining risk is breadth, not core viability. The repair workflow should be treated as cautious v1 functionality until additional fixtures prove behavior across text overrides, nested instance swaps, visibility booleans, and more complex component properties.

## Open product questions

- Should a later version support hiding done rows?
- Should a later version support search across group names, pages, parent containers, and paths?
- Should a later version persist done state per Figma file?
- Should a later version offer group-level bulk repair after more override/property fixtures are tested?

## Decisions since the first version

Decided across May and November 2026:

- **Four differences from the first version are the design** (issue 48). Results are shown when a scan ends, not streamed into view. Done is set from the selected item or the keyboard, not a checkbox on each row. Replacement variants are a table, not loose property chips. Skipped nested instances get a count line in the footer, not a hover explanation.
- **UI3 workspace redesign** (issue 62, PR #62). The panel opens at `800 by 480` across launch and workspace, removes the redundant active-rail card above the queue in favor of a sticky details header (`Go to layer`) and sticky decision footer (`#notice-slot`, `Mark done`, `Swap instance`), renders rows on one line with a queue position / check index and hoisted shared place headers, and replaces the star/match-score columns with a unified property comparison table (`Suggested` tag and folded lower tiers).
- **Deleted values are no longer paired with properties by position alone** (issue 26). Position comes first when the counts agree, then unique unambiguous value matching (`Best guess`), leaving unmatched values under `Deleted value`. When values are gone, unplaced, or paired against position, the top variant is marked `Suggested` as a hint without preselecting it.
- **Repaired occurrences stay in the list** (issue 39), so group progress counts them and a finished queue does not read as empty.
- **The panel re-inspects an occurrence when the user goes to it and before a swap** (issue 40), and does not listen for document changes. After a swap the canvas still moves to the next occurrence.
- **Scoped bulk swap ported onto the UI3 workspace** (issue 61). When 2 or more unresolved occurrences belong to the exact same bulk swap set, the footer offers secondary `Swap this one` and primary `Swap all N` (`Confirm swap of N`) while showing progress (`Applying k of N…`), locking mid-run navigation and edits, framing the entire batch in one `Cmd+Z` undo step, skipping rows marked done or already healthy, continuing past failures, and surfacing differing property chips on queue rows whenever a component-set group contains 2 or more bulk sets.
- **Automatic rescan when switching pages after a Current page scan** (issue 64). While a `Current page` scan or workspace is open, switching pages in Figma automatically cancels any superseded scan of the previous page (or waits for an in-flight swap to finish without pulling the canvas back) and scans the newly active page, while `Selection` and `Whole file` scopes remain pinned to their chosen targets.
- **Visual preview for the selected replacement variant** (issue 65). Below the `Replace with` table in `.details-body`, the panel renders a lazy offline `@2x` PNG preview (bounded at `800px` max edge for oversized components) of whichever replacement variant is currently selected, showing component `W × H` dimensions over a theme-aware transparency stage, caching per `componentId` with `URL.revokeObjectURL` cleanup across scans, and updating `#variant-preview-slot` in place so focus, scroll, and armed swaps are never disrupted. To fit the comparison table and preview comfortably without making `Scan options` oversized, `Scan options` starts compact at `800 by 480` while entering the swap workspace expands the default window height to `800 by 960` (with `1200 by 1200` maximum resize bounds) until the user resizes manually.
- **Immediate single swap vs confirmed bulk swap** (issue 68). Single-occurrence swaps (`Swap instance` on singletons and `Swap this one` on bulk sets) execute immediately on one press (ignoring trailing double-click events so advancing the queue does not swap a second instance under the cursor), while `Swap all N` retains two-step confirmation (`Confirm swap of N` and `Cancel`) with the `400ms` arming guard.
