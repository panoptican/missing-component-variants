# Impeccable critique: UI clutter hierarchy pass 2

Target: `qa/ui-clutter-hierarchy-pass-2` screenshots and `CleanShot 2026-05-15 at 03.37.21.mp4`  
Primary source: screenshot and video review, plus `ui.html` source check  
Constraint: this is a Figma plugin, not a web project. I did not load the plugin live inside Figma.

## What changed since the previous critique

This pass clearly addressed several earlier issues:

- Diagnostics are collapsed into a compact footer instead of taking over the right pane.
- Replacement candidates are now a dense comparison table instead of large cards.
- `window.confirm()` has been replaced by an inline two-step confirmation.
- Disabled `Confirm swap` is visually quieter.
- Raw orphan component names are hidden behind a disclosure.
- Missing-property rows no longer use thick side stripes.
- Result rows now expose distinguishing missing-property chips when they vary inside a group.

Those are real improvements. The remaining problems are now concentrated around long-list anchoring, repeated-row chunking, and theme/readability stress under Figma light mode.

## Design health score

| # | Heuristic | Score | Key issue |
|---|---:|---:|---|
| 1 | Visibility of system status | 3 | Finding counts and group progress are clear, but active-item context still disappears during scroll. |
| 2 | Match system / real world | 3 | The workflow language is mostly designer-appropriate, but `Unknown dimension 3` still reads like implementation leakage. |
| 3 | User control and freedom | 3 | Inline confirmation, Next, Previous, Rescan, Go to, and resizing are solid. Return-to-active is still missing. |
| 4 | Consistency and standards | 3 | Candidates, diagnostics, and details are more consistent, but warning chips dominate repeated rows. |
| 5 | Error prevention | 3 | One-at-a-time repair and two-step confirmation protect swaps, but the selected candidate can still scroll away from the active decision. |
| 6 | Recognition rather than recall | 2 | Repeated `Table cell` rows are more informative than before, but 329 near-identical rows remain difficult to navigate. |
| 7 | Flexibility and efficiency | 2 | Keyboard queue controls exist, but the UI still invites raw scrolling through hundreds of findings. |
| 8 | Aesthetic and minimalist design | 2 | The hierarchy is cleaner, but warning chips and empty right-pane space keep the interface visually heavy. |
| 9 | Error recovery | 2 | Inline swap confirmation is better, but there is no clear recovery when the user scrolls away from the active occurrence. |
| 10 | Help and documentation | 2 | Skipped and diagnostic explanations are compact, but large skipped counts still need stronger routing guidance. |
| **Total** |  | **25/40** | **Improved but still strained under long-list load.** |

## Anti-patterns verdict

This still does not look like generic AI-generated UI. It looks like a Figma-native utility that has been tightened substantially since the first critique.

The main anti-pattern is now not debug clutter. It is unstable workbench anchoring: the left pane can scroll through hundreds of findings while the right pane becomes blank or detached from the active repair decision. The interface is more compact, but not yet more operationally stable.

Deterministic scan:

- `npx impeccable detect --json ui.html` still reports three `overused-font` findings for Inter, Helvetica, and Arial.
- I still treat these as false positives. A Figma plugin should use native-feeling typography.
- `npx impeccable critique qa/ui-clutter-hierarchy-pass-2` returned `Warning: cannot access critique`, so this report follows the skill's manual critique workflow using the screenshots, video frames, detector output, and source inspection.

## Overall impression

The second pass fixed the most obvious hierarchy debt. The right pane is now more decision-shaped when it is near the active item, and diagnostics no longer steal the default workflow.

The single biggest remaining opportunity is to make the active work unit persistent. A cleanup plugin with 338 findings cannot let half the window go blank while the user scrolls through a 329-item group.

## What's working

The replacement table is a strong improvement. It lets users compare Type, State, and match score quickly without scanning repeated raw variant names.

The inline confirmation flow fits the plugin better than a browser-native confirmation dialog. It keeps the risky action inside the same visual system.

Collapsed diagnostics are now appropriately secondary. The footer gives maintainers access without making excluded cases feel like normal repair work.

## Priority issues

### [P1] The right pane still goes blank during long-list scrolling

