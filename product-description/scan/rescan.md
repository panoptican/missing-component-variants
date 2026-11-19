# Rescan

## Summary

Rescan is how the user scans again from the workspace. Two top-bar buttons lead there: "Rescan", which runs a new scan straight away with the scope and pages last chosen on scan options, and "Scan options", which drops the results and returns to [scan options](scan-options.md) so the user can choose again. Either way, the new scan replaces the results list. Done state carries over from earlier scans in the plugin session, and occurrences that were done and are found again carry a "Still detected" badge. This document owns what each button resets and what each keeps; the scan itself is described in [running a scan](running-a-scan.md).

## The simple case

The user has worked through part of a scan: repaired a few occurrences, fixed one by hand on the canvas, and marked a few done without fixing them. They press "Rescan". The panel jumps back to 1040×760, shows the loading screen, and then the workspace again. The repaired occurrences and the one fixed by hand are gone, because the new scan no longer finds them. The occurrences marked done but not fixed are still listed, dimmed, with "Done" and "Still detected" badges. Groups the user had collapsed are still collapsed. A different occurrence may now be active: the first one the new scan found, not the one the user was on.

If the scope was "Selection" and the user had clicked any row or pressed Next or Previous, the result is different and almost certainly not what they meant; see [The selection after Go to](#the-selection-after-go-to).

## The interaction, event by event

```mermaid
stateDiagram-v2
    state "Workspace" as workspace
    state "Rescan requested (workspace still live)" as requested
    state "Loading screen" as loading
    state "Scan options" as options
    [*] --> workspace
    workspace --> requested : Rescan (1040×760)
    requested --> loading : scan begins (list, active, armed cleared)
    loading --> workspace : complete (done kept, Still detected)
    loading --> options : fails, nothing found
    workspace --> options : Scan options (list and collapsed groups cleared)
    options --> requested : Start scan
```

### Start

"Scan options" is in the top bar whenever the workspace is shown. "Rescan" is there, as the primary button, only when the last scan completed or was canceled, including a scan that found nothing. After a scan that failed with some findings, the workspace shows "Scan options" and "Collapse all" but no "Rescan"; the user has to go back through "Scan options" and press "Start scan". Neither button is visible during a scan, because the top bar is hidden on the loading screen.

Pressing "Rescan" reads the scope and the page ticks the panel holds, which are the ones last chosen on scan options. The user cannot change the scope without going back to scan options. What the scope means is decided by the main thread from the file at the press, exactly as for "Start scan": "Selection" is whatever is selected on the current page at that moment, "Current page" is whichever page is current, and "Whole file" is the ticked pages that still exist.

### End at once

**"Scan options"** ends at once. It clears the results list, the excluded instances, the active occurrence, the selected replacement, an armed swap, every collapsed group and subgroup, and the excluded-instances table's open state, then shows scan options with the scope and page ticks the user last had. The panel is not resized: it stays at the workspace's size until a scope card is clicked. Done state, the splitter position, and the scope are kept. Nothing is sent to Figma and nothing changes in the file.

"Rescan" never ends at once; it always starts a scan.

### Become pending

Pressing "Rescan" sets the panel to 1040×760, replacing any size the user had dragged to, and asks the main thread to scan. Until the main thread reports that the scan has begun, nothing else changes: the workspace stays up with the old results, at the new size, and every control in it still works.

When the scan begins, the panel clears the old results, the excluded instances, the active occurrence, the selected replacement, an armed swap, subgroup collapse, and the excluded-instances table's open state, and switches to the loading screen. It does not clear done state or collapsed groups.

### While pending

Before the loading screen appears, the user is on a live workspace. On a small file this gap is too short to notice. On a large file it lasts while the main thread indexes every component set in the file. Anything done in the gap happens normally: clicking a row runs Go to, an armed swap can still be applied, and a second "Rescan" starts a second scan alongside the first (see [running a scan](running-a-scan.md#edge-cases)). Whatever the gap changed in the panel (the active occurrence, an armed swap, expanded subgroups) is cleared when the scan begins; done marks set in the gap are kept.

From the loading screen on, the rescan is a scan like any other; see [running a scan](running-a-scan.md#while-pending).

### Settle

The rescan settles as described in [running a scan](running-a-scan.md#settle): complete, empty, or failed. On completion the new list replaces the old one entirely, and:

- **Kept from before the rescan**: done state for every occurrence, by layer id; collapsed groups, by component set name; the splitter position; the scope and page ticks.
- **Reset by the rescan**: the results list and excluded instances; the active occurrence, which becomes the first occurrence the new scan found (not the one the user was on, even if it is still listed, and even if the new active one is done); the selected replacement, which becomes the new active occurrence's suggestion; any armed swap; subgroup collapse, so subgroups the user had expanded are collapsed again; the excluded-instances table, which is closed.
- **Reset by "Scan options" as well**: collapsed groups.

**"Still detected".** Every occurrence that was done before the rescan and is found again shows a "Still detected" badge beside its "Done" badge. It means the user marked it done, or a swap or a background check marked it done, but it is still broken. The commonest cause after a swap is Cmd+Z: undoing a swap restores the broken instance, which the panel still has as done; see [undo and history](../cross-cutting/undo-and-history.md). The badge is worked out when the scan completes and stays until the next scan: marking the occurrence not done leaves "Still detected" showing without "Done", and marking it done again shows both. Occurrences no longer found (repaired, fixed by hand, or deleted) disappear from the list, but their done marks are still held, so if one reappears in a later scan, it reappears as done and still detected. See [done state](../results/done-state.md).

Collapsed groups are matched by name, so a group the user collapsed stays collapsed even when the new active occurrence is inside it. The rail then shows an occurrence whose row is hidden.

If the rescan fails before the scan has begun (an error while setting up), the panel stays on the workspace with the old results, now without "Rescan", and the status line reads "Scan failed: {error}". If it fails after it has begun, the outcome is the same as for any scan: scan options when nothing had been found, otherwise a partial, unsorted workspace without "Rescan".

### The selection after Go to

Go to replaces the file's selection with the one occurrence it navigates to. Clicking a row, the rail's "Go to", Next, Previous, and the plugin's own move to the next occurrence after a clean swap all run Go to. So once the user has navigated even once, the file's selection is a single instance, and a rescan with the "Selection" scope scans only that instance:

- After clicking a row, Next, or Previous, the new list holds at most that one occurrence, if it is still broken.
- After a clean swap, the plugin has already gone to the next occurrence, so the new list holds that one.
- After the last clean swap, with nothing left to go to, the selection is still the instance just repaired; the rescan finds nothing and the list reads "No high-confidence missing variants found."

Every other occurrence from the original selection disappears from the list. Their done marks are kept. The same happens with "Scan options" followed by "Start scan", where the "Selection" card still shows the count read when the plugin opened. To rescan the original selection, the user has to reselect it on the canvas first. This is almost certainly a bug; see [Open questions](#open-questions-and-verification).

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | "Rescan" reuses the scope and pages last chosen on scan options; it cannot be changed from the workspace. "Selection" scans the file's selection at the press, which after any Go to is one instance. "Current page" scans whichever page is current at the press. "Scan options" keeps the scope for the next "Start scan". | Changing the file's selection or current page after the press has no effect on the rescan's roots. |
| Occurrence state | Done state carries over through both buttons. Occurrences done before the rescan and found again show "Done" and "Still detected". The new active occurrence can be a done one. | Done marks set in the gap before the loading screen, by Space or "Mark done" or a background check answer, are kept and show "Still detected" after completion. |
| Replacement selection | Cleared by both buttons. After the rescan the new active occurrence's suggestion is selected; any other variant the user had chosen is forgotten. | In the gap before the loading screen, choosing a variant works but is cleared when the scan begins. |
| Keyboard focus | Enter on a focused "Rescan" or "Scan options" presses it. Space does not: while there are findings, Space marks the active occurrence done or not done instead. With no findings (an empty result), Space presses the focused button. From the canvas, no key rescans. | The pressed button is replaced by the loading screen, so focus is left on the panel's background; N, P, and Space work there as described in [running a scan](running-a-scan.md#while-pending). |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Neither button asks for confirmation, and there is nothing to cancel before the press. The panel does not handle Escape. | A rescan cannot be canceled: the Cancel button is in the hidden top bar. "Scan options" is visible only in the gap before the loading screen; pressing it there clears the results, but the rescan still runs and its results then replace scan options with the loading screen and the workspace. |
| Another plugin action | Every workspace control works up to the press. An armed swap is disarmed by either button: at once by "Scan options", when the scan begins for "Rescan". | In the gap before the loading screen, everything still works and is then cleared, except done marks. A second "Rescan" starts a second scan. Earlier requests still in flight (a background check, a swap) are applied when they arrive, to the new list. |
| Undo or redo | Undoing a swap on the canvas restores the broken instance; the next rescan finds it again as done and "Still detected". Rescan itself has no undo step. | Undo during the rescan changes the file under it; the scan sees each candidate as it is when it reaches it. |
| A request fails | Not applicable to "Scan options". | A setup failure leaves the old results up, without "Rescan", and writes "Scan failed: {error}". A failure during the scan behaves as in [running a scan](running-a-scan.md#settle); either way "Rescan" is then missing until a scan completes. |
| The plugin is closed or run again | Done state, collapsed groups, and the scope are lost. Running the plugin again starts from scan options with the defaults. | The rescan is abandoned; nothing was written to the file. |
| The target changes elsewhere | Rescan is the way to catch up with changes made since the last scan: deleted, fixed, and newly broken instances, renamed or restored component sets. | Each candidate is read when the scan reaches it; see [running a scan](running-a-scan.md#cancel-and-interrupt). |
| The user works on the canvas | Changing the file's selection changes what a "Selection" rescan covers; switching pages changes what a "Current page" rescan covers. Go to, run by the plugin itself, has the same effect; see [The selection after Go to](#the-selection-after-go-to). | No effect on the rescan's roots once pressed. |
| Keyboard focus leaves the panel | No effect; the buttons wait. | No effect on the rescan. N, P, and Space go to Figma instead of the loading screen. |

After any of these the user ends on the workspace with the new results (or the old ones, after a setup failure) or on scan options. Done state is intact in every case except closing the plugin.

## Interactions with other systems

**Figma undo history.** Neither button adds to the history. A rescan is the only way the panel learns that a swap was undone: the occurrence comes back, marked done and "Still detected". See [undo and history](../cross-cutting/undo-and-history.md).

**Pages and page loading.** Rescan does not reload pages or refresh the page list read when the plugin opened. A "Whole file" rescan covers the ticked pages that still exist; a page added since the plugin opened cannot be scanned until the plugin is run again.

**Containers and nested instances.** A rescan follows the same rules as any scan; see [running a scan](running-a-scan.md#interactions-with-other-systems). Repairing an instance does not make the instances nested inside it scannable.

**Hidden and locked layers.** As for any scan.

**Edit permissions.** Rescan only reads. Not determined: whether a view-only user can run the plugin at all.

**Multiplayer.** A rescan picks up collaborators' edits since the last scan. Done marks are this user's, in this plugin session only; a collaborator running the plugin has their own.

**Session persistence.** Done state and the scope survive both buttons; collapsed groups survive "Rescan" and not "Scan options". Nothing survives closing the plugin. See [the operation model](../foundations/operation-model.md#what-lasts-for-a-plugin-session).

**Window size and layout.** "Rescan" sets the panel to 1040×760 every time, discarding any size the user dragged to. "Scan options" leaves the size alone until a scope card is clicked. The splitter position survives both. See [the plugin window](../foundations/plugin-window.md).

## Edge cases

- **Rescan straight after a scan, without navigating.** The file's selection is still the original one, so a "Selection" rescan covers the same layers. The active occurrence is the first found again, which is usually the same one.
- **Rescan after an empty result.** "Rescan" is shown and works; the user can fix the file and try again.
- **Rescan after every occurrence was repaired.** The list reads "No high-confidence missing variants found." with "Scan options", "Rescan", and "Collapse all" in the top bar, unless the scope was "Selection", in which case the rescan scanned only the last repaired instance (with the same result here, for a different reason).
- **Applying an armed swap in the gap.** "Apply swap to …" pressed after "Rescan" but before the loading screen swaps as usual. Its answer may arrive after the scan has begun; a clean result then draws the workspace over the loading screen and runs Go to, until the next progress report.
- **A background check answer after the rescan begins.** It marks its occurrence done by layer id, whether or not the new scan lists it.
- **"Scan options" during a pending background check or swap.** The answer, when it arrives, redraws the workspace in place of scan options, with an empty list and "No occurrence selected", and no top bar. Read from the code; it takes a press within a few milliseconds of the request to reach.
- **A "Current page" rescan after switching pages on the canvas.** It scans the page now current, and the old page's occurrences disappear from the list.

## Open questions and verification

- Go to replaces the file's selection with the one occurrence it navigates to (`code.js` lines 828 and 830), and "Selection" reads the file's selection when the scan starts (`code.js` line 208). A "Selection" rescan after any navigation therefore scans one instance. Almost certainly a bug: the requirements describe Rescan as refreshing the current findings. Not confirmed by hand.
- The active occurrence is not kept across a rescan: it is cleared when the scan begins (`ui.html` line 988) and becomes the first occurrence the new scan finds. The project's own queue model, `createQueueState` in `code.js`, keeps the previous active occurrence when it is still listed, and the test "queue state preserves checked nodes by id after rescan" asserts it, but the panel does not use that model. Likely a bug.
- The new active occurrence can be a done one, so Next and Previous start from an occurrence the user had set aside. Read from the code.
- "Still detected" stays on an occurrence after it is marked not done, until the next scan. Possibly intended; the requirements only say a done occurrence found again should be flagged.
- Collapsed groups survive a rescan but subgroup collapse does not, so a group the user had opened and a subgroup inside it they had expanded come back as an open group with every subgroup collapsed. Possibly a product call.
- A collapsed group can hide the new active occurrence's row. Read from the code; not confirmed by hand.
- "Rescan" is missing after a failed scan (`ui.html` line 1159), so retrying takes "Scan options" and "Start scan". Possibly intended.
- "Rescan" resizes the panel to 1040×760 every time (`ui.html` line 1888). Possibly a product call; the user's chosen size is lost on every rescan.
- The gap between pressing "Rescan" and the loading screen leaves the old workspace live; nothing in it shows that a rescan has been requested. Not measured on a large file.
- A redraw of the workspace over scan options after "Scan options", caused by a late answer, was read from the code, not confirmed by hand.

Verified against missing-component-variants commit `96a9abc`
