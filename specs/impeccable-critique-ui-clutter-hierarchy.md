# Impeccable critique: UI clutter hierarchy

Target: `qa/ui-clutter-hierarchy` screenshots of the Figma plugin UI  
Primary source: screenshot review, with `ui.html` source check for structure and detector output  
Constraint: this is a Figma plugin, not a web project. I did not load it in a browser or inspect live plugin behavior.

## Design health score

| # | Heuristic | Score | Key issue |
|---|---:|---:|---|
| 1 | Visibility of system status | 3 | Scan status, counts, selection, and repair feedback exist, but the top-right status duplicates selected-state language and has weak hierarchy. |
| 2 | Match system / real world | 3 | The domain language is mostly correct for design-system users, but raw orphan names and diagnostics read more like implementation logs than repair workflow. |
| 3 | User control and freedom | 3 | Scan options, rescan, previous, next, mark done, and native Cmd+Z guidance are present. The confirm flow is still browser-native and visually detached from the plugin. |
| 4 | Consistency and standards | 3 | Controls mostly follow one vocabulary, but rows, variant candidates, diagnostic cards, pills, and missing-property rows all compete as separate component languages. |
| 5 | Error prevention | 3 | One-at-a-time swap and disabled confirm protect the risky action. The replacement list still encourages a scroll-and-pick workflow with limited comparison support. |
| 6 | Recognition rather than recall | 3 | Page, parent, missing properties, raw fallback, and suggested replacement are visible. The user must still mentally compare repeated variant strings across a long list. |
| 7 | Flexibility and efficiency | 3 | Next, previous, done, and keyboard shortcuts exist. The UI does not surface those shortcuts, and the queue loses working-room because diagnostics share the same pane. |
| 8 | Aesthetic and minimalist design | 1 | The central failure: every layer is visually loud. Rows, replacement options, diagnostics, and explanatory copy all use similar weight and repeated card treatment. |
| 9 | Error recovery | 2 | Repair failure text and Cmd+Z guidance exist. There is no visible recovery path in the screenshots for uncertain diagnostics or a bad replacement choice besides native undo. |
| 10 | Help and documentation | 2 | The skipped-count tooltip and explanatory copy help, but diagnostics and orphan data need progressive disclosure instead of always-on debug detail. |
| **Total** |  | **26/40** | **Acceptable: strong functional foundation, significant hierarchy work needed before users feel fast and confident.** |

## Anti-patterns verdict

This does not look generically AI-generated. It looks like an honest internal tool that has accreted every useful debugging and repair detail into the main surface. That is a better problem to have, but it still creates product friction.

The slop risk is not gradients, glass, fake delight, or marketing polish. The risk is "developer console in a plugin window": raw classifications, repeated diagnostic cards, long variant strings, and dense equal-weight sections crowd the cleanup workflow.

Deterministic scan:

- `npx impeccable detect --json ui.html` found three `overused-font` findings for Inter, Helvetica, and Arial.
- I treat those as false positives for this target. A Figma plugin should use native-feeling typography. Distinctive brand typography would likely make the plugin less trustworthy.
- The detector did not catch the real issue because the real issue is task hierarchy, not generic web anti-patterns.

## Overall impression

The product intent is solid: a two-pane queue plus contextual repair panel is the right shape for missing-variant cleanup. The current interface shows too much of the system model at once, so the user has to keep re-identifying what matters: current item, missing value, safest replacement, and next queue action.

The single biggest opportunity is to make the right pane a decision surface, not a scrollable debug report.

## What's working

The split layout is directionally right. Results stay available while the selected occurrence details and repair controls remain in view.

The missing-variant property rows are useful. Showing `Size`, `Type`, `State`, and whether each is available makes the core problem concrete.

The product boundary is visible. "Repair applies to this occurrence only," excluded diagnostics, skipped nested instances, and explicit swap confirmation all reinforce that v1 is cautious.

## Priority issues

### [P1] Diagnostics are stealing the task surface

Why it matters: Screenshots 3 and 4 show the details pane dominated by diagnostics after the replacement list. The left side is empty while the right side scrolls through repeated "Tab button base" cards. This makes excluded cases feel as important as repairable findings, even though the product requirement says they should stay out of the v1 queue.

Fix: Collapse diagnostics by default into a single row: `153 excluded or unknown instances`. Add a disclosure button for "Show diagnostics" and limit the expanded view to a compact table or grouped counts by reason. Keep individual diagnostic cards out of the default repair flow.

Suggested command: `$impeccable distill qa/ui-clutter-hierarchy`

### [P1] Replacement candidates are too large and too repetitive

Why it matters: The replacement list consumes the right pane with repeated card blocks. The user is trying to compare variant values, but each option repeats the full raw name plus chips. Scanning becomes vertical search instead of direct comparison.

