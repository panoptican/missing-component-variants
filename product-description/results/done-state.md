# Done state

## Summary

Done state is the plugin's checklist: a per-occurrence flag, for this plugin session only, meaning "I'm finished with this one for now". The user sets and clears it on the active occurrence with the rail's "Mark done" and "Mark not done" buttons or with Space; the plugin also sets it on its own after a clean swap and after a background check that finds the occurrence no longer broken. A done row is dimmed and carries a "Done" badge, group and subgroup headers count done rows, and Next and Previous skip them. Done is kept by layer id across "Scan options" and "Rescan", and a later scan that finds a done occurrence again adds a "Still detected" badge. Done is not the same as fixed: marking an occurrence done changes nothing in the file, and a done occurrence may still be broken.

## The simple case

The user is working through the Badge group. The active occurrence is one they have decided to leave as it is. They press "Mark done" in the selected-item rail (or press Space). The row dims and shows a "Done" badge after its name, the rail's label reads "Selected item · Done", the button now reads "Mark not done" and is filled in the brand color, and the Badge header changes from "0/3 done" to "1/3 done". The occurrence stays active; nothing moves on the canvas.

The user presses N. The plugin moves to the next occurrence that is not done, passing over any done ones. Later the user presses "Rescan". The occurrence they marked done is still broken, so it is found again: its row is dimmed, with both "Done" and "Still detected" badges, and Next still skips it.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> unresolved : found by a scan
    unresolved --> done : Mark done, Space
    done --> unresolved : Mark not done, Space
    unresolved --> done : background check on Next finds it no longer broken
    done --> done : background check on Next (stays done)
    unresolved --> repaired : clean swap (done, removed from the list)
    done --> repaired : clean swap
    done --> doneStillDetected : a later scan finds it again
    doneStillDetected --> stillDetected : Mark not done, Space ("Still detected" stays)
    stillDetected --> doneStillDetected : Mark done, Space
    stillDetected --> unresolved : a later scan finds it again
    repaired --> doneStillDetected : undone in Figma, then found by a later scan
