# Glossary

The vocabulary used across these documents. When a document uses one of these words, it means exactly this. Where the plugin's UI has its own wording, the term is the UI's wording and is noted as such.

## The plugin and its surroundings

**The plugin.** Missing Component Variants, run from Figma Desktop on one design file. The plugin has two halves that talk by message: the *main thread*, which can read and change the file, and the *panel*, which is the window the user sees. A document says "the plugin" when the split does not matter.

**The panel.** The plugin's window, floating over the Figma canvas. It shows one of three *screens* at a time and can be resized with the *resize grip*. Closing it (the × in its title bar, or running another plugin) ends the *plugin session*.

**The canvas.** Figma's own editing area behind the panel. The plugin changes what the canvas shows only through *Go to* (it switches the current page, selects a layer, and zooms) and through a *swap*.

**Plugin session.** Everything from the moment the plugin is run until its panel is closed. Done state, collapsed groups, the splitter position, and the chosen scope last for one plugin session and are lost when it ends. Nothing is saved to the file or to Figma's client storage.

**Current page.** The page open on the canvas, as Figma means it. *Go to* can change it.

**The file's selection.** The layers selected on the canvas, as Figma means it. *Go to* replaces it with the one layer it navigates to.

## Screens

**Loading screen.** A centered spinner with a title and one line of detail. It is shown while the file's pages load at launch ("Loading file") and for the whole of a scan ("Loading instances"). The *top bar* is hidden while it is shown.

**Scan options.** The launch screen, titled "Missing component variants", where the user picks a *scan scope* and presses "Start scan". The top bar is hidden on it. "Scan options" is also the label of the top-bar button that returns to it.

**Workspace.** The screen shown after a scan: the *results list* on the left, the *details pane* on the right, the *panel splitter* between them, and the top bar above.

