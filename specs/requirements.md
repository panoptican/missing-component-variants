# Missing Component Variants plugin requirements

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
- A simple done checkbox per occurrence.
- Optional one-at-a-time variant repair if the API probe proves it is viable.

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

- Stream results progressively while scanning.
- Keep the UI responsive during large scans.
- Allow canceling an active scan.
- Append new findings without disruptive reordering while the user is working.
- Sort after scan completion.
- Preserve the current active item while new findings arrive.

For Selection scope, scanning should include all descendants inside selected frames, groups, sections, pages, and selected main components or component sets.

The scanner should not descend into ordinary component instances. If broken instances exist inside an instance, the plugin should not surface them from that instance. The user should select or inspect the actual main component source instead.

The UI should show an unobtrusive skipped count, such as:

> Skipped nested contents of 83 component instances

Clicking or hovering that message can explain:

> Nested contents inside instances are skipped to avoid changing instance overrides. Select the main component to inspect its internals.

## Detection requirements

The plugin must distinguish missing variants from missing main components before including an occurrence.

Expected classification:

- Include: instance is still associated with an existing component/component set, but its selected variant combination is invalid or missing.
- Exclude: instance's main component is missing and Figma offers Restore Component instead of Reset to default.

The exact detection approach depends on what the public Figma plugin API exposes. Detection must be proven in the API probe before building the polished UI.

## Results layout

Use a grouped table hybrid:

- Top-level groups are component names, sorted alphabetically.
- Each group shows count and done progress.
- Expanding a group shows individual occurrences.
- Occurrences within a group are sorted by page order, then layer/document order.

Each occurrence row should include enough context to distinguish repeated names:

- Done checkbox
- Page
- Nearest meaningful parent container
- Layer path or breadcrumb in details
- Issue confidence or issue type if needed internally

The nearest meaningful parent container should be the nearest useful ancestor, preferring:

- Frame
- Section
- Component
- Component set
- Page

Groups and auto-layout wrappers can be skipped unless there is no better parent.

## Main UI

The plugin window should be resizable if supported by the current Figma API. Use an initial size around 720 by 640.

The primary layout should be two-pane:

- Left pane: grouped results list.
- Right pane: selected occurrence details and actions.

At narrow widths, the UI can stack the detail panel below the selected row.

Selecting a row should immediately navigate to that occurrence in Figma. The plugin should select and zoom to the target node. Include an explicit Go to control as well, for clarity and keyboard accessibility.

## Queue workflow

Each occurrence has a single done checkbox.

Checked means the user is done with that item, whether because they fixed it, deleted it, accepted it, or intentionally chose not to handle it.

Unchecked means the user wants it to remain in the queue.

Checked rows stay visible but visually de-emphasized. Do not move them to a separate completed area in v1.

Next should navigate to the next unchecked item. Previous should navigate to the previous unchecked item.

If the user clicks Next and the current item was fixed manually or removed, the plugin should auto-check that item before moving on.

If the current item is still broken and unchecked, Next should still move forward and leave it unchecked. The skipped item remains in the queue and can be revisited later.

Same-session checkbox state should be preserved by node id across rescans where possible. Do not persist it across plugin runs in v1.

## Rescan behavior

During scanning, show Cancel.

After scan completion, show Rescan.

Rescan should refresh current findings while preserving same-session checked state for matching node ids where possible.

If a checked node still appears broken after rescan, keep it checked but indicate that it is still detected so the user can reconsider.

## Variant repair

The first full plugin should be primarily a navigator/checklist. It may include one experimental repair action if the probe proves the API supports it:

> Swap this occurrence to a selected valid variant from the same component set.

Repair should be one occurrence at a time in v1.

No group-level bulk repair should ship until the one-at-a-time workflow is proven reliable on real broken examples.

When replacement variants are shown, parse variant names into property/value chips where possible, with raw variant names as fallback.

The plugin can suggest a closest valid variant, but must require explicit confirmation before applying it.

Closest-match scoring should be simple and explainable:

- Prefer the valid variant with the most matching variant properties.
- Resolve ties by document order or default variant preference.

Repair should initially rely on Figma's `swapComponent()` behavior to preserve overrides. Manual replay of component properties should only be added if the probe proves a specific gap.

After applying a repair, show lightweight undo guidance:

> Applied. Use Cmd+Z to undo.

Do not build a custom undo system in v1.

## Keyboard shortcuts

Support simple queue shortcuts when focus is not inside a form control:

- `N`: next unchecked
- `P`: previous unchecked
- `Space`: toggle done for current occurrence

Avoid ambiguous Enter-key behavior in v1.

## Large-file behavior

The plugin should be designed for large design-system files.

Priorities:

- Progressive scan results.
- Cancelable scans.
- Responsive UI during scanning.
- Stable active item while scan continues.
- Page checklist for whole-file scans.

Search is intentionally deferred. Alphabetized groups and page-order occurrence sorting are enough for v1.

## Open product questions

- Should a later version support hiding done rows?
- Should a later version support search across group names, pages, parent containers, and paths?
- Should a later version persist checked state per Figma file?
- Should a later version offer group-level bulk repair once replacement behavior is proven?