```

### Start

Done state changes in four ways, two by the user and two by the plugin.

- **"Mark done"** in the selected-item rail, when the active occurrence is not done.
- **Space**, which toggles done on the active occurrence. It works from anywhere in the workspace while the panel has keyboard focus, as long as the scan has found at least one occurrence and focus is not in a text field, a checkbox, or another form control. It acts on the active occurrence, not on whatever row or button has focus.
- **A clean result** from a swap marks the swapped occurrence done; see [confirm and apply](../repair/confirm-and-apply.md#settle).
- **A background check** on Next marks the occurrence Next is leaving done when it no longer looks like a missing variant; see [queue navigation](queue-navigation.md).

And it is cleared in two ways, both by the user:

- **"Mark not done"** in the rail, which is the same button, relabeled, when the active occurrence is done.
- **Space** again.

Nothing else clears it. There is no row checkbox (the requirements describe one; the plugin has none), no "mark all" control, and no way to set or clear done on an occurrence that is not active. To change a row's done state the user first makes it active, by clicking it or by navigating to it.

Space overrides what Space would normally do in the panel. The plugin takes the keypress before the browser can treat it as a press of the focused button, so with focus on "Go to", "Collapse all", a result row, or a variant row, Space marks the active occurrence done or not done and does not press the button. Enter still presses the focused button.

> Technical note: the panel calls `preventDefault` on the Space keydown. In the Chromium engine Figma Desktop uses, a button is pressed by Space only when its keydown default runs, so the focused button should not fire. The redraw that follows also replaces every button in the top bar and the workspace, so the focused button is gone before the key is released. This was read from the code, not confirmed in Figma Desktop.

### End at once

"Mark done", "Mark not done", and Space end at once. The flag is flipped in the panel and the workspace is redrawn; nothing is sent to Figma, nothing changes in the file or the file's selection, and nothing enters Figma's undo history. The occurrence stays active: marking done does not move to the next occurrence. The selected replacement is kept, and an armed swap stays armed.

What the redraw shows for a done occurrence:

- **The row** is dimmed to 62% opacity as a whole (title, badges, page and parent line, chips, and the active row's blue left edge and background), and a gray "Done" badge appears after the layer name.
- **The rail's label** reads "Selected item · Done" instead of "Selected item".
- **The rail's done button** reads "Mark not done" with its check icon, filled in the brand color with light text. When the occurrence is not done it reads "Mark done" in the ordinary button style.
- **The group header** count, "{done}/{total} done", and the **subgroup header** count, "{done}/{total}" (without the word "done"), go up by one. Unmarking brings them down again.

For an occurrence that is not done, all of this reverses: full opacity, no "Done" badge, "Selected item", "Mark done". A "Still detected" badge is not removed by unmarking; see [Still detected](#still-detected).

The redraw scrolls the results list back to its top and the details pane back to its top, and it closes the "Raw orphan component name" disclosure if it was open. Keyboard focus is lost with the button that had it; see [keyboard and focus](../cross-cutting/keyboard-and-focus.md).

When nothing is active (after the last unresolved occurrence has been repaired), Space does nothing at all: the panel still takes the keypress, so a focused button is not pressed either, but there is no occurrence to toggle and nothing is redrawn. The rail, and with it "Mark done", is not shown.

### Become pending

Marking done by hand never becomes pending. The two automatic routes are the settle step of other operations:

- After **"Apply swap to …"**, the panel waits for Figma to swap and re-inspect. Nothing about done state is decided until the answer arrives.
- After **Next**, the panel moves on at once and waits for the background check of the occurrence it left. Previous asks for no check.

### While pending

During either wait the user can mark and unmark done freely, on any occurrence that becomes active. Neither answer is held back by what the user did meanwhile.

### Settle

- **A clean swap result** marks the swapped occurrence done and removes its row from the results list. Because the row is gone, the group and subgroup counts lose it from both sides: a group of 3 with 1 done reads "1/2 done" after a clean swap of a different row, not "2/3 done". Repaired occurrences are never counted as done. The occurrence's done flag is kept, which matters only if a later scan finds it again (after Cmd+Z, for example).
- **A background check that finds the occurrence no longer broken** (its layer was deleted, swapped to a valid variant by hand, turned into something other than an instance, or now classified as anything other than a listed missing variant) marks it done, keeps its row in the list, dimmed with a "Done" badge, and redraws the workspace, which scrolls the results list to the top a second time just after Next already did. A check that finds the occurrence still broken changes nothing. The check never clears done.

The background check applies its answer whatever the user has done since. If the user marked the occurrence not done while the check was in flight, the answer marks it done again. More commonly, an occurrence the user has unmarked is re-marked done the next time Next leaves it, as long as it is no longer broken: an occurrence that has been fixed cannot be kept as not done while the user moves through the queue with Next.

### Still detected

"Still detected" is an amber badge, shown after the "Done" badge. A scan sets it on every occurrence it finds that was done at the moment the scan found it, and clears it on every occurrence that was not. It is not updated in between scans. So:

- An occurrence marked done by hand that is still broken shows both "Done" and "Still detected" after the next scan or rescan. This is the case the badge is for: the requirements ask the plugin to "keep it checked but indicate that it is still detected so the user can reconsider".
- An occurrence that was repaired by a clean swap, then restored with Cmd+Z, shows both badges when a later scan finds it again.
- Unmarking an occurrence that shows "Still detected" removes the "Done" badge but leaves "Still detected" until the next scan, so the row then reads "Still detected" alone on a row that is not done.
- Marking done an occurrence after a scan does not add "Still detected"; only the next scan does.

> Technical note: `applyDoneState` in the panel copies the done flag into `stillDetected` as each finding arrives during a scan and again when the scan completes. `createQueueState` in `code.js` models the same rule (done and "still detected" carried by id across a rescan, with the active occurrence kept if it is found again) and is tested, but the panel does not call it; it keeps its own copy of the logic. The two differ in one respect: `createQueueState` drops done flags for occurrences the rescan did not find, while the panel keeps every flag for the plugin session.

### Done lasts for the plugin session

Done state is kept by layer id for the whole plugin session. "Scan options" clears the findings but not done state, and so does "Rescan", in any scope. A scan that finds an occurrence whose id is done shows it done (and "Still detected"), whatever scope the earlier mark was made in. Occurrences outside the new scan's scope are not listed, but their done flags are kept and come back with them if a later scan finds them. Closing the plugin loses everything; see [what lasts for a plugin session](../foundations/operation-model.md#what-lasts-for-a-plugin-session).

### Next and Previous

Next and Previous move to the next or previous occurrence in queue order that is not done, wrapping around at the ends. With every occurrence done, they leave the active occurrence where it is and redraw the list scrolled to the top. Details are in [queue navigation](queue-navigation.md). A done occurrence can still be made active by clicking its row, and from there it can be unmarked, swapped, or left.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | No effect on marking. Done state is kept across scopes: a rescan in a different scope shows done (and "Still detected") on any occurrence found again. | Changing the scope on scan options does not touch done state. |
| Occurrence state | Decides what the toggle does: an unresolved occurrence becomes done, a done one becomes unresolved. "Still detected" does not change what the toggle does and is not cleared by it. | A background check or clean swap answer marks the occurrence done even if the user has just unmarked it. |
| Replacement selection | No effect. Marking done keeps the selected replacement and an armed swap. | No effect. |
| Keyboard focus | On any button in the panel, Space toggles done on the active occurrence instead of pressing the button; Enter presses the button. On a page checkbox, which exists only on scan options where there are no findings, Space ticks the box. On the canvas, Space goes to Figma. | No effect on what is pending. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Marking done is not undoable by a cancel; pressing "Mark not done" or Space again is the way back. The panel does not handle Escape. | A background check or swap that will mark an occurrence done cannot be withdrawn. |
| Another plugin action | Marking done does not stop or disarm anything. Clicking a row, Next, or Previous afterwards moves on with the mark kept; "Scan options" and "Rescan" keep it too. | Both proceed. A background check answer arriving after the user has moved on marks the occurrence it checked, not the active one. |
| Undo or redo | Cmd+Z does not undo a done mark, which is not in Figma's undo history. | Cmd+Z after a clean swap restores the broken instance in the file, but the panel still has it as done and removed. A rescan finds it with "Done" and "Still detected". See [undo and history](../cross-cutting/undo-and-history.md). |
| A request fails | Marking by hand cannot fail. | A failed swap marks nothing. A background check that hits an error sends no answer, so nothing is marked; the panel shows nothing. |
| The plugin is closed or run again | All done state is lost. The next run starts with every occurrence unresolved and no "Still detected" badges. | Abandoned with the rest of the plugin session. |
| The target changes elsewhere | The done mark stays on the layer id. A done occurrence deleted from the file stays listed and done until the next scan, which does not find it. A layer restored by undoing its deletion keeps its id and its done mark. A copy of an instance has a new id and starts unresolved. | The background check reads the layer fresh, so an occurrence fixed or deleted elsewhere is marked done when Next leaves it. See [file changes during a session](../cross-cutting/file-changes-during-a-session.md). |
| The user works on the canvas | No effect. Done state has nothing to do with the file's selection or the current page. | No effect. |
| Keyboard focus leaves the panel | Space goes to Figma (where holding it pans the canvas) and does not toggle done. "Mark done" can still be clicked; the click gives the panel focus. | No effect. |

After any of these the user is still in the workspace with the same done marks, except that an automatic answer may have added one, and closing the plugin loses them all.

## Interactions with other systems

**Figma undo history.** Done state is the panel's own and never enters Figma's undo history. Undoing a swap does not unmark the occurrence; see [undo and history](../cross-cutting/undo-and-history.md).

**Pages and page loading.** Done state does not depend on pages. Marking done does not run Go to, so it never switches the current page.

**Containers and nested instances.** Each occurrence is marked separately. Marking done does not affect other occurrences in the same frame or in the same group.

**Hidden and locked layers.** No interaction. A hidden or locked occurrence is marked done like any other.

**Edit permissions.** Marking done changes nothing in the file, so it works the same for a user who cannot edit, if such a user can run the plugin at all (not determined).

**Multiplayer.** Done state is private to one user's plugin session. A collaborator running the plugin on the same file sees nothing of it. A collaborator who fixes or deletes an occurrence makes the background check mark it done when the user's Next leaves it.

**Session persistence.** Done state lasts for the plugin session and survives "Scan options" and "Rescan". It is not saved to the file or to Figma's client storage. The requirements ask for exactly this in v1.

**Window size and layout.** The rail, with "Mark done", is pinned to the top of the results list while it scrolls. The "Done" and "Still detected" badges sit after the layer name and do not wrap; in a narrow results list the row title is squeezed first.

## Edge cases

- **Marking done does not advance.** The user must press N or click another row. Marking done and then pressing N moves on and also runs a background check on the occurrence just marked, which can only confirm it as done.
- **Marking done on the last unresolved occurrence.** Everything is done. Next and Previous then stay where they are; group headers read "{total}/{total} done". Groups do not collapse on their own.
- **Space on the loading screen.** The shortcuts are live as soon as one finding has arrived. Space during a scan marks the first-found occurrence done and draws the workspace in place of the loading screen, with no top bar, until the next progress message brings the loading screen back. When the scan completes, that occurrence shows "Done" and also "Still detected", because it was done when the scan's final list arrived. See [running a scan](../scan/running-a-scan.md).
- **Holding Space.** Key repeat toggles done on every repeat, so the final state depends on how long the key was held. Shift+Space toggles too; the panel does not check modifier keys.
- **Space on a focused result row.** Toggles the active occurrence, which may not be the focused row. Enter on the focused row makes that row active instead.
- **Space on a focused variant row or the "Raw orphan component name" disclosure.** Toggles done instead of choosing the variant or opening the disclosure. Enter works for both.
- **An occurrence marked done by the background check after the layer was deleted.** It stays in the list, dimmed. Clicking it makes it active, and Go to reports "Node no longer exists." on the status line.
- **One unresolved occurrence and Next.** Next comes back to the same occurrence and checks it; if it has been fixed by hand, the active occurrence itself becomes done.
- **The status line's count includes done occurrences.** "{n} missing variants" counts every listed occurrence, done or not. It leaves out only repaired ones.
- **Collapsed groups.** Marking done the active occurrence while its group is collapsed updates the header count and the rail; the hidden row is dimmed when the group is expanded.

## Open questions and verification

- Whether a focused button is still pressed by Space was read from the code (`preventDefault` on keydown, then a redraw that replaces the button), not confirmed in Figma Desktop. ui.html:1069–1072.
- Where keyboard focus goes after the redraw that follows "Mark done" or Space was not checked. Every redraw replaces the focused element, so keyboard users likely lose their place each time.
- "Still detected" is set only by a scan and is never cleared by "Mark not done", so a row can read "Still detected" without "Done" until the next scan. Possibly a bug: the badge's meaning ("you marked this done, but it is still broken") no longer holds. ui.html:1922–1926, ui.html:1540.
- Space pressed during a scan draws the workspace over the loading screen (the toggle redraws the workspace directly instead of going through the screen choice) and leaves the first-found occurrence with "Done" and "Still detected" after its first scan. Likely a bug. ui.html:1054–1072, ui.html:1964–1969, ui.html:1913–1926.
- A background check marks an occurrence done even if the user unmarked it while the check was pending, and every later Next from a fixed occurrence re-marks it. Probably intended for fixed occurrences, but it means the user's "Mark not done" is not final. ui.html:1987–1994.
- A background check that throws (for example, if reading the layer fails) sends no answer, so the occurrence is silently left unmarked and its entry in the panel's list of pending checks is never cleared. ui.html:1987, code.js:850–871.
- Repaired occurrences are removed from the list, so group and subgroup counts never include them; after a few repairs a group's "{done}/{total} done" no longer shows progress through the group. Possibly a product call.
- Subgroup headers show "{done}/{total}" while group headers show "{done}/{total} done". Read from the code (ui.html:1504, ui.html:1520); possibly an inconsistency rather than a choice.
- The requirements describe a done checkbox on every row; the plugin has none, and done can be changed only on the active occurrence. A difference from the stated intent.
- Key repeat and Shift+Space toggling done were read from the code, not confirmed by hand.
- `groupProgressLine` in the panel (ui.html:1339) builds "{total} occurrences in {set}, {done} done" but is never shown. Dead code.
- `createQueueState` (code.js:770) is tested but unused by the panel, so its test is not evidence of the panel's behavior.

Verified against missing-component-variants commit `96a9abc`
