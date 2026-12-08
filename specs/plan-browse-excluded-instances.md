# Plan — Browse excluded instances

Result of a grilling session on 2026-05-15. The feature lets users drill into the "{N} excluded or unknown instances" panel, see the individual instances under each reason, and click any one to investigate it manually in Figma. No swap/repair affordances for these — investigation only.

## Status

- **Narrowed by Jason on 2026-11-19.** Rebuild it on the current panel, but only for the missing main component and unknown reasons. Those instances are listed by the component they last pointed at, and a click selects and zooms to the instance and shows a read-only card: layer name, page and path, reason, last known component name, raw error (folded) and Reveal in Figma. No swap or repair. The healthy reasons stay as counts.
- **Built on 2026-11-20** on `feat/browse-excluded-instances`, stacked on `feat/nested-instances-note`. The May build (`1a1f570`, kept on the tag `archive/claude/funny-wescoff-b31efd`) was read for reference only: `main` had been redesigned twice since. Not run in Figma Desktop; see `specs/verification.md`.
- **Where the build differs from the decisions below:**
  - **Healthy instances are not listed at all.** Since the footer was reworked (#30), it leaves healthy instances out, so every reason it shows is a missing main component or an unknown, and every reason opens. "The healthy reasons stay as counts" therefore changes nothing: there are none on screen. Bringing their counts back would be a separate change.
  - **Q4 and Q5. Always grouped, by last known component.** Every reason's instances are grouped by component name, not only above 40. Groups are in name order; instances whose component could not be read come last as "Unknown component". A reason with more than 40 instances starts with its groups closed, like the queue's subgroups.
  - **Q6. The card is narrowed** to the fields Jason listed. It has no classification badge, parent line, component set line, separate raw orphan name, or link to the main component. For an unknown instance the raw orphan name is its last known component name. The card has a `Close` button, which the plan did not have, so there is a way back other than clicking a row.
  - **Q7. The active occurrence is not cleared.** `state.excludedId` puts the card in the details pane over the active occurrence, which stays as it was. `Close`, a queue row, `N` or `P` brings it back. While the card is open the queue draws no row as selected, `G` goes to the excluded instance, and `Space` with no control focused does nothing, so it cannot skip an occurrence the user cannot see.
  - **Q9. Built as A.** The footer, its open reasons and groups, and the card survive a rescan. The card closes when its instance is no longer excluded.
  - **Q10.** Rows reuse the queue row's markup and look, without a number or status: they are not in the queue.
  - **Q12. One main-component read for some excluded instances.** An instance whose variant properties cannot be read (Figma's "Component set for node has existing errors") returned before its main component was read, so it had no name to group by. The scan now reads its main component once, for the name of its set or itself. Healthy instances still return before that read, so a scan of a healthy file costs the same. A file with many instances of a broken component set pays one read per such instance, the same as a non-variant instance already costs. Whether Figma lets the main component of such an instance be read has not been checked; if it does not, those instances are grouped under "Unknown component".
  - **Q13.** The nested count is a count plus the explanation line from `feat/nested-instances-note`, not a reason row.
  - **Not built:** the >40 split by frame inside a group, and any change to Previous and Next (Q3 stands).

## Why

The plugin is becoming the one-stop surface for instance issues in a file. Today the excluded-instances panel is a reason-by-count rollup; users with files containing many excluded instances (the test file has ~27,000) have no way to drill in. They want to see *which* instances landed in each bucket and click through to investigate them manually in Figma.

## Non-goals

- **No instance swap or repair UI for excluded instances.** Investigation only.
- **No "Mark done" or workflow completion state for excluded instances.**
- **No participation in the Previous / Next toolbar shortcuts** — those remain a fast path through repairable missing-variant findings.
- **Do not slow down the primary scan.** Anything that would add an async call per instance during scanning is rejected.
- **Skipped-nested-contents row stays stat-only** (no expansion).

## Design decisions

### Q1. Where the per-instance list lives — **A. Expand-in-place**

Each reason row in the existing diagnostics-footer becomes its own collapsible group. Click the row → reveals the instances under that reason. Reuses current panel real estate; no new tab or page.

### Q2. Click behavior on an instance row — **B. Focus + read-only detail pane**

Clicking an instance does both:
1. `figma.viewport.scrollAndZoomIntoView` + select the node in Figma (reuse existing focus path at code.js:827–829).
2. Swap the right pane to a read-only detail card for the diagnostic.

### Q3. Previous / Next nav — **A. Stays missing-variant-only**

Excluded instances are not in the Prev/Next iteration order. They're a browse surface, not a workflow.

### Q4. Long-list handling — **A. Reuse existing sub-grouping pattern**

Top-level grouping is by reason; when a reason has many instances, sub-group them using the same threshold (>40, ui.html:1271) and pattern as `buildSubgroups`.

### Q5. Sub-group key — **A. Main component / component-set name** (with Q12 constraint)

- **"Main component is still attached"** → sub-group by `component.name`. Free — `component` is already in hand at code.js:482.
- **"Variant properties are readable"** → sub-group by **instance name** only (no extra Figma calls — see Q12).
- **"Missing main component" / "unknown"** → sub-group by `rawOrphanName` when present, else error text, else instance name.

Sort ordering inside each sub-group: `pageOrder`, then `documentOrder` (existing convention).

### Q6. Right-pane detail card contents — **B. Investigation card**

Read-only card showing:

- Layer name (large) and classification badge.
- Page name + full breadcrumb.
- Reason sentence.
- Parent context (layer name + type), when present.
- Main component name (when captured), linked — clicking focuses the main component if it lives in this file.
- Component-set name when present.
- Raw orphan name when present (only meaningful for orphan/unknown cases).
- Raw error text in a collapsed `<details>` when present.
- "Reveal in Figma" button (useful when the user has panned away from the focused node).

No action buttons beyond Reveal. No swap UI. No "Copy node ID" yet — easy to add later if requested.

### Q7. Selection state — **A. Separate `state.selectedDiagnosticId`**

A new state field, parallel to `state.activeId`. They're mutually exclusive in effect (only one detail surface in the right pane at a time), but tracked separately so the existing missing-variant code paths — active rail, Mark done, Prev/Next, swap — remain untouched.

Clicking a missing-variant row clears `selectedDiagnosticId`; clicking an excluded row clears `activeId`.

### Q8. Master toggle vs. per-reason expanders — **A. Both**

- Keep the existing master "Show / Hide" on the diagnostics-footer header. Same behavior as today — collapsed shows headline only.
- When the master is expanded, each reason row becomes independently expandable to reveal its instances.
- **Reason rows default collapsed** when the master is opened. Opening the master should not dump hundreds of rows on screen.

### Q9. Rescan persistence — **A**, with **C** as fallback

Target behavior:

- Master open/closed state survives rescans.
- Per-reason expanded set survives rescans (keyed by stable reason text).
- `selectedDiagnosticId` survives if the node id still exists in the new diagnostics; cleared otherwise (mirrors `activeStillExists` logic at ui.html:1800).

If state bookkeeping turns out hairy during implementation, fall back to **C**: reset diagnostics UI state on every rescan.

### Q10. Row visuals — **A. Reuse `result-row` markup and CSS verbatim**

Same layout, hover, and selected-highlight (driven by `selectedDiagnosticId`). No done state. No visual distinction from missing-variant rows — the structural context (nested under reason groups, inside diagnostics-footer, below findings) already separates them.

### Q11. Empty-state nudge — **D. None**

When the user has 0 missing variants and many excluded, do not auto-expand the master and do not add a hint line. Users find the panel on their own.

### Q12. Perf tradeoff for grouping — **B. Don't add scan-time async calls**

For the "Variant properties are readable" branch, `classifyInstance` early-returns at code.js:453–459 before calling `getMainComponentResult`. We do **not** add that call for grouping purposes. Sub-group those instances by instance name instead.

Rationale: the test file has ~27,000 excluded instances. Adding an async call per instance would noticeably slow the main scan, and the user's directive is that primary-scan performance is sacred.

### Q13. Skipped-nested-contents row — **A. Stays stat-only**

The synthetic `skipped nested contents` row in the diagnostics table (ui.html:1513) is a coverage stat, not a per-instance issue. It remains inert — no expand affordance. The reason rows around it become expandable.

## Implementation outline

Approximate change shape. Implementation may diverge; this is for orientation.

### `code.js`

1. In `classifyInstance` for the "Main component is still attached" branch (code.js:496–500), include `mainComponentName: component.name` and `componentSetName` (when `component.parent` is a `COMPONENT_SET`) on the returned object so they reach the diagnostic.
2. Plumb those two fields through `inspectCandidate` (code.js:390) onto the diagnostic.
3. No other scan-side changes. **Do not** call `getMainComponentResult` from the readable-variant-props branch.

### `ui.html`

1. Introduce `state.selectedDiagnosticId` and `state.expandedReasons` (Set of reason keys), and `state.diagnosticsExpanded` continues to drive the master toggle.
2. Refactor `renderDiagnostics` (ui.html:1502):
   - Master collapsed → unchanged.
   - Master expanded → render reason rows as buttons with a collapsed-by-default expander. Sort by count desc (current behavior).
   - Expanded reason row → render sub-groups via a diagnostic-flavored variant of `buildSubgroups`, then individual `result-row`s within each.
3. Sub-group key derivation per Q5.
4. New `renderDiagnosticDetail()` for the right pane (Q6). Mutually exclusive with the missing-variant workspace render — when `selectedDiagnosticId` is set, this replaces the active rail + missing-variant rows.
5. Wire row clicks: set `selectedDiagnosticId`, clear `activeId`, post a `focus-node` message to `code.js` with the node id (reuse existing handler).
6. Rescan persistence: in the post-scan reducer (around ui.html:1791), retain `selectedDiagnosticId` only if the id appears in new diagnostics; retain `expandedReasons` and `diagnosticsExpanded` unconditionally.

### Tests

- Diagnostic shape carries `mainComponentName` / `componentSetName` in the attached-main branch.
- Sub-grouping key selection per reason class.
- Sort order within sub-groups (page then document order).
- Mutual exclusion of `activeId` and `selectedDiagnosticId`.
- Rescan: preserved expanded-reasons; selection survives when id persists, cleared when it doesn't.

## Open follow-ups

- If users start asking for copyable node ids or "focus main component" buttons in the detail card, revisit Q6 (we deferred Option C).
- If "which parent instances had contents skipped?" becomes a real ask, revisit Q13 (we deferred B/C).
- Implementation may discover that Q9-A rescan persistence is more bookkeeping than it's worth; in that case fall through to Q9-C and don't agonize over it.
