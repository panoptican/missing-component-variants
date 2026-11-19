# The scan options screen

## Summary

Scan options is the first screen of the plugin. It asks what to scan (the layers in the file's selection, the current page, or a chosen set of pages) and starts the scan. It appears after the file's pages have loaded and is reached again from the workspace with the top-bar button "Scan options". The screen is titled "Missing component variants" and carries one line saying what the plugin looks for: "This scans for instances whose component exists but selected variant is missing." The top bar, and with it the status line, is hidden on this screen. The screen changes nothing in the file.

## The simple case

The user runs the plugin. For a moment the panel shows a spinner titled "Loading file" with the line "Preparing pages before scan options appear." Then scan options appears in a 560×440 panel, with three scope cards side by side: "Selection" (showing how many layers were selected, for example "3 selected"), "Current page" ("Scan the active page"), and "Whole file" ("Choose pages before scanning"). If anything was selected when the plugin opened, "Selection" is already chosen; otherwise "Current page" is.

The user leaves the choice as it is, or clicks another card. Choosing "Whole file" makes the panel taller (560×760) and shows a page checklist below the cards, with every page ticked, a count such as "70/70 pages selected", and "Select all" and "Deselect all" buttons. The footer, which stays at the bottom while the checklist scrolls, shows a one-line summary on the left and "Start scan" on the right.

The user presses "Start scan". The panel grows to 1040×760 and, as soon as the main thread begins, switches to the loading screen. From there the scan is described in [running a scan](running-a-scan.md).

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : plugin run
    loading --> choosing : pages loaded
    choosing --> choosing : choose a scope card, tick pages (nothing recorded)
    choosing --> choosing : Start scan with no pages ticked (message on hidden status line)
    choosing --> starting : Start scan
    starting --> scanning : main thread begins (loading screen)
    starting --> choosing : scan setup fails (message on hidden status line)
    scanning --> [*] : see running a scan
```

### Start

Two things begin this screen: opening the plugin, and pressing "Scan options" in the workspace.

On opening, the panel first shows the loading screen ("Loading file") while Figma loads every page of the file. Only then does scan options appear. At that instant the plugin reads three things and keeps them for the whole plugin session: how many layers are selected on the current page, which page is current, and the list of the file's pages, in file order. The default scope is decided from the selection count: "Selection" if it is above zero, "Current page" otherwise. Every page in the checklist starts ticked. The panel is sized to 560×440.

On returning from the workspace with "Scan options", the screen comes back with the scope and page ticks the user last had, and the same selection count as when the plugin opened, however the file's selection has changed since. See [rescan](rescan.md) for what "Scan options" clears and what it keeps.

### End at once

Everything on this screen except "Start scan" ends at once and records nothing in the file:

- **Clicking a scope card** outlines it, updates the footer summary, and resizes the panel: 560×760 for "Whole file", 560×440 for the other two. Any size the user had dragged the panel to is replaced. The "Selection" card is disabled, and cannot be chosen, when the selection count read at opening was zero.
- **Ticking or unticking a page** changes which pages a whole-file scan covers. The count above the list ("12/70 pages selected") and the footer summary ("12 pages selected") do not change when a single box is ticked or unticked; they catch up only when the screen is redrawn, for example by choosing a scope card or pressing "Select all".
- **"Select all"** ticks every page; **"Deselect all"** unticks every page. Both redraw the checklist, so the counts are right afterwards.
- **"Start scan" with "Whole file" chosen and no pages ticked** does nothing visible. The plugin writes "Choose at least one page." to the status line, but the status line is hidden on this screen, so the user sees no response to the press.

The footer summary reads "{n} selected node" or "{n} selected nodes" for "Selection", "Ready to scan the current page" for "Current page", and "{n} page" or "{n} pages selected" for "Whole file".

### Become pending

Pressing "Start scan" with a valid choice sends the scope to the main thread and resizes the panel to 1040×760 straight away. From this instant the scope and the page list for this scan are fixed. What each scope means is decided by the main thread when it receives the request, not when the screen was drawn:

- "Selection" scans the layers selected on the current page at that moment, which may differ from the count on the card.
- "Current page" scans the page that is current at that moment.
- "Whole file" scans the ticked pages that still exist, in file order.

The scope and pages are also remembered for [Rescan](rescan.md).

### While pending

Between the press and the loading screen, the panel shows scan options at the larger 1040×760 size. On a small file this lasts too briefly to notice. On a large file it can last noticeably longer, because before reporting that the scan has begun the main thread first indexes every component set in the whole file, whatever the scope. During this gap every control on the screen still works. Pressing "Start scan" again starts a second scan alongside the first; see [Open questions](#open-questions-and-verification).

> Technical note: the main thread builds its index of component sets by searching every page, then posts "scan started". The panel switches to the loading screen only when that message arrives.

### Settle

When the main thread reports that the scan has begun, the panel switches to the loading screen ("Loading instances") and the scan proceeds as described in [running a scan](running-a-scan.md). Scan options has done its job; the next screen the user sees is the workspace, or scan options again if the scan fails.

If the scan fails before it begins (the main thread reports an error), the plugin writes "Scan failed: {error}" to the status line and shows scan options again. Because the status line is hidden on this screen, the user sees the panel return to scan options at 1040×760 with no explanation.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides the roots of the scan, the footer summary, and the panel size. "Selection" is disabled when nothing was selected at opening. "Whole file" shows the page checklist. | Clicking another card after "Start scan" has no effect on the scan already requested. The new choice is what [Rescan](rescan.md) and the next "Start scan" use. |
| Occurrence state | No effect on this screen. Done state from earlier in the plugin session survives a return to scan options and applies to any occurrence the next scan finds again; see [done state](../results/done-state.md). | No effect. |
| Replacement selection | No effect. | No effect. |
| Keyboard focus | On a scope card or button, Space and Enter press it; the plugin's N, P, and Space shortcuts are inactive because there are no results. On a page checkbox, Space ticks or unticks it, with the same stale count as a click. On the canvas, keystrokes go to Figma. | No effect on the scan already requested. |

The scope is the only modifier that changes anything here, and it is read when "Start scan" is pressed, not when the card is clicked.

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | There is no cancel control on this screen. The panel does not handle Escape. | No Cancel button is visible; the scan goes ahead. See [running a scan](running-a-scan.md#cancel-and-interrupt). |
| Another plugin action | Choosing another card or ticking pages just changes the choice. | Pressing "Start scan" again starts a second scan without stopping the first. Choosing another card does not affect the scan already requested. |
| Undo or redo | No effect. The screen changes nothing in the file, so there is nothing of the plugin's to undo. | No effect. |
| A request fails | If Figma cannot load the file's pages at opening, the panel stays on "Loading file" with no message (see [Open questions](#open-questions-and-verification)). | The panel returns to scan options at 1040×760; the error is written to the hidden status line, so the user sees no reason. |
| The plugin is closed or run again | The scope and page ticks are lost. Nothing was written to the file. Running the plugin again reads the selection, current page, and page list afresh. | The scan is abandoned. Nothing was written to the file. |
| The target changes elsewhere | The page list is not refreshed. A page added after opening cannot be chosen; a page renamed keeps its old name in the list; a ticked page that has since been deleted is skipped without comment. | Not determined from the code: what happens if a page being scanned is deleted while the scan is running. |
| The user works on the canvas | Changing the file's selection does not update the "Selection" card's count or its disabled state, but "Selection" scans whatever is selected when "Start scan" is pressed. Switching pages changes what "Current page" and "Selection" mean at that press. | Changes made after the press do not affect this scan's roots, which were fixed at the press. |
| Keyboard focus leaves the panel | Keystrokes go to Figma. Nothing on this screen responds to keys without focus. | No effect. |

After any of these the user is either still on scan options, with their choices kept, or on the loading screen of a scan that is running. Nothing on this screen leaves partial work in the file.

## Interactions with other systems

**Figma undo history.** Scan options adds nothing to Figma's undo history. Starting a scan changes no layers and does not change the file's selection.

**Pages and page loading.** The plugin loads every page of the file before scan options appears, whatever scope will be chosen, so the "Loading file" screen lasts longer on large files. The page checklist lists every page in file order, including pages used as dividers (the reference file has several named "---"). Page names are shown as written, though leading spaces collapse in the panel's text.

**Containers and nested instances.** "Selection" can include frames, groups, sections, components, component sets, and instances. If it also includes a layer that cannot hold other layers (a text layer, a rectangle, a vector), the whole scan fails, and the failure is invisible when nothing had been found yet; see [running a scan](running-a-scan.md). What is scanned inside each, and the rule that the scan never looks inside an instance, are in [running a scan](running-a-scan.md#start).

**Hidden and locked layers.** The scope cards do not consider whether layers are hidden or locked. How the scan treats them is in [running a scan](running-a-scan.md#interactions-with-other-systems).

**Edit permissions.** Not determined: whether a user with view-only access can run the plugin at all. Scan options itself only reads the file.

**Multiplayer.** The page list and the selection count are snapshots from when the plugin opened. Pages a collaborator adds, renames, or deletes afterwards are not reflected until the plugin is run again.

**Session persistence.** The chosen scope and the page ticks last for the plugin session: "Scan options" brings them back. They are not saved, so the next run starts from the defaults.

**Window size and layout.** The panel is 560×440, or 560×760 while "Whole file" is chosen, and these sizes are applied every time a scope card is clicked, replacing any size the user dragged to. The resize grip works on this screen within the limits in [the plugin window](../foundations/plugin-window.md). With many pages the checklist scrolls and the footer with "Start scan" stays in view.

## Edge cases

- **Nothing selected at opening.** "Selection" is disabled for the whole plugin session, even after the user selects layers on the canvas. The only way to scan a selection is to close and run the plugin again.
- **Something selected at opening, nothing selected at the press.** "Selection" is still chosen and enabled. The scan runs with no roots, finds nothing, and the workspace shows "No high-confidence missing variants found."
- **The selection count counts layers, not instances.** "3 selected" means three layers of any kind.
- **A selection on another page.** The scan uses the selection of whichever page is current at the press, which may not be the page whose selection was counted.
- **Opening with something selected when the intent is to scan the page.** "Selection" is the default whenever anything is selected, so the user must choose "Current page" explicitly.
- **A file with one page.** "Whole file" and "Current page" scan the same page.
- **Unticking every page one by one.** The count still reads the old number, and "Start scan" silently does nothing.

## Open questions and verification

- The validation message "Choose at least one page." and the failure message "Scan failed: …" are written to the status line while it is hidden, so neither is ever seen. Likely a bug: the press appears to do nothing, or the panel appears to reset for no reason.
- The page count and footer summary go stale when single checkboxes are ticked or unticked. Likely a bug.
- Pressing "Start scan" twice before the loading screen appears starts two scans whose progress and results arrive in the same panel. Not confirmed by hand. The panel does not tell the two apart; this may be worth treating as a bug.
- The selection count and the "Selection" card's disabled state are never refreshed after opening. This may be intended (the requirements describe the launch state only) but surprises a user who selects something after opening the plugin.
- If loading the file's pages fails at opening, nothing catches the error and the panel would stay on "Loading file". Not confirmed by hand.
- Whether Figma does anything with Escape while the panel has focus was not checked.
- Whether a view-only user can run the plugin was not checked.

Verified against missing-component-variants commit `96a9abc`