Fix: Replace candidate cards with a compact selectable table or radio-list. Use columns for `Size`, `Type`, `State`, and `Score`; mark the suggested option with a subtle label. Show the full raw name only in a secondary detail line or tooltip. Keep `Confirm swap` sticky at the bottom of the details pane once a candidate is selected.

Suggested command: `$impeccable layout qa/ui-clutter-hierarchy`

### [P1] The selected occurrence header wastes the most valuable area

Why it matters: In screenshot 1, the right pane starts with `Select`, then `Go to`, `Mark done`, then section labels. The title repeats the row name but does not answer the user's next question: what is broken and what should I do?

Fix: Reframe the top of the detail pane around the decision:

`Select / Tabs / Vertical tabs`  
`Missing Type=Default. 11 occurrences in Select, 0 done.`  
Primary actions: `Go to`, `Mark done`, `Next`

Then show the property comparison. This makes the details pane immediately about the current repair decision.

Suggested command: `$impeccable clarify qa/ui-clutter-hierarchy`

### [P2] The results list has too little hierarchy inside repeated rows

Why it matters: Every row starts with a checkbox, bold `Select`, and a long metadata line. The repeated component name dominates, while the distinguishing information is buried in a long comma-separated string.

Fix: Make rows dense but structured:

- First line: occurrence name plus compact done state.
- Second line: page and nearest meaningful parent.
- Third line only when needed: missing properties as chips, for example `Type=Default missing`, `Size=sm`, `Breakpoint=Mobile`.

The group header can carry `Select 0/11 done`, so individual rows do not need to repeat `Select` with the same visual weight.

Suggested command: `$impeccable layout qa/ui-clutter-hierarchy`

### [P2] Warnings rely on color and side accent treatment

Why it matters: The missing-value row uses a yellow side stripe and yellow status text. The text helps, but the colored stripe is doing too much visual work and is explicitly banned by the skill's design laws. It also makes the row look like an alert card rather than a property comparison row.

Fix: Remove the thick side stripe. Use a full-row warning tint, an inline warning icon if available, and the explicit text `Missing value`. Keep property/value/status columns aligned so the warning is read as data, not decoration.

Suggested command: `$impeccable polish qa/ui-clutter-hierarchy`

## Cognitive load

Failure count: 4, critical.

- Too many visible decision points at once: scan navigation, group queue, done state, missing values, replacement candidates, confirm swap, skipped count, diagnostics.
- Candidate selection shows more than four options with little filtering or grouping.
- Progressive disclosure is underused. Diagnostics, raw orphan names, and repeated candidate names are always visible.
- The core repair decision is not isolated from implementation detail.

The good news: this is mostly hierarchy debt, not interaction model debt.

## Persona red flags

### Alex, power user

Alex can move through the queue with Next, Previous, and done, but the UI does not visually privilege the queue rhythm. Replacement selection is slow because candidates are large cards rather than a compact comparison control. Diagnostics should not occupy the same scroll path as the active repair.

### Jordan, first-timer

Jordan can understand that this is about missing variants, but "Raw orphan component" and repeated diagnostic reasons pull them into plugin internals too early. The UI needs a plain-language default layer: "This instance asks for a Type value that no longer exists."

### Sam, accessibility-dependent user

Sam benefits from real buttons and checkboxes in `ui.html`, but there are risks: selected rows and warning states depend heavily on visual styling, there is no obvious visible focus styling in the CSS, and `status` updates are not declared as a live region. The screenshot critique cannot verify screen reader output, but the source suggests this needs a follow-up accessibility audit.

## Minor observations

- The top-right status reads `Selected Select`, which is both repetitive and unclear. Prefer a status like `11 findings` or `Active: Select`.
- The selected row color is strong enough to compete with the primary blue `Rescan` button. Consider a subtler selected row surface plus stronger focus ring.
- `Confirm swap` appears disabled in the screenshot but still has a large filled blue surface. Disabled primary actions should be visually quiet.
- The skipped nested instance count is useful but too prominent at the bottom of the results list. It belongs in a compact footer with an info affordance.
- The native `window.confirm()` swap prompt will feel jarring inside Figma. A small inline confirmation state would keep the user oriented.

## Questions to consider

- What is the one thing the right pane should make obvious within two seconds: the missing value, the suggested replacement, or the next queue action?
- Should diagnostics be a maintainer mode rather than part of the normal designer workflow?
- Would a property-comparison table make replacement choice feel safer than a list of raw variant names?
- Can the left list distinguish repeated `Select` rows without making every row taller?

## Recommended next pass

Run a narrow hierarchy pass, not a full redesign:

1. Collapse diagnostics by default.
2. Convert replacement candidates to a compact comparison list.
3. Rewrite the selected occurrence header around the repair decision.
4. Restructure rows so distinguishing context beats repeated component names.
5. Add visible focus styling and live-region status semantics while touching the UI.

Trend for `qa-ui-clutter-hierarchy`: first run, no trend yet.
