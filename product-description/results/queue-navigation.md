# Queue navigation

## Summary

Queue navigation is how the user moves from one missing variant occurrence to another and brings each one into view on the canvas. Four controls do it: clicking a row in the results list, the rail's "Go to", and "Next" and "Previous" (also the N and P keys). Each makes an occurrence active in the panel at once and then asks Figma to Go to it: switch to its page, select it, and zoom to the frame, section, or component around it. Next and Previous move through the queue in queue order, skip done occurrences, and wrap around at the ends. Next also asks for a background check of the occurrence it leaves and marks that occurrence done if it is no longer broken. Navigation changes the canvas's current page, the file's selection, and the view, but never the file's content.

## The simple case

The user has just finished a scan, with the first occurrence active. They press N. The next unresolved occurrence in the list becomes active: its row gets the blue edge, the rail names it, the details pane describes it with its own suggested replacement selected, and the canvas switches to its page, selects it, and zooms to the frame it sits in. The status line reads "55 missing variants". Meanwhile, out of sight, the plugin re-inspects the occurrence the user just left; if they had fixed it by hand, its row is dimmed and marked "Done".

The user presses N again and again. At the end of the list Next wraps around to the first unresolved occurrence. P goes the other way. Clicking any row, done or not, makes it active and goes to it in the same way. The rail's "Go to" goes back to the active occurrence after the user has wandered off on the canvas.

## The interaction, event by event

### Moving to an occurrence

```mermaid
stateDiagram-v2
    [*] --> active
    active --> active : click a row, Go to, Next, Previous (new active shown at once)
    active --> going : Go to requested
    going --> active : canvas moved ("{n} missing variants")
    going --> active : failed ("Node no longer exists." or Figma's error)
    active --> active : Next or Previous with every occurrence done (nothing moves)
```

#### Start

Each control fixes, at the press, which occurrence will become active:

