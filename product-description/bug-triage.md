# Bug triage

A consolidated list of the defects and inconsistencies that the feature documents raised in their "Open questions and verification" sections and in their bodies. Each entry is read from the plugin's code and tests at commit `96a9abc`. The 4 entries that were confirmed, wholly or in part, against the duplicated reference file, by running the plugin's own logic through the Figma Console bridge, carry a **Status** line. None has been confirmed in the plugin's panel yet. Every entry was filed as an issue on the plugin repo on 2026-11-04 (#23–#49); the Issue lines link them. The list exists so the product team can decide, item by item, whether to fix, to document as intended, or to leave.

## Summary

The 16 documents raised about 90 open questions. After setting aside the ones that are only unconfirmed (they stay in their documents) and merging by root cause, 27 entries remain: 7 high, 11 medium, and 9 low. Three clusters account for most of them. The first is **messages and controls that exist but cannot be seen**: the scan's Cancel button and the status line both live in the top bar, which is hidden during scans and on scan options (B-01, B-02). The second is **the panel redrawing everything after every action** and losing the user's place: scroll, focus, and open disclosures (B-07, B-10, B-11). The third is **how far the plugin trusts the shape of a deleted variant's name** (B-04, B-09), which on the reference file makes every Table cell suggestion a fallback with 0 of 3 matches. Two high entries need a hand check before a fix: whether swaps undo one at a time (B-05) and the "Selection" rescan (B-03).

