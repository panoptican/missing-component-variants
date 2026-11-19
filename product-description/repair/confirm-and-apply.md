# Confirm and apply

## Summary

Confirm and apply is how the user repairs one missing variant occurrence: they press "Confirm swap", which arms the swap and names the variant it will use, then press "Apply swap to {variant name}", which swaps the active occurrence to the selected replacement using Figma's own instance swap. The plugin then re-inspects the occurrence and, if it is no longer broken, marks it done, takes it out of the results list, and moves on to the next unresolved occurrence. The controls live in the footer pinned to the bottom of the details pane, below the [replacement picker](replacement-picker.md). It is the only operation in the plugin that changes the file, and the only one that enters Figma's undo history. It repairs one occurrence at a time; there is no bulk swap on `main`.

## The simple case

The user has an occurrence active and the suggested replacement selected, as it is by default. The footer shows one primary button, "Confirm swap". The user presses it. Nothing changes in the file; the button now reads "Apply swap to Size=lg, Type=Badge, Color=Error" (the full name of the selected variant), with a "Cancel" link beside it.

The user presses "Apply swap to …". The instance on the canvas becomes the chosen variant. In the panel, the repaired row disappears from the results list, the next unresolved occurrence becomes active with its own suggestion selected, the canvas moves to it, and the footer reads "Confirm swap" again. The status line says "Applied. Use Cmd+Z to undo." for as long as it takes the canvas to move, then shows the finding count.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> ready
    ready --> armed : Confirm swap (nothing changed)
    armed --> ready : Cancel, another variant, another occurrence (nothing changed)
    armed --> applying : Apply swap to … (swap requested)
    applying --> next : clean result (done, removed, next occurrence active)
    applying --> ready : still detected (swap kept, occurrence stays)
    applying --> ready : failure (nothing changed, message shown)
    next --> ready : Go to the next occurrence