- **Clicking a row**: that row's occurrence, unresolved or done, including the one already active.
- **The rail's "Go to"**: the active occurrence itself.
- **Next** (the rail's "Next", or N): starting from the active occurrence's position in the list, the first unresolved occurrence after it, wrapping from the bottom of the list to the top. Next also remembers the occurrence it is leaving, for the background check.
- **Previous** (the rail's "Previous", or P): the first unresolved occurrence before it, wrapping from the top to the bottom.

Next and Previous count the active occurrence itself last, so when it is the only unresolved occurrence they land on it again. They go by the list as it stands, not by what is visible: rows inside collapsed groups and subgroups are reached like any other.

N and P work while the panel has keyboard focus, there is at least one finding, and focus is not in a text field, checkbox, or other form control. The panel ignores modifier keys: Shift+N is N, and Cmd+N or Ctrl+N would be N if Figma lets them through. They are matched by the character typed, not the key's position, so on a keyboard layout where the key does not type an N or P (Option+N on a Mac types a dead key, for example), it does nothing. Holding N down repeats Next as fast as the keyboard repeats.

#### End at once

Everything in the panel happens at once, before Figma has done anything:

- The chosen occurrence becomes active (see [the selected item](selected-item.md)).
- Its suggested replacement becomes the selected replacement, discarding any other choice, even when the occurrence was already active (clicking the active row, or the rail's "Go to").
- An armed swap is disarmed, again even when the occurrence was already active. See [confirm and apply](../repair/confirm-and-apply.md).
- The workspace is redrawn. The results list jumps back to its top and the details pane to its top.

The list is never scrolled to the new active row, and a collapsed group or subgroup that holds it is not expanded. After Next, the highlighted row may be far below the top of the list or hidden inside a collapsed group; only the rail, which sticks to the top of the list, shows which occurrence is active.

**When every occurrence is done**, Next and Previous find nothing to move to. The active occurrence stays where it is, the selected replacement and any armed swap are left alone, and no Go to is sent. The workspace is still redrawn, so the results list jumps to its top. Next still asks for a background check of the active occurrence.

**When nothing is active** (after the last unresolved occurrence was swapped cleanly), there is no rail, so only the keys are left. N does nothing at all. P finds nothing unresolved and only redraws the list at its top.

#### Become pending

Except when every occurrence is done, each control sends one Go to request for the new active occurrence; Next also sends a background check (below). Go to is pending until the main thread answers, usually a few milliseconds.

The main thread looks the instance up by its id, fresh from the file, and then:

1. **Switches the current page** to the page the instance is on, if it is not already current.
2. **Selects the instance**, replacing the file's selection with this one layer.
3. **Scrolls and zooms the view** to fit the nearest frame, section, or component that contains the instance, looking upward from the instance and stopping below the page. Groups, component sets, and other containers are passed over. When there is no such container, because the instance sits directly on the page or only inside groups, the view fits the instance itself.

The zoom target is the innermost such container, which can be a small layout frame rather than the screen or artboard. On the reference file's "↳ WIP" page, the first occurrence in queue order is a "Badge" instance sitting directly on the page, so Go to fits the view to the badge itself, a close zoom on a small layer. The 52 Table cell occurrences sit inside frames named "Column", so Go to fits a single column of the table rather than the whole table.

> Technical note: the zoom target is worked out separately from the parent context shown on rows and in the rail. The parent context also counts component sets and pages, so an instance directly on a page shows the page as its parent context while Go to zooms to the instance.

#### While pending

The panel is fully usable and already shows the new active occurrence; only the canvas lags. Pressing Next again before the canvas has moved sends another Go to and another background check, and the canvas follows each request in turn, ending on the last.

#### Settle

- **Success.** The canvas shows the instance, selected. The status line is rewritten to "{n} missing variant" or "{n} missing variants", where n is the number of occurrences in the list, done or not. Whatever the status line said before ("Applied. Use Cmd+Z to undo.", an earlier error) is replaced.
- **The instance no longer exists.** The status line reads "Node no longer exists." The canvas does not move. The occurrence stays active and unresolved in the list.
- **Figma reports an error**, for example while switching pages. The status line shows Figma's message as it is, without a prefix. The canvas may have switched pages before the error.

Neither outcome changes the active occurrence, its done state, or anything else in the panel.

### The background check

```mermaid
stateDiagram-v2
    [*] --> sent : Next leaves an occurrence
    sent --> unchanged : still a missing variant
    sent --> done : no longer a missing variant, or deleted
    unchanged --> [*]
    done --> [*] : row dimmed, "Done" badge
```

#### Start

Only Next asks for a background check, and it asks about the occurrence that was active when Next was pressed, the one being left. Previous does not, clicking a row does not, and the rail's "Go to" does not. Next asks even when it has nowhere to move, in which case the occurrence checked is the one that stays active.

#### End at once

Never; the check always waits for the main thread.

#### Become pending

The main thread looks the layer up fresh and re-inspects it with the same rules as a scan (see [the occurrence model](../foundations/occurrence-model.md#re-inspection)).

#### While pending

Nothing is shown. The user is already looking at the next occurrence.

#### Settle

- **No longer a missing variant.** The layer was deleted, is no longer an instance (for example, it was detached), or now inspects as healthy or as anything other than a repairable missing variant (for example, it was swapped by hand). The occurrence is marked done, and the workspace is redrawn with its row dimmed and showing "Done", the results list back at its top. This happens even if the user marked it not done in the meantime.
- **Still a missing variant.** Nothing happens. The occurrence stays unresolved, so Next and Previous will come back to it.

The check only ever marks done; it never marks an occurrence not done and never updates its name, path, or reconstructed properties.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides which occurrences are in the queue and so where Next and Previous can go. Go to can switch to any page, whatever the scope. | No effect. |
| Occurrence state | Next and Previous skip done occurrences and land only on unresolved ones. Clicking a row and "Go to" work on done occurrences too. With every occurrence done, Next and Previous do not move. | Marking an occurrence done or not done while a Go to is pending has no effect on it. A background check can mark the occurrence just left done after the user has moved on. |
| Replacement selection | Discarded: every activation resets it to the new active occurrence's suggestion, including clicking the active row and the rail's "Go to". Not reset when Next or Previous cannot move. | Choosing a variant before the Go to settles is kept; the Go to answer does not touch it. |
| Keyboard focus | With focus in the panel, N and P work from anywhere except a form control, including when a button has focus. Enter on a focused row or rail button presses it. Space on a focused row or button marks the active occurrence done or not done instead of pressing it. With focus on the canvas, N and P go to Figma. | Each activation redraws the panel, so focus falls back to the panel itself; N and P keep working, but Tab starts again from the top. See [keyboard and focus](../cross-cutting/keyboard-and-focus.md). |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Nothing to cancel; the panel part ends at once. The panel does not handle Escape. | A Go to or background check cannot be withdrawn. |
| Another plugin action | Each press makes its own occurrence active; the latest wins in the panel. | Every request is carried out in turn, so the canvas ends on the last occurrence asked for. A background check answer still marks its occurrence done after later navigation. A clean swap answer arriving after a row click makes the occurrence after the swapped one active and goes to it, overriding the click (see [confirm and apply](../repair/confirm-and-apply.md#cancel-and-interrupt)). "Scan options" or "Rescan" pressed just after Next can be followed by the background check's answer, which redraws the workspace over scan options or the loading screen if it marks the occurrence done. |
| Undo or redo | Go to is not an undo step, so Cmd+Z does not undo the page switch, selection, or zoom; it undoes the last change to the file. The panel is not told. | No effect on the request. A background check after an undo sees the file as restored. See [undo and history](../cross-cutting/undo-and-history.md). |
| A request fails | Not applicable. | A failed Go to writes "Node no longer exists." or Figma's error to the status line; the occurrence stays active and unresolved. A background check that fails gives no answer at all, and nothing is shown. |
| The plugin is closed or run again | The queue and its position are lost. | Pending requests are abandoned. A page switch, selection, or zoom already made stays. |
| The target changes elsewhere | The list still shows the occurrence. Go to finds the layer by id wherever it is now, so a moved instance is still reached, on its new page. | A deleted instance gives "Node no longer exists.". The background check of a deleted, detached, or hand-fixed instance marks it done. See [file changes during a session](../cross-cutting/file-changes-during-a-session.md). |
| The user works on the canvas | The plugin does not notice. The next Go to replaces the file's selection, switches the current page back, and moves the view, discarding the user's own navigation. | The Go to answer overrides whatever the user did on the canvas in the meantime. |
| Keyboard focus leaves the panel | N and P go to Figma, not the plugin. The user must click the panel before the keys work again. | No effect on pending requests. |

After any of these the user is in the workspace with some occurrence active (or none, after the last clean swap), and the canvas is wherever the last successful Go to put it. Nothing in the file's content changes.

## Interactions with other systems

**Figma undo history.** Navigation adds nothing to Figma's undo history. The page switch, the file's selection, and the view are not recorded as undo steps, so Cmd+Z after navigating undoes the last edit to the file, not the navigation.

**Pages and page loading.** Every page was loaded when the plugin opened, so Go to switches pages without waiting for one to load. Go to switches the current page whenever the occurrence is on another page, which also changes what "Current page" and "Selection" would scan on [Rescan](../scan/rescan.md).

**Containers and nested instances.** Go to zooms to the innermost frame, section, or component around the instance, passing over groups and component sets, or to the instance when there is none. Occurrences are never nested inside other instances, so Go to never has to reach inside one. An instance inside a main component is reached like any other; the zoom fits that component.

**Hidden and locked layers.** Go to does not check whether the instance or its containers are hidden or locked, and selects and zooms regardless. Not confirmed: what the canvas shows when the selected instance is hidden.

**Edit permissions.** Navigation changes only the current page, the file's selection, and the view, which every user of the file can change. The background check only reads. Not confirmed with a view-only user.

**Multiplayer.** Collaborators see the user's selection move as Go to selects each instance. A collaborator's deletion or move of an occurrence is found only when Go to or the background check reads it.

**Session persistence.** The queue order, the active occurrence, and done state from background checks last for the plugin session. The canvas position after the last Go to is Figma's and stays after the plugin closes.

**Window size and layout.** Every activation scrolls the results list to its top, whatever the panel's size. The rail stays pinned at the top of the list, so its "Previous" and "Next" are always in view. The rail's buttons wrap when the results list is narrow. Sizes and limits are in [the plugin window](../foundations/plugin-window.md).

## Edge cases

- **N, P, and Space on the loading screen.** The keys work as soon as the first finding of a scan has arrived, while the loading screen is still showing. Next and Previous then move through findings in the order found, not queue order, send Go to and background checks while the scan runs, and redraw the workspace in place of the loading screen until the next progress update brings the loading screen back. The status line is not changed by a Go to during a scan. See [running a scan](../scan/running-a-scan.md).
- **One unresolved occurrence, and it is active.** Next and Previous make it active again: Go to runs on it again, its selected replacement is reset, and any armed swap is disarmed. Next's background check runs on it; if it was fixed by hand it is marked done while still active.
- **Clicking the active row.** Goes to it again and resets its replacement and armed swap, like the rail's "Go to".
- **A deleted occurrence.** Clicking it, "Go to", and Previous leave it active with "Node no longer exists." on the status line. Only pressing Next from it marks it done, through the background check.
- **Previous never cleans up.** An occurrence fixed by hand and then left with Previous or a row click stays unresolved until Next leaves it or a rescan.
- **The active occurrence is done.** Next and Previous move from its position to the nearest unresolved occurrence in that direction, as usual.
- **Active row in a collapsed group.** Next can make an occurrence active whose row is hidden in a collapsed group or subgroup. The group stays collapsed; the rail shows the occurrence.
- **A failed scan with findings.** If the workspace is shown after a scan failed partway, a successful Go to leaves "Scan failed: …" on the status line instead of the count.
- **A small instance directly on a page.** Go to zooms in until the instance fills the view, which can be a very close zoom.

## Open questions and verification

- The list jumps to the top on every activation and the new active row is never scrolled into view, nor is its collapsed group expanded. The panel contains code for both (scrolling the active row to the middle of the list and focusing it, expanding its group and subgroup) and for a "return to active" button, but none of it is ever used and the button is never drawn. Likely a bug, or unfinished work: with long lists the user loses their place on every Next.
- Every activation resets the selected replacement to the suggestion and disarms an armed swap, including clicking the already-active row and the rail's "Go to". A user who chose another variant, wandered off on the canvas, and pressed "Go to" to come back loses their choice. Possibly a bug.
- The `moveQueue` and `createQueueState` functions in `code.js` are tested in `tests/core.test.js` but unused; the panel has its own copy of the movement logic. The two agree on skipping and wrapping, but when every occurrence is done `moveQueue` returns the active occurrence (which would navigate to it) while the panel does not navigate. The tests therefore do not cover what runs.
- Go to zooms to the instance itself when no frame, section, or component contains it. Other descriptions of Go to in this set say it zooms to the container "not to the instance itself"; the code zooms to the instance in this case. The requirements ask to "select and zoom to the target node"; the code zooms to its innermost container otherwise. Confirmed for the "Badge" on "↳ WIP" and the Table cells in "Column" frames through the plugin's logic on the reference file, not watched in the panel.
- The zoom target is the innermost container, which can be a narrow layout frame (one table column) rather than a meaningful screen. Possibly a product call.
- The background check is asked for only by Next. The requirements describe it for Next only, so this is intended, but Previous and row clicks never clean up hand-fixed occurrences.
- A background check whose answer arrives after "Scan options" or "Rescan" redraws the workspace over scan options or the loading screen. Read from the code; the window is a few milliseconds. Not confirmed by hand.
- Pressing N or P on the loading screen draws the workspace in place of the loading screen until the next progress update. Read from the code, not confirmed by hand. Likely a bug.
- If re-inspection throws an error during a background check, the main thread sends no answer, and the panel never hears back. Read from the code; no case that triggers it was found.
- The shortcuts ignore modifier keys. Whether Figma lets Cmd+N, Cmd+P, Ctrl+N, or Ctrl+P reach the panel was not checked; if it does, Cmd+P moves to the previous occurrence. Option+N and Option+P on a Mac type other characters and do nothing. On non-Latin keyboard layouts N and P may not work at all. Not checked.
- What the canvas shows when Go to selects a hidden or locked instance was not checked.

Verified against missing-component-variants commit `96a9abc`
