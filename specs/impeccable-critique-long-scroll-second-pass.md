# Impeccable critique: long-scroll second pass

Target: `qa/long-scroll` screenshots and `CleanShot 2026-05-15 at 00.30.48.mp4`  
Primary source: screenshot and video review, plus `ui.html` source check  
Constraint: this is a Figma plugin, not a web project. I did not load the plugin live inside Figma.

## What changed since the first pass

The new screenshots show the plugin under a much more realistic load:

- `338 missing variants`
- A `Table cell` group with `0/329 done`
- `1015` skipped nested component instance nodes in the video end state
- Window-size controls in the top bar plus a drag resize grip
- Multiple missing-property states for one item: two missing values and one missing property

The video is the most important evidence. It shows that the user can scroll far into the results list while the right details pane becomes empty or unrelated. That means the two-pane layout is not currently functioning as a persistent queue-and-decision workbench.

## Design health score

| # | Heuristic | Score | Key issue |
|---|---:|---:|---|
| 1 | Visibility of system status | 3 | Total findings and group progress are visible, but the user loses active-item context during long scrolling. |
| 2 | Match system / real world | 3 | Domain terms are accurate, but the UI still exposes raw classifier and diagnostic language during the main repair workflow. |
| 3 | User control and freedom | 3 | Resize controls, Next, Previous, Rescan, Go to, Mark done, and native undo guidance exist. Scrolling, however, lets the workspace drift into an unproductive state. |
| 4 | Consistency and standards | 2 | The new resize controls are useful but visually compete with workflow actions. The details pane and results pane use independent scroll behavior without a clear contract. |
| 5 | Error prevention | 3 | Disabled confirm and one-at-a-time repair still protect risky edits. The selected replacement can be lost offscreen before confirmation. |
| 6 | Recognition rather than recall | 2 | With 329 repeated `Table cell` rows, the user cannot tell where they are, what changed, or which row owns the details without reselecting. |
| 7 | Flexibility and efficiency | 2 | Large scans are technically possible, but the UI does not scale to hundreds of repeated findings. The user is forced into long manual scroll instead of chunking, filtering, or jumping. |
| 8 | Aesthetic and minimalist design | 1 | The first-pass hierarchy problem is stronger under load: repeated rows, repeated diagnostic cards, and blank detail space all make the interface feel heavier than the task. |
| 9 | Error recovery | 2 | Repair messages exist, but scrolling away from the active decision creates a recoverability problem: there is no obvious return-to-active control. |
| 10 | Help and documentation | 2 | The skipped-count explanation exists as a tooltip, but large counts need clearer inline interpretation and routing guidance. |
| **Total** |  | **23/40** | **Acceptable but strained: the interaction model is sound at small counts, but breaks down under realistic long lists.** |

## Anti-patterns verdict

This still does not look like generic AI-generated UI. It looks like a Figma-native utility that has reached the point where the data volume is exposing structural design debt.

The main anti-pattern is not visual decoration. It is unbounded disclosure: every row, every candidate, every diagnostic, and every skipped count is allowed to occupy primary workflow space. At 11 findings that was clutter. At 338 findings it becomes an operating problem.

Deterministic scan:

- `npx impeccable detect --json ui.html` still reports three `overused-font` findings for Inter, Helvetica, and Arial.
- I still treat these as false positives. This product should feel native to Figma; the font stack is not the problem.
- The detector does not catch the long-scroll failure because the issue is state persistence and information architecture, not a static markup smell.

## Overall impression

The plugin has the right primitives: grouping, counts, navigation, details, repair, diagnostics, resize. The current screen tries to make those primitives coexist in two always-scrollable columns. That works while everything is near the top. It fails as soon as the user scrolls into the 329-item group.

The single biggest opportunity is to separate "browse the queue" from "work the active item." The active item and its primary action should not disappear, go blank, or become mentally detached just because the user scrolls through a long group.

## What's working

The total count is now clear: `338 missing variants` gives the user a realistic sense of scale.

The window-size controls are directionally useful. A Figma plugin handling hundreds of findings needs both quick-size presets and manual resizing.

The missing-property rows communicate a more complex case than the first screenshots: `Type` missing value, `State` missing value, and `Unknown dimension 3` missing property. That is useful data, and it proves the detail model can represent nuanced classifier output.

## Priority issues

### [P1] The right pane becomes empty during long-list scrolling

Why it matters: The video shows the user scrolling through repeated `Table cell` rows while the right pane is largely blank. The active repair context is no longer visible, so the workspace stops being a two-pane workflow and becomes a long list with wasted space. This is the highest-signal long-scroll failure.

Fix: Make the right pane sticky to the active item, not scroll-coupled to diagnostics. The details pane should show one of three stable states at all times:

1. Active item summary and repair controls.
2. A compact "No item selected" state with a clear instruction.
3. A collapsed diagnostics summary, never a blank column.

If the details content itself needs to scroll, keep a sticky active-item header and sticky action footer inside that pane.

Suggested command: `$impeccable layout qa/long-scroll`

### [P1] Hundreds of repeated rows need chunking, not raw vertical repetition

Why it matters: `Table cell 0/329 done` is too large for a simple expanded group. The user cannot build a sense of progress, position, or difference when every visible row says `Table cell / Table / Column (FRAME)`.