```

### Start

The footer button is "Confirm swap" whenever the active occurrence has a selected replacement, and a disabled "Confirm swap" when it has none. The disabled state cannot actually be reached: every listed occurrence has at least one variant to choose from, so it always has a suggestion (see [the replacement picker](replacement-picker.md)). There is no footer at all when no occurrence is active; the details pane then reads "No occurrence selected" and "Select a result after scanning."

Pressing "Confirm swap" fixes two things: which occurrence and which variant. The armed swap belongs to that pair.

### End at once

The first press arms and ends. Nothing is sent to Figma and nothing is recorded. The button's label becomes "Apply swap to {variant name}", where the name is the variant's full Figma name (all its property values, comma-separated), and "Cancel" appears beside it.

Arming redraws the whole workspace, so the results list jumps back to its top and the details pane scrolls back to the top of the replacement picker. The footer stays in view.

The armed state ends without a swap, again recording nothing, when:

- the user presses **"Cancel"** (the details pane keeps its scroll; the results list jumps to the top);
- the user **chooses a different variant** in the picker (choosing the variant that is already selected keeps it armed);
- **another occurrence becomes active**, by clicking a row, Next, Previous, or the rail's "Go to", even on the same occurrence; all of these also put the selected replacement back to the suggestion;
- a **scan starts** or the user presses **"Scan options"**.

"Mark done", "Mark not done", Space, collapsing groups, and showing or hiding the excluded-instances table leave it armed.

### Become pending

The second press, on "Apply swap to …", asks Figma to swap that occurrence's instance to that variant. From this instant the swap cannot be withdrawn from the panel. The panel forgets the armed state at once but does not redraw, so the button still reads "Apply swap to …" until the answer comes back.

### While pending

Usually a few milliseconds. The panel shows no progress and disables nothing. Pressing the stale "Apply swap to …" again during this time arms a new swap rather than sending a second one; if that happens just before a clean result arrives, the result moves the user to another occurrence and the new armed state no longer applies.

The main thread finds the instance and the variant by id, fresh from the file. If either is gone, it fails without changing anything. Otherwise it swaps, then re-inspects the instance using the rules in [the occurrence model](../foundations/occurrence-model.md#re-inspection).

### Settle

One of three outcomes:

- **Clean result.** The occurrence no longer inspects as a missing variant. It is marked done and removed from the results list, so it no longer appears in its group's row count or "{done}/{total} done". The next unresolved occurrence after it in queue order becomes active, with its suggested replacement selected, and the canvas goes to it. The status line reads "Applied. Use Cmd+Z to undo." until the canvas has moved, which replaces it with "{n} missing variants", where n is the number of occurrences still listed. If there is no unresolved occurrence left, nothing becomes active: the rail disappears, the details pane reads "No occurrence selected", the canvas stays on the repaired instance, and "Applied. Use Cmd+Z to undo." stays on the status line.
- **Still detected.** The swap happened, but the occurrence still inspects as a missing variant. The status line reads "Swap applied, but this occurrence is still detected." The occurrence stays active and in the list, not marked done, with the footer back to "Confirm swap". The swap is still in the file and in Figma's undo history.
- **Failure.** Figma refused, or the instance or variant was gone. The status line reads "Repair failed: {error}", for example "Repair failed: Target node is no longer an instance." or "Repair failed: Replacement variant is no longer available." Nothing in the file changed. The panel is not redrawn, so the button still reads "Apply swap to …" even though it is no longer armed: the next press re-arms (showing the same label), and only the press after that tries again.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | No effect. | No effect. |
| Occurrence state | A done occurrence can be swapped exactly like an unresolved one. After a clean result the next active occurrence is the next unresolved one, skipping done ones. | Marking the occurrence done or not done while armed keeps it armed. A clean result marks it done regardless. |
| Replacement selection | Decides the variant named on the armed button and used by the swap. With no selected replacement the button is disabled. | Choosing a different variant while armed disarms. Choosing a variant after "Apply swap to …" has been pressed does not change the swap already requested. |
| Keyboard focus | Enter on a focused "Confirm swap" or "Apply swap to …" presses it. Space does not: while there are findings, Space marks the active occurrence done or not done instead (see [keyboard and focus](../cross-cutting/keyboard-and-focus.md)). From the canvas, keys do nothing here. | No effect on a swap already requested. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | "Cancel" disarms; nothing changes in the file. The panel does not handle Escape. | Once "Apply swap to …" is pressed there is no cancel. Undo in Figma is the only way back. |
| Another plugin action | Clicking a row, Next, Previous, or the rail's "Go to" disarms and resets the selected replacement to the suggestion. "Scan options" and "Rescan" disarm. | The swap goes ahead. On a clean result the plugin still makes the occurrence after the swapped one active and goes to it on the canvas, overriding whatever the user had just clicked. A rescan started meanwhile will find the occurrence repaired or not, depending on timing. |
| Undo or redo | Undo in Figma does not disarm; the panel is not told. | Cmd+Z after a swap restores the broken instance in the file, but the panel still shows it as done and removed. A rescan finds it again, with "Done" and "Still detected" badges. See [undo and history](../cross-cutting/undo-and-history.md). |
| A request fails | Not applicable. | "Repair failed: {error}" on the status line; the stale "Apply swap to …" label needs two presses to retry. |
| The plugin is closed or run again | The armed state is lost; nothing changed. | If Figma has already applied the swap, it stays applied and undoable; the panel's bookkeeping is lost. |
| The target changes elsewhere | The armed button still names the variant the scan saw. | If the instance was deleted or turned into something other than an instance, the swap fails with "Target node is no longer an instance." If the variant was deleted, "Replacement variant is no longer available." If the instance was already fixed by hand, the swap replaces the hand fix with the selected replacement and reports a clean result. |
| The user works on the canvas | Selecting or navigating elsewhere on the canvas does not disarm. | No effect on the swap. A clean result then moves the canvas to the next occurrence, undoing the user's navigation. |
| Keyboard focus leaves the panel | No effect; the armed state waits. | No effect. |

After every outcome the user is still in the workspace. A disarm or a failure leaves the same occurrence active. A clean result moves them to the next unresolved occurrence, or to "No occurrence selected" when none is left.

> Technical note: on a clean result the plugin picks the next occurrence by position relative to the swapped one, using its own record of which occurrence was swapped, not the active occurrence at the time the answer arrives.

## Interactions with other systems

**Figma undo history.** The swap enters Figma's undo history. The plugin never marks where one of its changes ends and the next begins, so whether each swap is its own undo step, or several swaps undo together, is not known; see [undo and history](../cross-cutting/undo-and-history.md). The plugin adds no undo of its own; its only guidance is the "Applied. Use Cmd+Z to undo." message, which is usually replaced within moments. See [undo and history](../cross-cutting/undo-and-history.md).

**Pages and page loading.** The swap works on any page, since every page was loaded at opening. After a clean result, Go to may switch the current page to reach the next occurrence.

**Containers and nested instances.** Only the occurrence's own instance is swapped. Nested instances inside it are whatever the new variant contains. Figma's instance swap keeps overrides it can match by layer name and structure; the plugin promises no more than that (the details pane says "Figma's instance-swap behavior is used to preserve overrides. Repair applies to this occurrence only.").

**Hidden and locked layers.** The plugin does not check whether the instance is hidden or locked before swapping. Not confirmed: whether Figma's swap applies to a locked instance (Figma's plugin API generally ignores layer locks).

**Edit permissions.** Not determined: what a user without edit access sees when pressing "Apply swap to …".

**Multiplayer.** A swap is an ordinary edit that collaborators see. A collaborator's change to the instance or variant before the press is read fresh by the main thread (see the target-changes row above).

**Session persistence.** The done mark a clean result sets lasts for the plugin session. The swap itself is in the file and persists like any edit.

**Window size and layout.** The footer is pinned to the bottom of the details pane, so "Confirm swap" stays visible however long the replacement picker is. A long variant name makes the armed button wide; it is not truncated by the plugin.

## Edge cases

- **Swapping a done occurrence.** Allowed. The result is the same as for an unresolved one.
- **The last unresolved occurrence.** After its clean result nothing is active and the canvas stays on it. Done occurrences remain in the list; clicking one makes it active again.
- **Swapping to the same broken shape.** Choosing a variant that leaves the instance still detected gives the "still detected" outcome; the swap is still in the file.
- **Double-pressing "Apply swap to …".** The first press swaps; the second re-arms. It never swaps twice.
- **Clean result when the next occurrence is in a collapsed group.** The next occurrence becomes active and the canvas goes to it, but its row stays hidden in the collapsed group and the list is scrolled to the top. The rail shows it.
- **Arming, then scrolling the picker, then pressing "Apply swap to …".** The swap uses the armed variant, which is still the selected replacement. Scrolling does not change the selection.

## Open questions and verification

- "Applied. Use Cmd+Z to undo." is replaced by the finding count as soon as the plugin's own Go to on the next occurrence succeeds, so the undo guidance may only flash. Likely a bug; it is the plugin's only undo affordance.
- After a clean result the canvas moves to the next occurrence immediately, so the user does not see the result of the swap they just made unless they go back. Possibly a product call.
- After a failure the button keeps the "Apply swap to …" label without being armed, so retrying takes two presses. Likely a bug.
- Arming redraws the workspace and resets both panes' scroll. Not confirmed by hand.
- If the user clicks another row while a swap is pending, a clean result overrides their choice. Not confirmed by hand.
- Repaired occurrences leave the list, so group headers' "{done}/{total} done" never counts them. Possibly a product call: progress through a group is not visible after repairs.
- Whether each swap is its own undo step was not checked. The plugin never commits undo steps itself, and Figma's plugin documentation suggests plugin changes are grouped until it does, so one Cmd+Z might undo several swaps.
- Whether Cmd+Z reaches Figma while the panel has keyboard focus was not checked.
- Whether a locked instance can be swapped was not checked.

Verified against missing-component-variants commit `96a9abc`
