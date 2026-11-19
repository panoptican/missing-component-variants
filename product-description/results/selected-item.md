# The selected item

## Summary

The selected item is the active occurrence and everything the workspace shows about it: the selected-item rail pinned to the top of the results list, and the "Missing variant" and "Context" sections of the details pane. At most one occurrence is active at a time. It becomes active when it is the first finding to stream in during a scan, when the user clicks its row, when Next or Previous reaches it, or when a clean swap advances to it. The rail names it, summarizes what is missing and where it is, and carries the four buttons the user works the queue with. The details pane says which reconstructed properties no longer exist and where the layer sits in the file. When nothing is active the rail is gone and the details pane reads "No occurrence selected". The active occurrence is a panel concept: it is not the file's selection, and becoming active does not by itself move the canvas.

## The simple case

A scan completes with findings. The workspace opens with one occurrence already active: its row is highlighted with a blue left edge, and the top of the results list shows the rail. The rail's small uppercase label reads "Selected item". Under it is the layer's name in bold ("Table cell"), then one line such as "Missing Type=Text, State=md, Deleted variant=Default · Table cell / ↳ WIP / Column", then the buttons "Go to", "Mark done", "Previous", and "Next".

On the right, the details pane opens with "Missing variant": one row per reconstructed property, each giving the property's name, the old value, a status ("Missing property", "Missing value", or "Available"), and for the first two a short note saying why. Below that is the [replacement picker](../repair/replacement-picker.md), and below that "Context": the layer's full path from the file's name down to the layer itself, and a closed disclosure labeled "Raw orphan component name".

The user clicks another row. That row becomes active, the rail and both sections describe it, and the canvas moves to it. The user keeps going with Next until every occurrence is handled. When the last unresolved one is swapped cleanly, the rail disappears and the details pane reads "No occurrence selected" and "Select a result after scanning."

## The interaction, event by event

There are two interactions here: an occurrence becoming active, and opening the "Raw orphan component name" disclosure. Navigating the canvas, which usually follows activation, is described in [queue navigation](queue-navigation.md).

### Becoming active

```mermaid
stateDiagram-v2
    [*] --> none : scan starts (active occurrence cleared)
    none --> active : first finding streams in
    none --> none : scan completes with nothing found
    active --> active : click a row, Go to, Next, Previous (replacement reset, swap disarmed)
    active --> activeDone : Mark done, Space, background check
    activeDone --> active : Mark not done, Space
    activeDone --> active : click an unresolved row, Next, Previous
    active --> activeDone : click a done row
    active --> none : last unresolved occurrence swapped cleanly
    activeDone --> none : Scan options
    active --> none : Scan options
```

#### Start

Five things make an occurrence active:

- **The first finding of a scan.** Every scan, including Rescan, begins by clearing the active occurrence. The first finding that streams in while the scan runs becomes active at once, while the loading screen is still showing. Later findings do not displace it.
- **Clicking a row.** The clicked occurrence becomes active, whether it is unresolved or done, and including when it is already active.
- **Next or Previous**, from the rail or with N and P. They make the next or previous unresolved occurrence active; see [queue navigation](queue-navigation.md).
- **The rail's "Go to".** It makes the already-active occurrence active again.
- **A clean swap.** The next unresolved occurrence after the swapped one becomes active; see [confirm and apply](../repair/confirm-and-apply.md#settle).

When the scan completes, the panel replaces its list with the main thread's sorted one. If the active occurrence is in that list it stays active; otherwise the first occurrence in queue order becomes active. In practice the active occurrence after a scan is always the first one found, because it is always in the final list.

> Technical note: the active occurrence is kept by layer id. A finding streamed during the scan and the same occurrence in the final list share an id, so the first-found occurrence survives the sort.

#### End at once

Becoming active is over within the panel. Every way of becoming active except the first finding of a scan and the check on scan completion also does these things, at the same instant:

- The selected replacement is put back to the occurrence's suggested replacement, discarding any other variant the user had chosen, including on the occurrence that was already active.
- An armed swap is disarmed.
- The whole workspace is redrawn. The results list jumps back to its top, the details pane scrolls back to its top, and the "Raw orphan component name" disclosure closes.

After a scan, the first-found occurrence also gets its suggested replacement selected and nothing is armed, because the scan cleared both.

The rail then shows:

- **The label** "Selected item", or "Selected item · Done" when the active occurrence is done. It is drawn in small uppercase letters.
- **The title**: the layer's name as it was when the scan read it. Most rows in a group share this name ("Badge", "Table cell"), so the title alone rarely tells occurrences apart.
- **The summary line**: "Missing " followed by each missing property and missing value as `Name=value`, comma-separated, in the component set's property order; or "Missing variant" when every reconstructed pair is available. Then " · " and the location: the component set's name, the page's name, and the name of the parent context, joined with " / ". The line is one line high and is cut off with an ellipsis when it does not fit.
- **The buttons**: "Go to" moves the canvas to the active occurrence and makes it active again ([queue navigation](queue-navigation.md)). "Mark done" or "Mark not done" toggles the occurrence's done state; the button is filled blue when the occurrence is done ([done state](done-state.md)). "Previous" and "Next" move through the queue ([queue navigation](queue-navigation.md)).

The rail sits at the top of the results list and sticks there while the list scrolls, so the active occurrence stays named even when its row has scrolled out of view or is inside a collapsed group.

The details pane's "Missing variant" section has one row for each reconstructed pair, in the order the values appear in the orphan name (see [the occurrence model](../foundations/occurrence-model.md#reconstructing-the-missing-properties)). Each row shows:

- the property's name, or "Deleted variant" for a placeholder property;
- the old value;
- a status pill: "Missing property" (red edge), "Missing value" (amber edge), or "Available" (grey edge);
- for "Missing property", the note "No current variant property maps to this raw value."; for "Missing value", the note "This value is not present in the current valid variants for this property."; no note for "Available".

The "Context" section shows the layer's full path, every ancestor from the top of the file down to the layer itself, joined with " / ". The first part is the file's name, then the page, then each frame, group, section, or component in between, and the last part is the layer's own name. Below it is the closed disclosure "Raw orphan component name".

#### Become pending

Becoming active is never pending. What makes it look pending is the Go to that clicking a row, "Go to", Next, Previous, and a clean swap send straight after: the panel already shows the new active occurrence while the canvas has not yet moved. That request is described in [queue navigation](queue-navigation.md#become-pending). The first finding of a scan and the scan's completion send no Go to: after a scan the active occurrence is shown in the panel but the canvas is wherever the user left it.

#### While pending

While a Go to, a background check, or a swap answer is outstanding, the rail and details pane already show the new active occurrence and stay fully usable.

#### Settle

Three answers from the main thread change what the rail shows after the fact:

- A **background check** that finds an occurrence no longer broken marks it done. If that occurrence is the active one (which happens when Next has nowhere else to go), the label changes to "Selected item · Done" and the button to "Mark not done".
- A **clean swap** makes a different occurrence active, as above, or none.
- A **swap that is still detected** leaves the active occurrence as it is.

The occurrence stops being active, and nothing becomes active, in two ways:

- **The last unresolved occurrence is swapped cleanly.** The rail disappears and the details pane shows the empty state. Done occurrences are still listed; clicking one makes it active again.
- **"Scan options".** The findings and the active occurrence are cleared.

A completed scan that found nothing also leaves nothing active: the results list shows its own empty state (see [the results list](results-list.md)) and the details pane shows "No occurrence selected" and "Select a result after scanning." There is no rail.

### Opening the raw orphan component name

```mermaid
stateDiagram-v2
    [*] --> closed : occurrence shown
    closed --> open : click the disclosure
    open --> closed : click it again
    open --> closed : any redraw of the workspace
```

Clicking "Raw orphan component name" opens it and shows the orphan name in a code box, for example `Table cell/Text/md/Default`. It ends at once. It closes again on a second click, and also whenever the workspace is redrawn for any reason: choosing a replacement, "Confirm swap", "Cancel", "Mark done", Space, a background check that marks something done, or any activation. It is never remembered between occurrences.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides which occurrence is found first, and so which one is active when the scan completes. Has no effect on what the rail or details pane show. | Changing the scope on scan options during a scan has no effect on that scan. |
| Occurrence state | A done occurrence can be active. The rail then reads "Selected item · Done" with "Mark not done", and its row is dimmed. After a rescan the first-found occurrence becomes active even if it was marked done earlier. | Marking the active occurrence done or not done changes the label and button at once; the occurrence stays active. A background check or clean swap answer can mark it done after the fact. |
| Replacement selection | Every activation resets it to the suggested replacement. It does not affect the rail, "Missing variant", or "Context". | Choosing another variant redraws the workspace, closing the "Raw orphan component name" disclosure. |
| Keyboard focus | The rail's buttons and the disclosure can be reached with Tab. Enter presses them. Space does not: while there are findings, Space marks the active occurrence done or not done instead, even with focus on "Next" or on the disclosure. From the canvas, keys do nothing here. | Every redraw replaces the panel's contents, so keyboard focus falls back to the panel itself and Tab starts again from the top. See [keyboard and focus](../cross-cutting/keyboard-and-focus.md). |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Nothing to cancel; becoming active ends at once. The panel does not handle Escape. | The Go to that follows cannot be withdrawn. |
| Another plugin action | Each activation replaces the last; the latest click, Next, or Previous wins. "Scan options" clears the active occurrence. "Rescan" clears it and the first finding of the new scan becomes active. | A clean swap answer arriving after the user has clicked another row makes the occurrence after the swapped one active, overriding the click (see [confirm and apply](../repair/confirm-and-apply.md#cancel-and-interrupt)). |
| Undo or redo | The panel is not told. Undoing a swap does not bring the repaired occurrence back or make it active. See [undo and history](../cross-cutting/undo-and-history.md). | No effect. |
| A request fails | Not applicable. | A failed Go to leaves the occurrence active and writes the error to the status line. A failed swap leaves it active. |
| The plugin is closed or run again | The active occurrence is lost. The next run starts with none until a scan finds something. | Abandoned with the panel. |
| The target changes elsewhere | The rail title, summary, "Missing variant", and "Context" all show what the scan read. A layer renamed, moved, or edited since keeps its old name and path here until the next scan. A deleted layer stays active and listed. | A background check or swap reads the layer fresh, but its answer only marks the occurrence done or not; it never refreshes what the rail and details pane show. |
| The user works on the canvas | Selecting another layer or switching pages does not change the active occurrence; the panel does not listen. The active occurrence and the file's selection can disagree for as long as the user likes. | No effect; the next Go to replaces the file's selection again. |
| Keyboard focus leaves the panel | The active occurrence stays as it is. N, P, and Space go to Figma. | No effect. |

After any of these the workspace either shows the same or a new active occurrence, or shows the empty state. Nothing here changes the file.

## Interactions with other systems

**Figma undo history.** Becoming active adds nothing to Figma's undo history. The Go to that usually follows changes the file's selection and the view, which Figma does not record as undo steps.

**Pages and page loading.** The page shown in the summary line and in "Context" is the page the scan found the layer on. Becoming active does not switch pages; Go to does.

**Containers and nested instances.** The parent context in the summary line is the nearest frame, section, component, component set, or page around the layer; groups are passed over. For a layer directly on a page, or inside only groups, the parent context is the page itself, so the summary line names the page twice ("Badge / ↳ WIP / ↳ WIP"). The "Context" path includes every ancestor, groups among them.

**Hidden and locked layers.** A hidden or locked occurrence is shown like any other; nothing in the rail or details pane says it is hidden or locked.

**Edit permissions.** No interaction. The rail and the two sections only show what the scan read.

**Multiplayer.** A collaborator's rename, move, or deletion is not reflected in the rail or details pane until the next scan.

**Session persistence.** The active occurrence lasts until the next scan, "Scan options", or the end of the plugin session. It is not carried across a rescan: every scan picks its own first finding. See [rescan](../scan/rescan.md).

**Window size and layout.** The rail is part of the results list and as wide as it; the summary line is cut off with an ellipsis, so a narrow results list hides the location first. The rail's buttons wrap onto a second line when they do not fit. In "Missing variant" each row keeps its name, value, and status side by side with the note below, and long names and values wrap. Sizes and the splitter are in [the plugin window](../foundations/plugin-window.md).

## Edge cases

- **The first-found occurrence is not the first in the list.** After a scan the active occurrence is the first one the scan met, in the order the scan walks the file, while the list is sorted by component set name, page, and position. On a page whose first broken instance belongs to a set late in the alphabet, the workspace opens with the list showing its first group and the rail naming an occurrence far below.
- **The canvas does not follow a scan.** After a scan the active occurrence is shown but the canvas has not moved, so the file's selection is whatever it was before the scan.
- **The active occurrence after a rescan may be done.** If the first-found occurrence was marked done earlier in the plugin session, it is active, marked "Selected item · Done", and shows a "Still detected" badge on its row.
- **N during the scan.** The first finding is already active while the loading screen is showing, so the shortcuts work there; see [queue navigation](queue-navigation.md).
- **Every pair is available.** The summary reads "Missing variant", and the "Missing variant" section lists every pair as "Available", with no notes. The occurrence is still broken (its variant is gone); only the values still exist.
- **No values in the orphan name.** An orphan named with a component set and nothing after the slash produces an empty "Missing variant" section and the summary "Missing variant".
- **Several placeholder properties.** Each extra value gets its own "Deleted variant" row; their names are identical, so only the values tell them apart.
- **Positional pairing.** The names on the "Missing variant" rows come from the set's current properties by position and can be wrong; Table cell's `Text/md/Default` is shown as Type=Text, State=md, "Deleted variant"=Default. See [the occurrence model](../foundations/occurrence-model.md#reconstructing-the-missing-properties).
- **The file's name in the path.** "Context" starts with the file's name, which is the same for every occurrence and pushes the useful part of the path to the right.
- **A repaired occurrence cannot be made active again.** After a clean swap the occurrence leaves the list, so there is no row to click until a rescan finds it again.

## Open questions and verification

- The active occurrence after a scan is the first one found, not the first in queue order, and the canvas is not moved to it. Read from the code, not confirmed by hand. Likely surprising: the rail and the top of the list disagree. The requirements ask for a "stable active item while scan continues", which the code meets during a scan but not across a rescan: every scan clears the active occurrence, even when the occurrence that was active is found again. The tested but unused `createQueueState` in `code.js` keeps the previous active occurrence across a rescan; the panel does not use it. Probably a bug.
- For a layer directly on a page, the summary line names the page twice ("{set} / {page} / {page}"), because the page counts as the parent context. Read from the code; the "Badge" occurrence on the reference file's "↳ WIP" page should show it. Likely a bug.
- Every redraw closes the "Raw orphan component name" disclosure, including choosing a replacement. Read from the code, not confirmed by hand.
- Space on a focused rail button or on the disclosure marks the active occurrence done instead of pressing it. Read from the code, not confirmed by hand.
- The rail and details pane are never refreshed from the file between scans; renamed, moved, or deleted layers keep their old names and paths. Read from the code.
- Which occurrence becomes active first on the reference file's "↳ WIP" page depends on the order the scan meets them, which was not checked.
- The empty-state heading "No occurrence selected" is not inside the padded details body, so it may sit flush against the splitter. Not checked visually.
- Whether "Selected item · Done" is announced to screen readers when it changes was not checked; the rail is labeled "Selected item" but is not a live region.

Verified against missing-component-variants commit `96a9abc`