Why it matters: In the video frames and screenshots, scrolling deep into `Table cell` leaves the right pane empty while hundreds of unresolved findings remain. That makes the plugin feel broken and breaks the two-pane workbench promise.

Fix: Make the right pane structurally sticky to the active item. Keep an active-item header and primary action footer fixed inside the details pane, and let only the middle detail content scroll. If the selected row is offscreen, show `Return to active` in the results pane.

Suggested command: `$impeccable layout qa/ui-clutter-hierarchy-pass-2`

### [P1] The 329-item `Table cell` group still needs chunking

Why it matters: The row chips help, but the main interaction remains raw vertical repetition. Users still have to scroll through dozens or hundreds of visually similar rows to understand progress or difference.

Fix: Add one level of subgrouping inside large groups. Use missing signature first, then parent context if signatures are identical. Example chunks: `Type=Text, State=md, Extra value=Default`, `Type=Action icons, State=md, Extra value=Default`. Each chunk should show count and done progress.

Suggested command: `$impeccable distill qa/ui-clutter-hierarchy-pass-2`

### [P1] Warning chips dominate the row surface

Why it matters: Rows now expose useful distinguishing data, but every repeated `Table cell` row becomes a line of yellow and red pills. In light mode, the red chip text has especially poor contrast, and visually the exception state overwhelms the row identity.

Fix: Use quieter chips in rows. Keep full warning/error treatment in the detail pane only. In the list, use neutral chips with a small warning icon or toned status dot, and reserve red for the selected row's detail state.

Suggested command: `$impeccable polish qa/ui-clutter-hierarchy-pass-2`

### [P2] Light mode needs a targeted readability pass

Why it matters: The light-mode screenshot shows red chip text and yellow chip text losing contrast and visual authority. Figma plugins inherit theme variables, so both themes need to be first-class.

Fix: Audit row chips, warning rows, selected rows, and disabled primary buttons in light mode. Use Figma semantic variables where possible, but override chip foreground/background pairings where inherited values fail.

Suggested command: `$impeccable audit qa/ui-clutter-hierarchy-pass-2`

### [P2] `Unknown dimension 3` is still maintainer language

Why it matters: The phrase is accurate to the parser, but designers cleaning a file need a plain explanation. It reads like the plugin is exposing its internal reconstruction model.

Fix: In designer-facing surfaces, rename it to `Extra value from deleted variant`. Keep `Unknown dimension 3` inside raw details or maintainer diagnostics.

Suggested command: `$impeccable clarify qa/ui-clutter-hierarchy-pass-2`

## Cognitive load

Failure count: 4, critical.

- The largest decision area still has more than four repeated options visible.
- The active occurrence is not anchored during long scroll.
- Large warning/error chips make every repeated row feel equally urgent.
- Progressive disclosure improved for diagnostics and raw orphan names, but not for large result groups.

## Persona red flags

### Alex, power user

Alex benefits from the denser replacement table and keyboard queue flow, but will still reject a 329-row manual scroll. They need chunks, return-to-active, and a persistent active action bar.

### Jordan, first-timer

Jordan will understand the active detail pane better than before, but the blank right pane during scroll will look like a bug. `Unknown dimension 3` will also read as technical leakage rather than actionable design cleanup.

### Sam, accessibility-dependent user

Sam gets real buttons and less debug clutter, but selected state is still mostly spatial and visual. The source still does not expose `aria-live` on the status region, and row warning state is heavily color-coded.

## Minor observations

- The launch screen is clean and clear, though the dark chrome makes it feel more like a standalone web app than a Figma utility.
- The top status now avoids `Selected Select`, which is an improvement.
- The bottom skipped-count footer is easier to parse with the icon, but high counts like `1015` still need a next step.
- The replacement table should stay, but it needs a sticky confirmation area so candidate choice and action remain connected.
- The `Confirm swap` disabled state is much better than before.

## Recommended next pass

Make this a focused long-list anchoring pass:

1. Add a persistent active-item header/actions area.
2. Add `Return to active` when the selected row is offscreen.
3. Chunk large groups by missing signature.
4. Quiet row warning chips, especially in light mode.
5. Rename `Unknown dimension` in designer-facing UI.

Trend for `qa-ui-clutter-hierarchy-pass-2`: first run, no trend yet.