| ID | Title | Severity | Area | Decision needed | Issue |
| --- | --- | --- | --- | --- | --- |
| B-01 | A scan cannot be canceled | high | scan | fix | [panoptican/missing-component-variants#23](https://github.com/panoptican/missing-component-variants/issues/23) |
| B-02 | Validation and failure messages are written to a hidden status line | high | scan | fix | [panoptican/missing-component-variants#24](https://github.com/panoptican/missing-component-variants/issues/24) |
| B-03 | "Rescan" with "Selection" scans only the last navigated instance | high | scan | fix | [panoptican/missing-component-variants#25](https://github.com/panoptican/missing-component-variants/issues/25) |
| B-04 | Deleted variants' values are paired with properties by position and land on the wrong ones | high | occurrences | product call | [panoptican/missing-component-variants#26](https://github.com/panoptican/missing-component-variants/issues/26) |
| B-05 | Swaps may not be separate undo steps | high | repair | fix | [panoptican/missing-component-variants#27](https://github.com/panoptican/missing-component-variants/issues/27) |
| B-06 | Selecting a text, rectangle, or vector layer makes a "Selection" scan fail | high | scan | fix | [panoptican/missing-component-variants#28](https://github.com/panoptican/missing-component-variants/issues/28) |
| B-07 | Shortcuts and late answers draw the workspace over the loading screen or scan options | high | workspace | fix | [panoptican/missing-component-variants#29](https://github.com/panoptican/missing-component-variants/issues/29) |
| B-08 | The excluded-instances headline counts healthy instances and adds layers to instances | medium | results | fix | [panoptican/missing-component-variants#30](https://github.com/panoptican/missing-component-variants/issues/30) |
| B-09 | Name-shape heuristics misread library components and slash-named component sets | medium | occurrences | fix | [panoptican/missing-component-variants#31](https://github.com/panoptican/missing-component-variants/issues/31) |
| B-10 | Almost every action scrolls the list to the top and never reveals the active row | medium | workspace | fix | [panoptican/missing-component-variants#32](https://github.com/panoptican/missing-component-variants/issues/32) |
| B-11 | A subgroup takes two clicks to open | medium | results | fix | [panoptican/missing-component-variants#33](https://github.com/panoptican/missing-component-variants/issues/33) |
| B-12 | "Applied. Use Cmd+Z to undo." is overwritten almost at once | medium | repair | fix | [panoptican/missing-component-variants#34](https://github.com/panoptican/missing-component-variants/issues/34) |
| B-13 | The background check marks done occurrences that are still broken, and overrides "Mark not done" | medium | workspace | fix | [panoptican/missing-component-variants#35](https://github.com/panoptican/missing-component-variants/issues/35) |
| B-14 | After a scan the active occurrence is the first one found, not the first in the list | medium | workspace | fix | [panoptican/missing-component-variants#36](https://github.com/panoptican/missing-component-variants/issues/36) |
| B-15 | Pressing "Start scan" twice runs two scans into one panel | medium | scan | fix | [panoptican/missing-component-variants#37](https://github.com/panoptican/missing-component-variants/issues/37) |
| B-16 | Keyboard and screen-reader gaps across the workspace | medium | cross-cutting | fix | [panoptican/missing-component-variants#38](https://github.com/panoptican/missing-component-variants/issues/38) |
| B-17 | Group progress ignores repaired occurrences, and the empty state misreads a finished queue | medium | results | product call | [panoptican/missing-component-variants#39](https://github.com/panoptican/missing-component-variants/issues/39) |
| B-18 | The panel falls out of step with the file after undo or a hand fix | medium | cross-cutting | product call | [panoptican/missing-component-variants#40](https://github.com/panoptican/missing-component-variants/issues/40) |
| B-19 | After a failed swap, retrying takes two presses | low | repair | fix | [panoptican/missing-component-variants#41](https://github.com/panoptican/missing-component-variants/issues/41) |
| B-20 | The page checklist's counts go stale | low | scan | fix | [panoptican/missing-component-variants#42](https://github.com/panoptican/missing-component-variants/issues/42) |
| B-21 | The "Selection" card's count and disabled state are never refreshed | low | scan | product call | [panoptican/missing-component-variants#43](https://github.com/panoptican/missing-component-variants/issues/43) |
| B-22 | Re-clicking the active row or "Go to" throws away the chosen replacement | low | workspace | product call | [panoptican/missing-component-variants#44](https://github.com/panoptican/missing-component-variants/issues/44) |
| B-23 | Overlapping selections produce duplicate rows | low | scan | fix | [panoptican/missing-component-variants#45](https://github.com/panoptican/missing-component-variants/issues/45) |
| B-24 | The plugin discards the user's panel size on every scan and scope change | low | window | product call | [panoptican/missing-component-variants#46](https://github.com/panoptican/missing-component-variants/issues/46) |
| B-25 | Tests cover unused copies of the queue logic, not what the panel runs | low | engineering | fix | [panoptican/missing-component-variants#47](https://github.com/panoptican/missing-component-variants/issues/47) |
| B-26 | Differences from the stated requirements | low | product | product call | [panoptican/missing-component-variants#48](https://github.com/panoptican/missing-component-variants/issues/48) |
| B-27 | Small copy and rendering slips | low | workspace | fix | [panoptican/missing-component-variants#49](https://github.com/panoptican/missing-component-variants/issues/49) |

## High

### B-01: A scan cannot be canceled

- **Where the user meets it:** a long scan, typically "Whole file" on a large file.
- **What happens / what was expected:** the loading screen has no buttons. The only way to stop is to close the plugin, which loses everything in the plugin session. The requirements ask for a cancelable scan, and the plugin has a Cancel button and a canceled path for it.
- **Reproduce:** run "Whole file" on the reference file; look for a Cancel control while "Loading instances" is shown.
- **Why (from the code):** the Cancel button is drawn in the top bar only while scanning (`ui.html:1158`), and the top bar is hidden in loading mode (`ui.html:72`). The canceled path, if it were reached, would also show results unsorted and would cancel only the most recent scan (`code.js:98`).
- **Severity:** `high`. The user cannot get out of a long operation without losing their session.
- **Decision needed:** `fix`. Put Cancel on the loading screen; sort canceled results.
- **Raised by:** [running a scan](scan/running-a-scan.md#open-questions-and-verification), [the plugin window](foundations/plugin-window.md#the-top-bar), [scan options](scan/scan-options.md#cancel-and-interrupt), [the operation model](foundations/operation-model.md#cancel-and-interrupt)
- **Issue:** [panoptican/missing-component-variants#23](https://github.com/panoptican/missing-component-variants/issues/23)

### B-02: Validation and failure messages are written to a hidden status line

- **Where the user meets it:** pressing "Start scan" with no pages ticked; any scan that fails before finding anything.
- **What happens / what was expected:** the press appears to do nothing, or the panel jumps back to scan options at 1040×760 for no visible reason. "Choose at least one page." and "Scan failed: {error}" are written but never seen.
- **Reproduce:** "Whole file", "Deselect all", "Start scan". Or B-06's steps with only a text layer selected.
- **Why (from the code):** both messages go to the status line (`ui.html:1885`, `ui.html:1033`), which lives in the top bar, hidden on scan options and the loading screen (`ui.html:72`).
- **Severity:** `high`. Failures are silent.
- **Decision needed:** `fix`. Show the message on the screen the user is on (disable "Start scan" with no pages; show scan errors on scan options).
- **Raised by:** [scan options](scan/scan-options.md#open-questions-and-verification), [the operation model](foundations/operation-model.md#the-status-line), [running a scan](scan/running-a-scan.md#settle)
- **Issue:** [panoptican/missing-component-variants#24](https://github.com/panoptican/missing-component-variants/issues/24)

### B-03: "Rescan" with "Selection" scans only the last navigated instance

- **Where the user meets it:** scanning a selection, working through some occurrences, then pressing "Rescan" to see what is left.
- **What happens / what was expected:** the rescan scans only the instance Go to last selected, usually finding one occurrence or none. The user can conclude the selection is clean when it is not. The expectation is that Rescan repeats the first scan.
- **Reproduce:** select a frame containing several occurrences; run the plugin; "Selection", Start scan; press Next once; press "Rescan".
- **Why (from the code):** Go to replaces the file's selection with the one instance (`code.js:828`, `code.js:830`), and "Selection" reads the file's selection when the scan starts (`code.js:208`). "Scan options" then "Start scan" has the same problem.
- **Severity:** `high`. Silently scans something other than what the user asked for.
- **Decision needed:** `fix`. Remember the scan roots from the first press and reuse them, or restore the selection.
- **Raised by:** [rescan](scan/rescan.md#open-questions-and-verification), [file changes during a session](cross-cutting/file-changes-during-a-session.md#open-questions-and-verification)
- **Status:** half confirmed on 2026-11-04 through the bridge: Go to's operations leave exactly one layer selected. The rescan itself was not run in the panel.
- **Issue:** [panoptican/missing-component-variants#25](https://github.com/panoptican/missing-component-variants/issues/25)

### B-04: Deleted variants' values are paired with properties by position and land on the wrong ones

- **Where the user meets it:** any component set whose properties were added, removed, or reordered after a variant was deleted.
- **What happens / what was expected:** the "Missing variant" section shows values under the wrong property names, the match scores are wrong, and the ★ falls back to the default variant. On the reference file every Table cell occurrence (orphan `Table cell/Text/md/Default`) reads Type=Text, State=md, "Deleted variant"=Default, and every variant scores 0/3. Badge and Badge group are shifted the same way.
- **Reproduce:** scan the WIP page; open a Table cell occurrence.
- **Why (from the code):** `mapOrphanVariantParts` (`code.js:578`) pairs the n-th value with the n-th variant property. The orphan name records values only, not names.
- **Severity:** `high`. The repair suggestion, the plugin's main aid, is unreliable on a real design system file.
- **Decision needed:** `product call`. Options: match each value to whichever property has that value among current variants (resolves most cases, ambiguous when two properties share a value); show the raw values without assigning them when the counts disagree; or keep positional pairing and say so in the UI. Each trades accuracy for clarity differently.
- **Raised by:** [the occurrence model](foundations/occurrence-model.md#reconstructing-the-missing-properties), [the replacement picker](repair/replacement-picker.md#open-questions-and-verification)
- **Status:** confirmed on 2026-11-04 against the reference file through the bridge (OCC-05, OCC-07). Not seen in the panel.
- **Issue:** [panoptican/missing-component-variants#26](https://github.com/panoptican/missing-component-variants/issues/26)

### B-05: Swaps may not be separate undo steps

- **Where the user meets it:** pressing Cmd+Z after repairing several occurrences.
- **What happens / what was expected:** unknown. The plugin's only undo guidance says "Use Cmd+Z to undo", which implies one Cmd+Z takes back the last swap. If Figma groups a plugin's changes until the plugin commits them, one Cmd+Z could take back every swap made in the session.
- **Reproduce:** swap two occurrences in one plugin session; click the canvas; press Cmd+Z once; see how many reverted (UNDO checklist item).
- **Why (from the code):** every swap is a bare `swapComponent` (`code.js:886`), and the plugin never calls `figma.commitUndo()` anywhere.
- **Severity:** `high` if confirmed. Undo could revert far more than the user expects.
- **Decision needed:** `fix`. Call `figma.commitUndo()` after each swap, once a hand check confirms the grouping.
- **Raised by:** [undo and history](cross-cutting/undo-and-history.md#open-questions-and-verification), [confirm and apply](repair/confirm-and-apply.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#27](https://github.com/panoptican/missing-component-variants/issues/27)

### B-06: Selecting a text, rectangle, or vector layer makes a "Selection" scan fail

- **Where the user meets it:** a selection that mixes frames with loose text or shapes, which is common.
- **What happens / what was expected:** the scan stops at that layer with an error. If nothing was found before it, the panel returns to scan options with no explanation (B-02); otherwise the user sees a partial, unsorted list without "Rescan". Expected: such layers are skipped.
- **Reproduce:** select a frame and a text layer; run the plugin; "Selection", Start scan.
- **Why (from the code):** `findInstances` calls `root.findAll` (`code.js:281`) on any root without `findAllWithCriteria`; leaf layers have neither.
- **Severity:** `high`. A common selection makes the main operation fail silently.
- **Decision needed:** `fix`. Skip roots that cannot have children.
- **Raised by:** [running a scan](scan/running-a-scan.md#open-questions-and-verification), [scan options](scan/scan-options.md#interactions-with-other-systems)
- **Issue:** [panoptican/missing-component-variants#28](https://github.com/panoptican/missing-component-variants/issues/28)

### B-07: Shortcuts and late answers draw the workspace over the loading screen or scan options

- **Where the user meets it:** pressing N, P, or Space during a scan once anything has been found; or a background check or swap answer arriving just after "Scan options" or "Rescan".
- **What happens / what was expected:** the workspace appears in place of the loading screen, without a top bar, until the next progress update. N and P also move the canvas mid-scan. Space marks the first-found occurrence done, so after its very first scan it shows "Done" and "Still detected". A late answer can draw an empty workspace over scan options.
- **Reproduce:** run "Whole file" on the reference file; press N repeatedly during the scan.
- **Why (from the code):** the keydown handler checks only that findings exist (`ui.html:1054`), and `activate`, `toggleDone`, `handleCheckResult`, and `handleRepairResult` call `renderWorkspace` directly (`ui.html:1945`, `ui.html:1964`, `ui.html:1987`) instead of going through `render`, which chooses the screen.
- **Severity:** `high`. Leaves the user on a broken screen mid-operation.
- **Decision needed:** `fix`. Ignore shortcuts unless the workspace is showing; route every redraw through the screen choice.
- **Raised by:** [running a scan](scan/running-a-scan.md#open-questions-and-verification), [keyboard and focus](cross-cutting/keyboard-and-focus.md#open-questions-and-verification), [done state](results/done-state.md#open-questions-and-verification), [queue navigation](results/queue-navigation.md#open-questions-and-verification), [rescan](scan/rescan.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#29](https://github.com/panoptican/missing-component-variants/issues/29)

## Medium

### B-08: The excluded-instances headline counts healthy instances and adds layers to instances

- **Where the user meets it:** the footer at the bottom of the results list.
- **What happens / what was expected:** on the reference page it reads "1687 excluded or unknown instances", when 22 candidates were truly excluded or unknown. The rest are 146 healthy instances and 1,519 "skipped nested contents", which counts child layers plus nested instances, some twice. The table shows raw codes ("healthy-or-nonvariant-instance · … orphan shape.") to designers.
- **Reproduce:** scan the WIP page; read the footer; press "Show".
- **Why (from the code):** the footer counts every non-missing-variant verdict plus the skipped count (`ui.html:1644`); the skipped count adds 1 per nested instance and the child count of every candidate (`code.js:265`, `code.js:271`).
- **Severity:** `medium`. Misleading but harmless.
- **Decision needed:** `fix`. Leave healthy instances out, show skipped contents as its own count of instances, write the reasons in plain language.
- **Raised by:** [excluded instances](results/excluded-instances.md#open-questions-and-verification), [running a scan](scan/running-a-scan.md#open-questions-and-verification)
- **Status:** confirmed on 2026-11-04 through the bridge: 146 healthy, 21 unknown, 1 missing main component, 1,519 skipped (EXCL items). Footer text not seen in the panel.
- **Issue:** [panoptican/missing-component-variants#30](https://github.com/panoptican/missing-component-variants/issues/30)

### B-09: Name-shape heuristics misread library components and slash-named component sets

- **Where the user meets it:** files that use library components with slashes in their names, or component sets named like `Buttons/Button`.
- **What happens / what was expected:** a healthy library instance (`Contact page header/Form` on the reference page) is listed as `unknown`. A missing variant of a set whose name contains a slash is never found, because the name is cut at the first slash.
- **Reproduce:** scan the WIP page and open the excluded table (library case); build a set named "Buttons/Button", delete a variant, and scan (slash case).
- **Why (from the code):** an orphan is any parentless component with a slash in its name (`code.js:562`); the set name is the text before the first slash (`code.js:566`).
- **Severity:** `medium`. Misses repairs in files that name sets with slashes; adds noise otherwise.
- **Decision needed:** `fix`. Skip remote components; try every slash split from the longest set name down.
- **Raised by:** [the occurrence model](foundations/occurrence-model.md#recognizing-an-occurrence), [excluded instances](results/excluded-instances.md)
- **Status:** the library case was confirmed on 2026-11-04 through the bridge (OCC-03). The slash-set case was read from the code only.
- **Issue:** [panoptican/missing-component-variants#31](https://github.com/panoptican/missing-component-variants/issues/31)

### B-10: Almost every action scrolls the list to the top and never reveals the active row

- **Where the user meets it:** any long results list.
- **What happens / what was expected:** clicking a row, Next, Previous, "Mark done", choosing a replacement, arming, and "Cancel" all redraw the list scrolled to the top. The new active row is never scrolled into view, and its collapsed group or subgroup is never opened. Every redraw also drops keyboard focus and closes "Raw orphan component name". The panel has code to scroll to and focus the active row, and a "return to active" button, but none of it runs.
- **Reproduce:** scan a page with many occurrences; scroll down; click a row.
- **Why (from the code):** `renderWorkspace` rebuilds the panel with `innerHTML` (`ui.html:1288`) and keeps scroll only when asked. `scrollActiveRowIntoView` (`ui.html:1837`) and its helpers are never called, and the button they look for is never drawn.
- **Severity:** `medium`. The user loses their place after every action; keyboard use is impractical.
- **Decision needed:** `fix`. Keep both panes' scroll on every redraw; call the existing reveal code after activation; restore focus.
- **Raised by:** [the results list](results/results-list.md#open-questions-and-verification), [queue navigation](results/queue-navigation.md#open-questions-and-verification), [keyboard and focus](cross-cutting/keyboard-and-focus.md#open-questions-and-verification), [the replacement picker](repair/replacement-picker.md#open-questions-and-verification), [selected item](results/selected-item.md#open-questions-and-verification), [confirm and apply](repair/confirm-and-apply.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#32](https://github.com/panoptican/missing-component-variants/issues/32)

### B-11: A subgroup takes two clicks to open

- **Where the user meets it:** any group of more than 40 occurrences. On the reference page, the Table cell group's only subgroup, "Column".
- **What happens / what was expected:** the first click on the header does nothing visible; the second opens it. It happens again after every scan.
- **Reproduce:** scan the WIP page; click "Column".
- **Why (from the code):** an unset subgroup is drawn collapsed (`ui.html:1513`–`1514`), but the toggle turns unset into `true`, which is collapsed (`ui.html:1723`).
- **Severity:** `medium`. A common path looks broken.
- **Decision needed:** `fix`. Toggle from the drawn state.
- **Raised by:** [the results list](results/results-list.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#33](https://github.com/panoptican/missing-component-variants/issues/33)

### B-12: "Applied. Use Cmd+Z to undo." is overwritten almost at once

- **Where the user meets it:** after every clean swap that has another occurrence to move to.
- **What happens / what was expected:** the plugin's only undo guidance is replaced by the finding count as soon as the plugin's own Go to on the next occurrence succeeds.
- **Reproduce:** swap the Badge on the WIP page; watch the status line.
- **Why (from the code):** the message is set (`ui.html:2067`), then Go to is requested, and every successful Go to writes the finding count (`ui.html:1039`).
- **Severity:** `medium`. The safety message is effectively invisible.
- **Decision needed:** `fix`. Leave the status line alone on Go to answers that the plugin itself requested, or keep the message for a few seconds.
- **Raised by:** [confirm and apply](repair/confirm-and-apply.md#open-questions-and-verification), [undo and history](cross-cutting/undo-and-history.md#open-questions-and-verification), [the operation model](foundations/operation-model.md#the-status-line)
- **Issue:** [panoptican/missing-component-variants#34](https://github.com/panoptican/missing-component-variants/issues/34)

### B-13: The background check marks done occurrences that are still broken, and overrides "Mark not done"

- **Where the user meets it:** pressing Next after the component set was renamed or deleted; or unmarking an occurrence and pressing Next again.
- **What happens / what was expected:** an occurrence whose set is gone now inspects as `unknown`, not as a missing variant, so it is marked done though still broken. A check also re-marks done an occurrence the user had just unmarked. If re-inspection throws, no answer comes back and the occurrence is silently left alone.
- **Reproduce:** scan a scratch file; rename its component set on the canvas; press Next.
- **Why (from the code):** the panel marks done whenever the answer is not "still a missing variant" (`ui.html:1987`). `checkOccurrence` (`code.js:850`) has no error handling.
- **Severity:** `medium`. Done ends up on broken occurrences without the user deciding.
- **Decision needed:** `fix`. Mark done only when the layer is healthy or gone; report errors.
- **Raised by:** [file changes during a session](cross-cutting/file-changes-during-a-session.md#open-questions-and-verification), [done state](results/done-state.md#open-questions-and-verification), [queue navigation](results/queue-navigation.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#35](https://github.com/panoptican/missing-component-variants/issues/35)

### B-14: After a scan the active occurrence is the first one found, not the first in the list

- **Where the user meets it:** the moment a scan or rescan completes.
- **What happens / what was expected:** the rail shows the first occurrence the scan met, which after sorting can be in the middle of the list, inside a collapsed subgroup, or already done. The canvas is not moved to it. A rescan forgets the occurrence the user was on.
- **Reproduce:** scan the whole reference file; compare the rail with the top row.
- **Why (from the code):** every scan clears the active occurrence (`ui.html:988`), the first streamed finding takes it (`ui.html:1905`), and `reconcileFindings` keeps it (`ui.html:1913`). `createQueueState` in `code.js`, which would keep the previous one, is unused.
- **Severity:** `medium`. The starting point is arbitrary.
- **Decision needed:** `fix`. On completion, keep the previous active occurrence if it is still listed, otherwise take the first unresolved one in queue order.
- **Raised by:** [selected item](results/selected-item.md#open-questions-and-verification), [running a scan](scan/running-a-scan.md#open-questions-and-verification), [rescan](scan/rescan.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#36](https://github.com/panoptican/missing-component-variants/issues/36)

### B-15: Pressing "Start scan" twice runs two scans into one panel

- **Where the user meets it:** a double-click on "Start scan", or a second press during the pause before the loading screen on a large file.
- **What happens / what was expected:** two scans run, and their progress and results mix in the panel. The panel does not tell them apart.
- **Reproduce:** "Whole file" on the reference file; double-click "Start scan".
- **Why (from the code):** `startScan` has no guard (`ui.html:1882`). The main thread replaces `activeScan` without stopping the earlier one (`code.js:98`). Messages carry a scan id that the panel ignores.
- **Severity:** `medium`. Doubled work and possibly confusing results.
- **Decision needed:** `fix`. Disable "Start scan" once pressed; ignore messages from superseded scans.
- **Raised by:** [scan options](scan/scan-options.md#open-questions-and-verification), [the operation model](foundations/operation-model.md#edge-cases), [running a scan](scan/running-a-scan.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#37](https://github.com/panoptican/missing-component-variants/issues/37)

### B-16: Keyboard and screen-reader gaps across the workspace

- **Where the user meets it:** anyone using the keyboard or a screen reader.
- **What happens / what was expected:** Space never presses a focused button while there are findings; it marks done instead. The resize grip and splitter are focusable but cannot be moved with keys. The replacement rows have no radio semantics and no arrow keys. The loading screen's live region never finishes, and the rail's state changes are not announced. The shortcuts ignore modifier keys, so Cmd+P may act as P.
- **Reproduce:** see the KEY checklist items.
- **Why (from the code):** `preventDefault` on Space (`ui.html:1054`); no key handlers on the drag handles; `aria-hidden` radio in the variant rows; `aria-busy` loading screen rebuilt on every progress update.
- **Severity:** `medium`. Many small barriers that add up.
- **Decision needed:** `fix`.
- **Raised by:** [keyboard and focus](cross-cutting/keyboard-and-focus.md#open-questions-and-verification), [the plugin window](foundations/plugin-window.md#open-questions-and-verification), [the replacement picker](repair/replacement-picker.md#open-questions-and-verification), [done state](results/done-state.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#38](https://github.com/panoptican/missing-component-variants/issues/38)

### B-17: Group progress ignores repaired occurrences, and the empty state misreads a finished queue

- **Where the user meets it:** working through a group with repairs.
- **What happens / what was expected:** repaired occurrences leave the list, so a group's "{done}/{total} done" never shows them. After every occurrence is repaired, the list says "No high-confidence missing variants found.", as if the scan had found none.
- **Reproduce:** swap two occurrences of a scratch-file group of three; read the header.
- **Why (from the code):** a clean result splices the occurrence out of the list (`ui.html:2063`).
- **Severity:** `medium`. Progress is invisible.
- **Decision needed:** `product call`. Keep repaired rows (dimmed, "Repaired") so progress reads true, or keep removing them and add a separate repaired count.
- **Raised by:** [confirm and apply](repair/confirm-and-apply.md#open-questions-and-verification), [the results list](results/results-list.md#open-questions-and-verification), [done state](results/done-state.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#39](https://github.com/panoptican/missing-component-variants/issues/39)

### B-18: The panel falls out of step with the file after undo or a hand fix

- **Where the user meets it:** Cmd+Z after a swap; fixing an instance on the canvas; swapping one already fixed.
- **What happens / what was expected:** after an undo the occurrence stays done and removed, and can be reached only by rescanning. The canvas moves to the next occurrence straight after a swap, so the result is not seen. Swapping an occurrence that was fixed by hand overwrites the fix without warning.
- **Reproduce:** see UNDO and CHG checklist items.
- **Why (from the code):** the plugin registers no file or selection listeners; the only listener is the panel's message handler (`code.js:22`).
- **Severity:** `medium`.
- **Decision needed:** `product call`. Listen for document changes and re-inspect listed occurrences, or keep the plugin passive and say so in the UI.
- **Raised by:** [undo and history](cross-cutting/undo-and-history.md#open-questions-and-verification), [file changes during a session](cross-cutting/file-changes-during-a-session.md#open-questions-and-verification), [confirm and apply](repair/confirm-and-apply.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#40](https://github.com/panoptican/missing-component-variants/issues/40)

## Low

### B-19: After a failed swap, retrying takes two presses

- **Where the user meets it:** "Repair failed: …" on the status line.
- **What happens / what was expected:** the button still reads "Apply swap to …" but is no longer armed, so the first press re-arms and only the second retries.
- **Reproduce:** APPLY-09.
- **Why (from the code):** the armed state is cleared when the request is sent (`ui.html:2049`), and the failure path returns without redrawing (`ui.html:2054`).
- **Severity:** `low`.
- **Decision needed:** `fix`. Redraw on failure.
- **Raised by:** [confirm and apply](repair/confirm-and-apply.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#41](https://github.com/panoptican/missing-component-variants/issues/41)

### B-20: The page checklist's counts go stale

- **Where the user meets it:** ticking or unticking single pages on scan options.
- **What happens / what was expected:** "{n}/{total} pages selected" and the footer summary do not change until something else redraws the screen.
- **Reproduce:** SCOPE-05.
- **Why (from the code):** the checkbox handler updates the set without redrawing (`ui.html:1209`).
- **Severity:** `low`.
- **Decision needed:** `fix`.
- **Raised by:** [scan options](scan/scan-options.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#42](https://github.com/panoptican/missing-component-variants/issues/42)

### B-21: The "Selection" card's count and disabled state are never refreshed

- **Where the user meets it:** opening the plugin with nothing selected, then selecting something.
- **What happens / what was expected:** "Selection" stays disabled for the whole plugin session; the count stays what it was at opening.
- **Reproduce:** SCOPE-03.
- **Why (from the code):** the launch state is sent once (`code.js` `postLaunchState`); the plugin does not listen for selection changes.
- **Severity:** `low`.
- **Decision needed:** `product call`. Listen for selection changes, or read the selection when scan options is shown.
- **Raised by:** [scan options](scan/scan-options.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#43](https://github.com/panoptican/missing-component-variants/issues/43)

### B-22: Re-clicking the active row or "Go to" throws away the chosen replacement

- **Where the user meets it:** choosing a non-suggested variant, looking around the canvas, then pressing the rail's "Go to" to come back.
- **What happens / what was expected:** the choice reverts to the ★ and any armed swap is disarmed.
- **Reproduce:** APPLY-06.
- **Why (from the code):** every activation resets the replacement (`ui.html:1945`).
- **Severity:** `low`.
- **Decision needed:** `product call`. Reset only when a different occurrence becomes active.
- **Raised by:** [the replacement picker](repair/replacement-picker.md#open-questions-and-verification), [queue navigation](results/queue-navigation.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#44](https://github.com/panoptican/missing-component-variants/issues/44)

### B-23: Overlapping selections produce duplicate rows

- **Where the user meets it:** "Selection" with a frame and an instance inside it both selected.
- **What happens / what was expected:** the instance is inspected twice and listed twice when the scan completes, doubling counts.
- **Reproduce:** select a frame and one instance inside it; scan.
- **Why (from the code):** each root is scanned independently; duplicates are removed while streaming but not from the completed list (`ui.html:1913`).
- **Severity:** `low`. Not confirmed that Figma allows such a selection.
- **Decision needed:** `fix`. Remove duplicates by id on completion.
- **Raised by:** [the results list](results/results-list.md#open-questions-and-verification), [running a scan](scan/running-a-scan.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#45](https://github.com/panoptican/missing-component-variants/issues/45)

### B-24: The plugin discards the user's panel size on every scan and scope change

- **Where the user meets it:** resizing the panel larger, then pressing "Rescan".
- **What happens / what was expected:** the panel jumps back to 1040×760 (or 560×440 / 560×760 on scope changes).
- **Reproduce:** WIN-03.
- **Why (from the code):** `startScan` always requests the default size (`ui.html:1888`).
- **Severity:** `low`.
- **Decision needed:** `product call`. Resize only when growing from the launch size.
- **Raised by:** [the plugin window](foundations/plugin-window.md#open-questions-and-verification), [rescan](scan/rescan.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#46](https://github.com/panoptican/missing-component-variants/issues/46)

### B-25: Tests cover unused copies of the queue logic, not what the panel runs

- **Where the user meets it:** not directly; it lets the bugs in B-13 and B-14 pass the test suite.
- **What happens / what was expected:** `createQueueState` and `moveQueue` in `code.js` are tested but unused; the panel has its own logic in `ui.html`, which differs (it keeps done flags for every id, never keeps the active occurrence across scans, and does not navigate when everything is done). Most UI tests check that source text exists, not behavior.
- **Why (from the code):** `tests/core.test.js` imports from `code.js` only; `ui.html` logic is tested by string matching.
- **Severity:** `low`.
- **Decision needed:** `fix`. Move the panel's queue logic into one tested module, or delete the unused copies.
- **Raised by:** [done state](results/done-state.md#open-questions-and-verification), [queue navigation](results/queue-navigation.md#open-questions-and-verification), [rescan](scan/rescan.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#47](https://github.com/panoptican/missing-component-variants/issues/47)

### B-26: Differences from the stated requirements

- **Where the user meets it:** comparing the plugin with `specs/requirements.md`.
- **What happens / what was expected:** findings stream in but are not shown until the scan completes; there is no done checkbox on each row; replacements are a table, not property chips; the hover explanation of skipped nested contents was removed (a test asserts its absence).
- **Severity:** `low`. Each looks like a deliberate change of direction.
- **Decision needed:** `product call`. Update the requirements, or restore the behavior.
- **Raised by:** [running a scan](scan/running-a-scan.md#open-questions-and-verification), [done state](results/done-state.md#open-questions-and-verification), [the replacement picker](repair/replacement-picker.md#open-questions-and-verification), [excluded instances](results/excluded-instances.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#48](https://github.com/panoptican/missing-component-variants/issues/48)

### B-27: Small copy and rendering slips

- **Where the user meets it:** around the workspace.
- **What happens / what was expected:**
  - An instance directly on a page shows the page name twice ("↳ WIP · ↳ WIP"; "Badge / ↳ WIP / ↳ WIP" in the rail) (`ui.html:1323`).
  - Numbers have no thousands separator ("1687").
  - Subgroup headers read "{done}/{total}", group headers "{done}/{total} done".
  - "Still detected" stays after "Mark not done" until the next scan (`ui.html:1924`).
  - The match score's denominator counts "Deleted variant" pairs, which nothing can match (`ui.html:1589`).
  - After a failed scan, a successful Go to leaves "Scan failed: …" on the status line.
  - P redraws when nothing is active; N does not.
  - Unused code: `groupProgressLine` (`ui.html:1339`).
- **Severity:** `low`.
- **Decision needed:** `fix`.
- **Raised by:** [selected item](results/selected-item.md#open-questions-and-verification), [the results list](results/results-list.md#open-questions-and-verification), [excluded instances](results/excluded-instances.md#open-questions-and-verification), [done state](results/done-state.md#open-questions-and-verification), [the replacement picker](repair/replacement-picker.md#open-questions-and-verification), [keyboard and focus](cross-cutting/keyboard-and-focus.md#open-questions-and-verification)
- **Issue:** [panoptican/missing-component-variants#49](https://github.com/panoptican/missing-component-variants/issues/49)

