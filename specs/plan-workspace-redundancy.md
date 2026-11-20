# Plan — Workspace redundancy

Revised on 2026-11-15. This replaces the first version of the plan, which came out of an interface critique and a grilling session in Antigravity and was never in the repo. It carries over every decision from that version that still stands, then applies Jason's answers from a review of it the same day.

The goal: every fact in the workspace has one owner. The left pane says how much work is left, how it is grouped, and which occurrence you are on. The right pane says what broke, what replaces it, and whether to swap one or all.

## Status

- **Built on 2026-11-15** on `feat/workspace-redundancy`, rebased on `main` after PRs 66, 67 and 69 merged. The automated checks pass. It has not been run in Figma Desktop: see [Verification](#verification) and `specs/verification.md`.
- **The wording marked "proposed" below is what was built.** Each item is still marked, so it can be changed in one place.
- **Reviewed by Jason on 2026-11-19.** He approved three strings: the top bar's skip count, the skips-only header (`1 skipped`) and the `Property=value` subgroup labels. They are marked approved below. He asked for new wording for three more: the empty details pane with skips, the skip notice, and the `Fixed on canvas` row badge. Those are marked "rework requested" and stay as built until he picks from the options put to him. The other proposed items were not part of that review and are still open.
- **Where the build differs from this plan:**
  - Rows carry no property chips anywhere. Every component set with more than one bulk swap set is now sub-grouped, so the chips had nothing left to say and their code was removed.
  - Every row shows its layer name. Jason reversed the "number alone" rule after seeing it: see [Left pane](#left-pane).
  - The skip notice carries no check icon. A check says something was done, and a skip did nothing to the file.
  - The repaired panel's own "Repaired" heading is gone: the toolbar's tag already says it.
  - Skipping the last remaining occurrence closes the details pane to the "Nothing else to repair" message, with the Undo notice in it.
  - The memory of "Mark not done" (`keepNotDoneById`) is removed. With no way to un-mark a fixed occurrence, nothing set it.
- **An earlier draft by another agent** was built on the old `main` against the first version of the plan, and failed 31 of its own tests. It was not used. It is kept, uncommitted work and all, on the local branch `draft/workspace-redundancy-first-plan`.
- **The first version and its wireframe** are in `~/.gemini/antigravity/brain/00dbd77a-bec7-472c-a32b-fbaf1d7ad692/` (`workspace-redesign-plan.md`, `wireframe.png`, `interface-craft-critique.md`). The wireframe predates the review. Where it disagrees with this file, this file wins.

## Why

The redesigned workspace states most facts two to nine times. With seven occurrences of `Text blocks` on one frame:

- `Text blocks` appears nine times: the group header, every row, and the details header.
- The total appears three times in three formats: `7 missing variants`, `0/7 done`, `1 of 7`.
- The page and frame appear in both panes, with different separators.
- The missing value is stated three times in the right pane: the `Missing value` tag, the yellow note, and the footer summary.
- The swap scope is stated twice in the footer: once in a sentence and once on the buttons.

Meanwhile the one thing the list should show is hidden. The seven rows are two bulk swap sets, three `sm` and four `md`, but they are interleaved and told apart only by grey suffixes. `Swap all 3` does not say which three.

## Non-goals

- **No change to scanning, classification or repair** in `code.js`, apart from what PRs 66 and 69 already bring.
- **No change to the comparison table, candidate tiers or the folded list.** They work. This plan only removes the note above them in the routine case.
- **No change to the variant preview** from PR 67, other than where it sits once the raw-name disclosure is gone.
- **No custom undo system.** Figma's undo stays the way back from a swap.
- **No change to which occurrences form a bulk swap set.**

## Layout

Same seven-occurrence scenario, before anything is handled:

```
Top bar      7 missing variants                         Scan options · Rescan

Left pane                           Right pane
Text blocks                         [1]                            Skip  ‹ ›
↳ Advisor Central / Body            Missing variant
⌄ sm                          3       ⚠ Brand Heading [Missing value] · sm · Desktop
    1   (selected, target cue)      Replace with
    2                                 ○ Heading · sm · Desktop   [Suggested]
    3                                 ○ Paragraph · sm · Desktop
⌄ md                          4       › 35 more that change Size or Breakpoint
    4                               Preview of the chosen variant
    5
    6                               Footer
    7                               Choose a replacement    Swap this one · Swap all 3
567 nested instances not scanned
```

## Decisions carried over

These come from the first version and were not changed by the review.

### Top bar

- Keep the full-width 40px top bar for scan-wide progress, `Scan options` and `Rescan`.
- One counting model that counts down. See [D3](#d3-skips-are-counted-apart-from-repairs) for the wording.
- Remove the separate `N marked done` count (`#done-count`).

### Left pane

- **One component set:** its name is a static header, with no caret and no count. The top bar already owns the count.
- **Two or more component sets:** keep collapsible headers and `Collapse all`.
- **One path separator, ` / `, everywhere.** `rowMeta` changes from ` · ` to ` / `.
- **Subgroup by bulk swap set** whenever a component set holds two or more distinct bulk swap signatures, not only above 40 rows. A set with one signature and more than 40 rows keeps splitting by frame, labelled by frame name.
- **Default open state:** subgroups are expanded when the component set has 40 rows or fewer. Above 40 they start collapsed, except the one holding the current occurrence.
- **No per-row property chips inside a bulk-set subgroup.** The subgroup header says what the rows share.
- **Every row shows its number and its layer name.** It also shows its place, when that is not already written once above the rows (see [Cases spelled out](#cases-spelled-out) for where a shared place goes).
  - Reversed by Jason on 2026-11-15, after seeing the first build. The plan was to never print a layer name that equals the component set's name, which left most rows as a bare number. That read as if something were missing. The name is back on every row, so an unrenamed layer repeats the header's name again.
- **Target cue on rows.** A quiet 16px target icon shows on the hovered row and the selected row. It is decoration (`aria-hidden`): clicking anywhere on a row, including the selected row again, goes to the layer and re-checks it.
- **Remove the scan note** under the list. Keep the excluded-instances footer, shown only when its counts are not zero.

### Right pane

- **Replace the two-row details header with one toolbar line, about 36px.** It no longer repeats the set name, `1 of 7`, or the page and frame.
- **Toolbar, right side:** `Skip`, then Previous and Next. `Skip` is a quiet button with no check icon. It reads `Unskip` on a skipped occurrence and is hidden on one that is repaired or fixed on canvas.
- **Skip advances.** Pressing `Skip`, or `Space` on the current occurrence, marks it skipped and moves to the next remaining occurrence. Clicking a skipped row opens it in place, to inspect it or press `Unskip`.
- **No yellow note in the routine case.** Suppress the suggestion note when the only values that are not `ok` are plain missing values, none is a best guess, and a `Suggested` candidate exists. Keep the note for ambiguous values, best-guess pairings, values no longer in the set, and occurrences with nothing to suggest.
- **One-row footer.** Delete the swap summary (`Brand Heading → Heading`) and the sentence that paraphrases the buttons. The left side is a slot, the right side holds the swap buttons.

### Row status

- Repaired by a swap: check icon and `Repaired`.
- Skipped: dimmed row and `Skipped`. It stays skipped across Rescan and never shows `Still detected`. That badge is removed.

## Decisions from the review

### D1. Sequencing — **After PRs 66 and 69**

Build on what those PRs ship:

- **Single swaps take one click.** `Swap instance` and `Swap this one` apply at once, with no confirm step. Only `Swap all N` arms, to `Cancel` and `Confirm swap of N`. The first version's `Cancel` + `Confirm swap` for a single swap is dropped.
- **The variant preview** sits under `Replace with` in the details body. With the raw-name disclosure gone, it is the last thing in the body.
- **The workspace opens at 800 by 960.** Scan options stay at 800 by 480.
- **Carry PR 69's multi-click guards over.** Its guard on `Mark done` in the footer goes away with that button. Check whether `Skip` in the toolbar needs one; it no longer sits under the swap buttons.

### D2. Queue order — **Displayed order**

Row numbers, Next and Previous, and the advance after a swap or a skip all follow the order the list is drawn in: component set, then subgroup, then document order. In the example the `sm` rows are 1 to 3 and the `md` rows are 4 to 7.

- A row keeps its number and its subgroup after it is repaired, fixed or skipped.
- Subgroups are ordered by where their first row sits in the document.
- Going to an occurrence in a collapsed group or subgroup expands it.

### D3. Skips are counted apart from repairs

A skipped occurrence is still broken. It must not make the queue look finished.

"Remaining" means not repaired, not fixed on canvas, and not skipped.

**Top bar.** The skip wording was approved by Jason on 2026-11-19.

| State | Top bar | Rescan |
| --- | --- | --- |
| Nothing handled | `7 missing variants` | Secondary |
| Some repaired or fixed | `4 of 7 remaining` | Secondary |
| Some skipped as well | `3 of 7 remaining, 1 skipped` (approved 2026-11-19) | Secondary |
| None remaining, none skipped | `0 of 7 remaining` | Primary |
| None remaining, some skipped | `0 of 7 remaining, 3 skipped` (approved 2026-11-19) | Secondary |

Rescan becomes the primary button only when nothing remains and nothing is skipped.

**Group and subgroup headers.** A group header shows a count only when there are two or more component sets.

| State | Count shown | Read aloud as |
| --- | --- | --- |
| Something remains | The bare number remaining: `3`, then `2` | `2 remaining` |
| None remaining, all repaired or fixed on canvas | Check icon | `None remaining` (proposed wording, confirm with Jason) |
| None remaining, at least one skipped | `1 skipped` (approved 2026-11-19) | Same |

- Never `2/3`. The same spot says `0/7 done` today, so a fraction reads as "2 of 3 done".
- While something remains, the header shows only the number remaining, even if some rows are skipped. The skipped rows carry their own badge. (Proposed rule, confirm with Jason.)
- A subgroup's number always equals the N in `Swap all N` for that bulk swap set.

**Empty details pane.** When nothing remains but some occurrences are skipped, the details pane must not say everything is done. Built wording; rework requested by Jason on 2026-11-19, and unchanged until he picks new wording:

> **Nothing else to repair**
> 3 occurrences are skipped and still broken. Open one to repair it, or Rescan to check the file again.

### D4. Suggestions that are only a hint — **Stay unselected, with a prompt**

The rule in `specs/requirements.md` stands: a suggestion is chosen for the user only when every value of the deleted variant still exists under its property. Otherwise the closest variant carries `Suggested` and nothing is selected.

With the yellow note gone in the routine case, the footer's left slot says `Choose a replacement` while nothing is chosen, so the disabled swap buttons have a reason. It keeps today's `No replacement available` when the set has no variants.

### D5. Raw orphan name — **Tooltip, plus a fallback**

Remove the `Raw orphan component name` disclosure, its styles, `state.rawOrphanOpen` and its focus-restore selector.

- The raw name is the tooltip on the Missing variant row.
- When the deleted variant's values cannot be parsed from its name, the Missing variant row shows the raw name as text.
- A subgroup whose values cannot be parsed is labelled with the raw name.

### D6. Go to layer — **Button removed, `G` added**

Remove the `Go to layer` button. Clicking a row, including the selected one, already goes to the layer.

- `G` re-centers the canvas on the current occurrence and re-checks it. It follows the other shortcuts' rules: off inside form controls, off with Cmd, Ctrl or Alt held, off during a bulk swap run.
- The selected row's tooltip names the shortcut: `Go to layer (G)` (proposed wording, confirm with Jason).
- The repaired panel's undo line no longer mentions the button. Proposed wording, confirm with Jason: `Undo it on the canvas with Cmd+Z, like any other change. Then click this row again, or press G, and it reopens.`

### D7. Overrides note — **Removed**

`Overrides kept where Figma can.` is deleted from the footer. Jason chose this over the reviewer's recommendation to keep it. The requirement for an overrides note before a swap is removed to match.

### D8. Scan note — **Tooltip on Rescan**

The three-line note under the list is deleted. Rescan gets the tooltip `Re-check scanned scope for canvas changes`.

### D9. Words — **`Fixed on canvas`**

- An occurrence a re-check finds healthy, without a plugin swap, gets a check icon and the badge `Fixed on canvas`. Not `Resolved`. (Jason asked on 2026-11-19 for different wording for the row badge, which may be too long for the list; unchanged until he picks.)
- `Resolved occurrence` keeps its meaning in `CONTEXT.md`. A repaired occurrence and one fixed on canvas are both resolved.
- `CONTEXT.md` gains Skipped and Remaining. See [Documentation updates](#documentation-updates).

### D10. Four smaller changes — **All in**

**Subgroup headers show only what differs.**

1. Compare the bulk swap sets inside one component set. Show the values of the properties that differ between them, in the set's property order, joined with ` · `. In the example that is `sm` and `md`, not `Brand Heading · sm · Desktop`.
2. Write `Property=value` when the bare value would be ambiguous: the value also exists under another property of that set, or it reads as a boolean (`true`, `false`, `on`, `off`, `yes`, `no`). (Approved by Jason on 2026-11-19.)
3. If two sets still read the same, label each with its raw orphan name.
4. The header's tooltip is the full signature, with property names.

**Counts are the bare number remaining.** See D3.

**The armed `Swap all` state names its target.** While `Cancel` and `Confirm swap of N` show, the footer's left slot reads `Swap 3 to Heading · sm · Desktop?`. The target is the chosen variant's values in property order. The chosen radio can be scrolled out of view, so this is the only place that is sure to say what the swap does.

**The toolbar keeps one reveal button.** The current occurrence's row number sits at the left of the toolbar as a small quiet button. It expands the row's group and subgroup if they are collapsed and scrolls the list to the row. Tooltip `Show in the list`; accessible name `Occurrence 3, show in the list` (proposed wording, confirm with Jason).

## Technical corrections

These came out of the review and needed no decision.

- **The toolbar's sub-path is the frames between the page and the nearest frame.** The left pane already shows the page and the nearest frame, so nothing in the breadcrumb is deeper than that. The toolbar shows the ancestors in between, and only when there are any. Trim the document, the page, the nearest frame and the layer itself from `item.breadcrumb`. The full trail is the tooltip. The sub-path is plain text: the reveal button owns "show in the list".
- **Toolbar, left side, in order:** reveal button, sub-path if any, then the status tag (`Repaired`, `Fixed on canvas` or `Skipped`) if any.
- **Number-only rows need a spoken name.** The row number is hidden from assistive tech today. Give every row an accessible name that starts with its number, then its visible label if it has one, then its status: `Occurrence 3`, `Occurrence 3, Hero Subhead`, `Occurrence 2, Skipped` (proposed wording, confirm with Jason).
- **Keep focus on a clicked radio; hide only the ring.** The first version stopped focusing the radio after a mouse click. That drops focus to the document, so the next Tab starts from the top of the panel. Keep `chosen.focus()` in `selectVariant()` and suppress the focus ring when the selection came from a pointer. Bring the ring back on the next Tab or arrow key.
- **Footer left slot, in priority order:**
  1. A notice: the result of a swap, a refusal, or an error.
  2. The armed target: `Swap 3 to Heading · sm · Desktop?`.
  3. `Choose a replacement`, or `No replacement available`.
  4. Empty.

  Arming `Swap all N` clears an earlier notice, so the target shows while the swap is armed. A notice that arrives while armed still wins. (Proposed rule, confirm with Jason.)

## Cases spelled out

The first version left these open. Each answer is a proposal: confirm with Jason.

- **Canceled scan, once work starts.** Before anything is handled: `Scan canceled. 7 missing variants found so far.` After: `Scan canceled. 7 missing variants found so far, 4 remaining.` With skips: `Scan canceled. 7 missing variants found so far, 3 remaining, 1 skipped.` The line keeps saying the scan was canceled.
- **A bulk set with more than 40 rows inside a multi-set group.** No third level. A bulk-set subgroup is never split again. Its rows show their frame as the label when the frames differ.
- **Where a shared place is written.** At the highest level every row shares. If every row in the component set is in one place, write it once under the set header. Otherwise, if every row in a subgroup is in one place, write it under that subgroup's header. Otherwise each row shows its own place.
- **Undoing an accidental Skip.** Skip moves on, so the skipped row is no longer selected. After a skip, the footer's left slot shows the notice `Skipped occurrence 2.` with an `Undo` text button that unskips it and returns to it. (Rework of the notice's wording requested by Jason on 2026-11-19; unchanged until he picks.) Clicking the skipped row and pressing `Unskip` also works.
- **Held Space.** Ignore key repeat for `Space`, so holding it skips one occurrence, not the queue.
- **Space on a row reached by keyboard.** It skips or unskips that row and leaves the current occurrence where it is. That holds when the row is the current occurrence's own: Space there skips it in place, so a second press takes it back. Only the toolbar's `Skip`, and Space with no row focused, move on.
- **Space or `Skip` on a skipped occurrence.** It unskips and stays put.
- **A skipped occurrence that a re-check finds healthy.** It becomes `Fixed on canvas`. The skip was a note about a broken layer, and the layer is no longer broken.
- **A layer that was deleted.** A re-check counts it as no longer missing. It gets `Fixed on canvas` too, unless Jason wants a separate word.
- **Skipped rows keep their number.** Only repaired and fixed rows swap the number for a check icon.
- **Long notices in the one-row footer.** Notice text wraps and is never cut off; the footer grows taller and the buttons stay at the right. Below the existing 540px breakpoint the slot moves above the buttons as its own row. Check this at the 520px minimum width.

## Implementation outline

Approximate change shape. Implementation may diverge if the code suggests a simpler route.

### `PanelLogic` in `ui.html`

1. Add one function that returns the findings in displayed order. Row numbers, `stepToUnresolved`, `nextUnresolvedAfter`, `chooseActiveAfterScan` and the announcer all read from it.
2. Tell the three handled states apart: repaired, fixed on canvas (set by a re-check), and skipped (set by the user). Remove `stillDetected`.
3. Change `queueStatus` to take the remaining and skipped counts and return the wording in D3.
4. Add a helper for the group and subgroup count: number remaining, check, or `N skipped`.
5. Build subgroups from `bulkSwapSignature` whenever a set holds two or more signatures. Keep the split by frame for one-signature sets above 40 rows.
6. Add the subgroup label helper from D10 and the row label helper from the carried-over rules, each returning the visible label and the accessible name.
7. Add the sub-path helper from the technical corrections.

### Workspace in `ui.html`

1. Top bar: new status wording, no `#done-count`, Rescan tooltip, Rescan primary only when nothing remains and nothing is skipped.
2. Left pane: static header for a single set, new counts, subgroup labels, row labels, target cue, ` / ` separator, no scan note.
3. Right pane: replace `renderDetailsHeader()` with the one-line toolbar. Remove `Go to layer` and the raw-name disclosure. Add the raw name tooltip and fallback.
4. Comparison: narrow `renderSuggestionNote()` to the cases in the carried-over rule. Keep focus on a clicked radio and hide the ring.
5. Footer: one row, the left slot in priority order, swap buttons on the right. Remove `renderDecisionText()` and the overrides note.
6. Keyboard: `Space` skips and advances, ignores key repeat; add `G`.
7. Skip: advance to the next remaining occurrence; show the undo notice.

### Tests

End-to-end tests in `tests/e2e.test.js` carry most of this:

- The seven-occurrence scenario draws two subgroups, numbered 1 to 3 and 4 to 7, labelled `sm` and `md`.
- Next, Previous, and the advance after `Swap this one` and after `Skip` walk down the list.
- Counts: top bar and headers in each state in D3, including skipped-only and none remaining.
- Rescan is primary only when nothing remains and nothing is skipped.
- `Skip` advances; `Unskip` on a skipped row; a skipped row survives Rescan with no `Still detected`.
- An occurrence fixed by hand reads `Fixed on canvas` after it is visited.
- A hint-only suggestion: nothing selected, no yellow note, `Choose a replacement` in the footer, swap buttons disabled.
- The yellow note still shows for ambiguous, best-guess, not-in-set and nothing-to-suggest occurrences.
- Arming `Swap all N` shows the target in the footer; `Cancel` clears it.
- `G` re-centers the canvas; holding `Space` skips once.
- The reveal button expands a collapsed group and scrolls to the row.
- The Missing variant row carries the raw name as its tooltip, and shows it as text when values cannot be parsed.
- A clicked radio keeps focus and shows no ring; a radio reached by keyboard shows the ring.
- Every row has an accessible name that includes its number.

Unit tests in `tests/panel-logic.test.js`, written before the code they cover: displayed order, the count helper, the subgroup label rule (including the `Property=value` and raw-name fallbacks), the row label rule, and the sub-path helper. Update the source checks in `tests/core.test.js`.

## Verification

Run before committing:

- `npm test`
- `node --check code.js`
- `git diff --check`
- `SCREENSHOTS=qa/e2e node --test tests/e2e.test.js`, then look at the screenshots. `qa/` is ignored by git.

Provide before and after screenshots of the workspace for the pull request.

The headless run cannot cover these. Check them in Figma Desktop and record the result in `specs/verification.md`:

- **Dark theme:** the selected row tint, the `Missing value` tag, the `Fixed on canvas` and `Skipped` badges, and the yellow note.
- **520px minimum width:** the one-line toolbar and the one-row footer, including a long notice and the stacked layout under 540px.
- **Multi-set scrolling:** two or more component sets with `Collapse all`, the reveal button with the row scrolled out of view, and a set above 40 rows.
- **Armed and running states:** `Cancel` + `Confirm swap of N` with the target line, and `Applying k of N…`.

## Documentation updates

Line numbers are for `specs/requirements.md` on this branch today. They will shift when PRs 66 and 69 merge.

### `specs/requirements.md`

| Line | Says today | Becomes |
| --- | --- | --- |
| 69 | Start on the first occurrence not marked done | The first remaining occurrence, in displayed order |
| 114 | Raw orphan name stays available in details | Tooltip on the Missing variant row, shown in place when values cannot be parsed |
| 121 | Each group and subgroup shows its count and done progress | The number remaining, a check, or `N skipped`; no count on a single set's header |
| 127 | Queue position, or a check mark when done or repaired | Numbers follow displayed order; a check for repaired or fixed on canvas; skipped rows keep their number |
| 129 | `Repaired` or `Still detected` badge | `Repaired`, `Fixed on canvas` or `Skipped`; `Still detected` is gone |
| 132 | Breadcrumb on the location tooltip, collapsible raw orphan name | Sub-path in the toolbar, full trail and raw name as tooltips |
| 150 | A scan-snapshot note under the list | Removed; Rescan carries a tooltip |
| 151 | Sticky details header with name, tag, `k of N`, Previous, Next, `Go to layer`; footer with `Mark done` | One toolbar line with the reveal button, sub-path, status tag, `Skip`, Previous, Next; one-row footer |
| 155 | An explicit `Go to layer` control | Row click, plus the `G` shortcut |
| 159 | One done state, set by `Mark done` or `Space` | Three states: repaired, fixed on canvas, skipped. `Skip` or `Space` sets skipped |
| 167, 171, 196 | Next and Previous move between items that are not done | Between remaining occurrences, in displayed order |
| 177 | A repaired row counts toward its group's done progress | It lowers the number remaining |
| 181 | `2 of 6 missing variants repaired` | `4 of 6 remaining` |
| 187 | A line under the list says the list is a snapshot | The Rescan tooltip says so |
| 189 | One fixed by hand is marked done | It is marked `Fixed on canvas` |
| 206 | A done node still broken after Rescan shows as still detected | A skipped node stays `Skipped`, with no extra badge |
| 223 | For a hint-only suggestion, a note explains why | The note shows only for ambiguous, best-guess, not-in-set and nothing-to-suggest cases |
| 249 | A short note that overrides are preserved | Removed |
| 257 to 259 | `N`, `P`, `Space` in terms of done | In terms of remaining and skipped; add `G` |

Also add an entry under "Decisions since the first version" for this redesign.

### `CONTEXT.md`

Proposed wording, confirm with Jason:

- **Skipped occurrence** (new): a missing variant occurrence the user set aside without repairing. It is still broken. Bulk swap, Next and Previous pass over it. _Avoid_: Done, marked done.
- **Fixed on canvas** (new): a missing variant occurrence that a re-check finds healthy without a plugin swap. It is a resolved occurrence.
- **Unresolved occurrence** (reworded): a missing variant occurrence that has not been repaired, fixed on canvas, or skipped in the current plugin session. Today's definition says "not marked done".
- **Remaining** (new): the panel's count word for unresolved occurrences. It is a label, not a second concept.
- **Resolved occurrence** (unchanged in meaning): drop "and is marked done" from the definition, since there is no done mark any more.

### `specs/verification.md`

Add the automated results and the Figma Desktop checks listed under Verification.

## Open follow-ups

- Jason to pick new wording for the three strings marked "rework requested": the empty pane with skips (D3), the skip notice ([Cases spelled out](#cases-spelled-out)) and the `Fixed on canvas` row badge (D9).
- Confirm the items still marked "proposed". They are collected in D3, D6, D10, the technical corrections, [Cases spelled out](#cases-spelled-out) and the `CONTEXT.md` wording.
- Component sets that share a name are drawn as one group today, because grouping is by name. Subgroups are keyed by bulk swap signature, so their rows never merge, but two such sets can still produce the same label. Out of scope here.
- `Fixed on canvas` is long for a row badge in a narrow list. At the default 800px width it only just fits the 240px list, and on the selected row it pushes the target cue out of view. Rework requested; see D9.