**Top bar.** The strip across the top of the workspace. On the left are the buttons "Scan options", "Rescan", and "Collapse all" (and "Cancel", which only exists while a scan is running and so is never visible; see [running a scan](scan/running-a-scan.md#open-questions-and-verification)). On the right is the *status line*.

**Status line.** One line of text at the right of the top bar, announced politely to screen readers. It reports the last thing that happened ("55 missing variants", "Applied. Use Cmd+Z to undo.", "Repair failed: …"). It is overwritten by the next thing that happens and is never cleared on its own.

## What is scanned

**Scan scope.** What a scan covers. In the UI: "Selection" (the layers in the file's selection at the moment the scan starts), "Current page", or "Whole file" (the pages ticked in the *page checklist*). The scope chosen on scan options is reused by *Rescan*.

**Page checklist.** The list of the file's pages, each with a checkbox, shown on scan options when "Whole file" is chosen. Every page is ticked when the plugin opens.

**Scan root.** One layer or page the scan starts from: each selected layer, the current page, or each ticked page.

**Candidate.** An instance the scan inspects: every instance under a scan root that is not inside another instance. A scan root that is itself an instance is a candidate.

**Nested contents.** The layers inside an instance. The scan never looks inside an instance, so a broken instance nested inside another instance is never found.

**Skipped nested contents.** The number the scan reports in place of inspecting inside instances: one for every instance found inside another instance, plus the number of layers directly inside each candidate. It mixes instances and layers and can count one layer twice, so it is neither the number of instances whose contents were skipped nor the number of nested layers. It appears as a row in the excluded-instances table and is added into the footer's headline. See [running a scan](scan/running-a-scan.md).

**Parent context.** The nearest frame, section, component, component set, or page around an occurrence, recorded when the scan finds it; groups are passed over. Rows show it after the page name ("{page} · {parent context}"), the rail's summary ends with it, and it names subgroups when every occurrence in a group shares one missing signature. An instance placed directly on a page has the page as its parent context, so its page name appears twice. It is not the zoom target of *Go to*, which passes over component sets and never uses the page.

**Layer path.** The chain of an occurrence's ancestors, from the file's name down to the layer itself, joined with " / ". It is shown in the details pane's "Context" section. It is recorded at scan time and goes stale if the layer is renamed or moved.

## Occurrences

**Missing variant occurrence.** An instance whose component set still exists in the file but whose own variant has been deleted. Figma keeps such an instance pointing at a detached copy of the deleted variant whose name records the component set and the old property values (for example `Badge/lg/Badge/Icon trailing/Error`). The plugin shows only occurrences it can *repair*: the component set must be found by name among the file's local component sets and must still have at least one variant. Each occurrence is one row in the results list. "Missing variant" in the UI. See [the occurrence model](foundations/occurrence-model.md).

**Orphan name.** The name of the detached copy that a missing variant occurrence points at: the component set's name, then the old variant's values, separated by slashes. The details pane shows it under "Raw orphan component name".

**Reconstructed properties.** The property-value pairs the plugin rebuilds from the orphan name by pairing each value, in order, with the component set's variant properties in order. Values beyond the last property are paired with a placeholder property the UI calls "Deleted variant". The pairing is by position, not by meaning; see [the occurrence model](foundations/occurrence-model.md#reconstructing-the-missing-properties).

**Missing property, missing value, available.** The status of one reconstructed pair, in the UI's words. *Missing property*: no current variant property is in that position (shown as "Deleted variant"). *Missing value*: the property exists but no current variant has that value. *Available*: the pair still exists on at least one variant.

**Missing signature.** The sorted list of a missing variant occurrence's missing properties and missing values, written `Name=value, Name=value`. Two occurrences with the same signature pointed at the same deleted variant. Used to label rows and *subgroups*.

**Excluded instance.** A candidate the scan inspected and did not list as a missing variant occurrence. The UI's footer counts these as "excluded or unknown instances", which includes every healthy instance as well as truly excluded ones; see [excluded instances](results/excluded-instances.md).

**Classification.** The plugin's verdict on a candidate, shown raw in the excluded-instances reason table: `missing-variant`, `missing-main-component` (the component itself is gone; out of scope), `healthy-or-nonvariant-instance`, or `unknown` (looks like a missing variant but cannot be repaired, usually because no component set of that name exists in the file).

## The queue

**Results list.** The left pane of the workspace: the *selected-item rail*, then one *group* per component set, then the excluded-instances footer.

**Group.** All occurrences of one component set, under a header with the set's name and "{done}/{total} done". Groups appear in alphabetical order once the scan completes. A group can be collapsed.

**Subgroup.** A section inside a group of more than 40 occurrences. Occurrences are split by missing signature, or, when every occurrence in the group has the same signature, by the name of the nearest frame, section, or component around them. Subgroups start collapsed.

**Queue order.** The order of occurrences in the results list once a scan completes: by component set name, then by page order in the file, then by the order the scan met them (position in the layer tree; under "Selection", following the order of the selected layers). Next and Previous move through the queue in this order, wrapping around at the ends.

**Active occurrence.** The one occurrence the workspace is about: highlighted in the list with a blue left edge, shown in the selected-item rail, and described in the details pane. There is at most one. "Selected item" in the UI's rail. The active occurrence is a panel concept and is not the same as the file's selection, though *Go to* usually makes them agree.

**Unresolved.** An occurrence that is not done. Next and Previous skip everything that is not unresolved.

**Done.** A per-occurrence flag, for this plugin session only, meaning "I'm finished with this one for now". It is set by "Mark done" or Space, by a successful swap, or by the background check when Next leaves an occurrence that no longer looks broken. A done row is dimmed and shows a "Done" badge. Done is not the same as fixed: a done occurrence may still be broken.

**Still detected.** A badge on a row that was marked done earlier in the plugin session and was found again by a later scan. It means "you marked this done, but it is still broken".

**Background check.** The re-inspection Next asks for on the occurrence it is leaving. If the occurrence no longer looks like a missing variant (it was fixed by hand, or deleted), it is marked done. Previous does not ask for one.

**Go to.** Navigating the canvas to an occurrence: switch to its page, select it, and zoom to the nearest frame, section, or component around it (or to the instance itself when it sits directly on the page). Clicking a row, the rail's "Go to", Next, Previous, and advancing after a swap all do it.

## Repair

**Replacement picker.** The "Replacement" section of the details pane: a table of every variant in the occurrence's component set, one row each, with a column per variant property and a "Match" column.

**Match score.** For one variant, how many of the active occurrence's reconstructed properties it has exactly, written `{k}/{n}`. A dash when there are no reconstructed properties.

**Suggested replacement.** The variant with the highest match score; ties go to the component set's default variant, then to the variant that comes first in the set. It carries a ★. The suggestion is computed once per scan.

**Selected replacement.** The variant row with the filled radio: the one a swap would use. It starts as the suggested replacement each time an occurrence becomes active, and the user can pick another. There is none only when the occurrence has no suggestion.

**Swap.** Replacing the active occurrence's broken variant with the selected replacement, using Figma's own instance swap, which keeps overrides where Figma can match them. The swap enters Figma's undo history. Whether each swap is its own undo step, or several swaps in one plugin session undo together, has not been checked; see [undo and history](cross-cutting/undo-and-history.md).

**Armed.** The state of the footer after the first press of "Confirm swap": the button reads "Apply swap to {variant name}" and a "Cancel" link appears beside it. Pressing the button again applies the swap. Choosing another variant, making another occurrence active, or pressing "Cancel" disarms it.

**Clean result.** A swap after which the occurrence no longer inspects as a missing variant. The occurrence is marked done and removed from the results list, and the next unresolved occurrence becomes active.

**Repaired occurrence.** An occurrence that had a clean result in this plugin session. It is done and no longer in the results list, so it is left out of group and subgroup counts and of the finding count. It comes back, with "Done" and "Still detected", only if a later scan finds it broken again, for example after Cmd+Z.

**Hand fix.** An occurrence repaired on the canvas by the user, outside the plugin. The panel notices only when Next leaves it (the background check marks it done) or on a rescan.

## Operations and their phases

**Operation.** The unit of interaction in these documents: one thing the user starts that may end at once or stay pending for a while, such as starting a scan, moving to the next occurrence, or confirming a swap. See [the operation model](foundations/operation-model.md).

**Start, end at once, become pending, while pending, settle.** The five phases of an operation. *Start*: the press or keystroke that begins it. *End at once*: it finishes within the panel without waiting for anything (a disabled button, a validation message, a toggle). *Become pending*: the plugin has asked the main thread to do something, or is waiting for a second confirmation, and the outcome is not yet known. *While pending*: what the user sees and can do meanwhile. *Settle*: the answer arrives, or the confirmation is given or withdrawn, and the result is shown.

**Redraw.** The panel rebuilding the current screen from its state after an operation. A redraw replaces every control, so keyboard focus is lost, any open disclosure closes, and both panes scroll back to the top unless the operation keeps a pane's scroll. Which operations keep which pane's scroll is in [the results list](results/results-list.md).

**Pending.** Waiting on the main thread or on the user's second press. Most of the plugin's operations are pending for only a few milliseconds; a scan can be pending for seconds or minutes; an armed swap stays pending until the user acts.

## Events that end or interrupt an operation

**Cancel.** The user withdraws a pending operation on purpose. In this plugin only two things cancel: the "Cancel" link beside an armed swap, and the scan's Cancel button, which is never visible. The panel does not handle Escape; whether Figma does anything with it while the panel has focus is an [open question](foundations/operation-model.md#open-questions-and-verification).

**Another plugin action.** The user starts a different operation in the panel while one is pending: clicks a row, presses Next or Previous, presses "Scan options" or "Rescan". Most operations are not protected against this; the later one usually wins and the earlier answer, when it arrives, is applied anyway.

**Undo or redo.** Figma's Cmd+Z and Shift+Cmd+Z. The plugin does not listen for them and does not notice when they change the file.

**Request fails.** Figma reports an error to the main thread (a layer cannot be read, a swap is refused). The plugin shows it on the status line and otherwise leaves the panel as it was.

**Plugin closed or run again.** The panel is closed, Figma Desktop quits, or another plugin is run in its place. Any pending work is abandoned and the plugin session ends.

**Target changed elsewhere.** The instance, its component set, or the variant chosen as the replacement is deleted, swapped, renamed, or edited after the scan, by the user on the canvas or by a collaborator. The plugin works from what it read during the scan and finds out only when it next asks about that layer.

**The user works on the canvas.** The user clicks on the canvas, changes the file's selection, or switches pages while the panel is open. The plugin does not listen for any of this.

**Keyboard focus leaves the panel.** The user clicks the canvas or another part of Figma, so keystrokes go to Figma instead of the panel. N, P, and Space then do what Figma does with them, not what the plugin does.

## Interface

**Scope card.** One of the three large buttons on scan options ("Selection", "Current page", "Whole file"). The chosen one is outlined. "Selection" is disabled when nothing was selected at launch.

**Selected-item rail.** The block pinned to the top of the results list while it scrolls, labeled "Selected item" (with " · Done" when the active occurrence is done). It shows the active occurrence's layer name, a one-line summary, and four buttons: "Go to", "Mark done" or "Mark not done", "Previous", "Next".

**Details pane.** The right pane of the workspace: "Missing variant" (the reconstructed properties and their statuses), "Replacement" (the replacement picker), "Context" (the layer path and the orphan name), and a footer with the swap button.

**Chip.** A small label on a result row showing one missing property or missing value as `Name=value`. Rows show chips only when the group holds occurrences with more than one missing signature, so that the chips tell rows apart.

**Resize grip.** The handle at the bottom-right corner of the panel. Dragging it resizes the panel between 520×420 and 1200×900 pixels.

**Panel splitter.** The 6-pixel bar between the results list and the details pane. Dragging it sets the results list's share of the width between 28% and 64%.

## Units

**Pixels.** Panel sizes are in CSS pixels of the panel, which equal screen points on the canvas side. Window sizes are given as width×height.