Fix: Add one level of chunking inside large groups. Good options:

- Group by parent context, for example `Table / Column`, `Table / Header`, `Table / Footer`.
- Group by missing signature, for example `Type=Text, State=md, Unknown dimension 3`.
- Collapse large groups by default and show a "Start queue" action that jumps to the first unchecked item.

Do not make users scroll 329 near-identical rows as the main interaction.

Suggested command: `$impeccable distill qa/long-scroll`

### [P1] The active item is not protected as the user browses

Why it matters: In a cleanup queue, the active item is the work unit. The screenshots show selected state at the top of the `Table cell` group, but the video shows browsing far away from that selection. Once the selected row is offscreen, the user loses the relationship between the row, the details, and the next action.

Fix: Add an active-item rail or mini header above the results list:

`Active: Table cell / Table / Column`  
`Missing: Type=Text, State=md, Unknown property`  
Actions: `Go to`, `Done`, `Next`

This header should stay visible while the user scrolls the results list. Add a `Return to active` control when the selected row is offscreen.

Suggested command: `$impeccable clarify qa/long-scroll`

### [P2] Diagnostics still occupy the normal repair path

Why it matters: The screenshots show `64 excluded or unknown instances` followed by repeated diagnostic cards. In a long-scroll context, diagnostics are worse than clutter because they create a second long list inside the same pane. The user is now dealing with two scroll problems.

Fix: Collapse diagnostics into a single disclosure with grouped counts by reason. Example:

`Diagnostics: 64 excluded`  
`58 healthy or nonvariant, 6 unknown`

The expanded view can live below the main workflow or behind a "Maintainer details" disclosure. Individual diagnostic rows should not render as large cards by default.

Suggested command: `$impeccable distill qa/long-scroll`

### [P2] Resize controls are useful but visually ambiguous

Why it matters: The top-right `↙` and `↗` controls are discoverable enough visually, but they sit next to the status text and look like workflow actions rather than window actions. They also do not say what sizes they will produce.

Fix: Treat window sizing as chrome:

- Keep icons, but reduce visual weight compared with `Rescan`, `Previous`, and `Next`.
- Use tooltips like `Compact window` and `Large window`, already present in source.
- Consider a single resize menu if more presets are likely.
- Keep the bottom-right resize grip, but ensure it does not overlap scrollbars or primary actions.

Suggested command: `$impeccable polish qa/long-scroll`

## Cognitive load

Failure count: 5, critical.

- More than four decision areas are visible: scan actions, window sizing, group browsing, item checkboxing, detail comparison, candidate selection, diagnostics, skipped-count interpretation.
- The largest group has 329 items, which makes visual scanning ineffective.
- Progressive disclosure is insufficient for diagnostics and candidates.
- The active item does not remain spatially anchored during long scroll.
- The skipped count is useful but becomes another large-number warning with no next step.

## Long-scroll behavior notes

The video runs about 20.45 seconds at 1458 by 1392. Representative frames show:

- At the start, the right pane contains useful detail and repair content.
- Around five seconds, the user is deep in repeated `Table cell` rows and the right pane is empty.
- Around ten seconds, diagnostics reappear in the right pane while the left list is still in repeated rows.
- Around fifteen seconds, the right pane is empty again.
- Near the end, the skipped footer appears: `Skipped nested contents of 1015 component instance nodes`.

This tells me the scroll containers are not giving the user a stable mental model. The details pane is sometimes the active item, sometimes diagnostics, sometimes blank. A repair tool should never spend that much screen area on "nothing" while hundreds of unresolved items remain.

## Persona red flags

### Alex, power user

Alex will not accept a 329-row manual scroll as the main operating path. They need chunking, keyboard queue flow, jump to active, and a compact replacement selector. The existing Next/Previous controls are valuable, but the UI visually invites browsing instead of queue processing.

### Jordan, first-timer

Jordan will interpret the blank right pane as broken or incomplete. The `338 missing variants` number is clear, but the repeated `Table cell` rows do not explain what makes each one different or what to do first.

### Sam, accessibility-dependent user

Sam faces three risks: repeated indistinguishable row labels, focus/selection state that may be hard to track when the selected row scrolls offscreen, and status updates that are visual text changes rather than explicit live-region announcements in the source.

## Minor observations

- `Confirm swap` still appears as a large disabled primary button. Disabled primary actions should look less like the next step until a replacement is selected.
- `Unknown dimension 3` is useful for maintainers but rough for designers. Default copy could be `Extra value from deleted variant` with raw naming available in details.
- The `338 missing variants` status is good, but pair it with completed progress, for example `0/338 done`.
- Group headers should become navigation landmarks. With hundreds of rows, sticky group headers alone are not enough.
- The bottom skipped-count footer is easy to miss after a long scroll. Consider showing skipped count in the scan summary/status area with a details disclosure.

## Recommended next pass

Make this a long-list workflow pass:

1. Keep active item summary/actions sticky and visible.
2. Collapse diagnostics by default.
3. Add chunking inside large groups.
4. Add `Return to active` when the selected row is offscreen.
5. Convert replacement candidates into a compact comparison control.
6. Turn skipped-count into a scan-summary disclosure with a clear explanation.

Trend for `qa-long-scroll`: first run, no trend yet.
