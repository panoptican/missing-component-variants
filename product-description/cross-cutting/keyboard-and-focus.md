# Keyboard and focus

## Summary

The plugin has three keyboard shortcuts: N moves to the next unresolved occurrence, P to the previous one, and Space marks the active occurrence done or not done. Everything else is reached with Tab and pressed with Enter, as ordinary buttons. The shortcuts work only while the panel has keyboard focus, only once there are findings, and never while focus is on a page checkbox. Almost every press in the workspace redraws it, and a redraw throws away whatever had focus, so a keyboard user starts again from the top of the panel after nearly every action. This document collects the rules; each feature document says what the keys do on its own screen.

## The simple case

The user runs a scan, clicks once inside the panel, and presses N. The next unresolved occurrence becomes active and the canvas moves to it. They press Space to mark it done, and N again to move on. These three keys are enough to work through the queue. To swap, they need the mouse or a long run of Tab presses to reach "Confirm swap", then Enter, then the same run of Tab presses again to reach "Apply swap to …", because arming redraws the panel and focus is lost.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> ignored : key pressed
    [*] --> handled : N, P, or Space with findings, focus not on a form control
    ignored --> [*] : key does what it normally does (Enter, Tab, Space on a checkbox)
    handled --> redrawn : Next, Previous, or toggle done (default action prevented)
    redrawn --> [*] : focus back on the page body
```

### Start

A keydown anywhere in the panel's document. The panel checks, in this order:

1. Is focus on a form control (a text input, text area, select, checkbox, or editable text)? If so, the key is left alone. The only form controls in the panel are the page checkboxes on scan options.
2. Are there any findings? If not, the key is left alone. This covers the loading screen before the first finding, scan options (which clears findings), and a scan that found nothing.
3. Is the key N or P (either case), or the Space bar? If so, it is a shortcut.

Modifier keys are not looked at. Shift+N, Cmd+N, and Ctrl+N all count as N if they reach the panel; Shift+Space counts as Space. Holding a key down repeats it, and each repeat is a separate press.

### End at once

- **N** does what "Next" does: asks for a background check of the occurrence being left, makes the next unresolved occurrence active, and goes to it. With nothing active, N does nothing at all. See [queue navigation](../results/queue-navigation.md).
- **P** does what "Previous" does, with no background check. With nothing active (which happens only when every listed occurrence is done) it finds nowhere to go but still redraws the workspace.
- **Space** does what "Mark done" or "Mark not done" does for the active occurrence. With nothing active it does nothing. See [done state](../results/done-state.md).

For all three the panel cancels the key's normal action. In particular, Space never presses the focused button, never toggles the "Raw orphan component name" disclosure, and never scrolls the results list: whenever there are findings, Space means "toggle done" wherever focus is in the panel.

### Become pending

N and P send Go to (and N the background check) as described in [the operation model](../foundations/operation-model.md#become-pending). Space sends nothing.

### While pending

The panel stays live. Pressing N five times quickly sends five Go to requests and five background checks.

### Settle

Each shortcut redraws the workspace, which resets the results list's scroll to the top and moves focus to the page body.

## The shortcuts on each screen

**Loading screen, before any finding.** Inactive. The only focusable control is the resize grip.

**Loading screen, after the first finding.** Active, although nothing of the results is visible. Findings arrive in the order found, not in queue order, so N and P move through that order, and the first one found is already active. Each shortcut moves the canvas mid-scan and draws the workspace in place of the loading screen, with the top bar still hidden, until the next progress message brings the loading screen back. See [running a scan](../scan/running-a-scan.md).

**Scan options.** Inactive, because returning to scan options clears the findings. Space and Enter press the focused scope card or button, and Space ticks or unticks a focused page checkbox.

**Workspace.** Active everywhere in the panel, because the workspace has no form controls. "Scan options" makes them inactive again.

## Tab order

The order follows the panel's layout, top to bottom and left to right. Disabled buttons and collapsed contents are skipped.

- **Scan options:** "Selection" (skipped when disabled), "Current page", "Whole file"; with "Whole file", "Select all", "Deselect all", and each page checkbox in file order; "Start scan"; the resize grip.
- **Loading screen:** the resize grip only.
- **Workspace:** the top bar ("Scan options", "Rescan" when present, "Collapse all"); the selected-item rail ("Go to", "Mark done" or "Mark not done", "Previous", "Next"); then each group in turn: its header, then its rows, or its subgroup headers each followed by its rows when expanded; "Show" or "Hide" in the excluded-instances footer; the panel splitter; each row of the variant table; "Raw orphan component name"; "Confirm swap" or "Apply swap to …" and "Cancel"; the resize grip.

The status line is not focusable. Every row in every expanded group lies between the rail and the details pane, so reaching the replacement picker or the swap button from the top can take dozens of presses. Where focus goes after Tab on the resize grip, whether back to the top of the panel or out into Figma, was not checked.

## Enter and the buttons

Every control in the panel is a native button, apart from the page checkboxes and the "Raw orphan component name" disclosure. Rows, group and subgroup headers, and variant table rows are buttons too. Enter presses whichever has focus, exactly like a click. Enter on the disclosure opens or closes it. The panel adds no Enter behavior of its own, as the requirements ask ("Avoid ambiguous Enter-key behavior").

Enter on the resize grip or the panel splitter does nothing. Both are buttons that can be focused, and both are highlighted when focused, but neither responds to Enter, Space (which toggles done instead), or the arrow keys. They can only be dragged; see [the plugin window](../foundations/plugin-window.md).

## Where focus goes

The workspace and the top bar are rebuilt from scratch on every redraw, so the control that had focus is removed and focus falls back to the page body. Nearly every action in the workspace redraws: clicking or pressing Enter on a row, the rail's four buttons, a group or subgroup header, "Collapse all", "Show", "Hide", a variant row, "Confirm swap", "Cancel", and the three shortcuts. So do answers that arrive later: a clean or still-detected swap result, and a background check that marks something done, which can take focus away a moment after the user has moved it. "Apply swap to …" itself does not redraw until its answer arrives. A Go to answer does not redraw.

Nothing ever puts focus back on a control. The shortcuts keep working with focus on the body, so N, P, and Space are unaffected; everything else must be reached again with Tab.

> Technical note: the panel contains a function that would scroll the active row into view and focus it, but nothing calls it.

## Focus styling

A focused button or the disclosure shows a 2-pixel outline in Figma's brand color, 2 pixels outside its edge, when the browser decides focus should be visible (after keyboard use, not after a click). The panel splitter also turns blue when focused, and the resize grip's corner mark darkens. Page checkboxes use the browser's default focus ring.

## Screen readers

- The status line is a polite live region, so its messages are announced when they change, but only while the top bar is shown. On scan options and the loading screen it is hidden and nothing on it is announced.
- The loading screen is a polite live region marked busy for as long as it is shown. Because it is rebuilt on every progress message and never stops being busy, progress may never be announced.
- Group and subgroup headers report whether they are expanded.
- Rows are buttons whose name is their whole text: title, "Done" and "Still detected" badges, page and context, and chips. Which row is active is shown only by color and not reported.
- The selected-item rail is a labeled region, "Selected item".
- The variant table's radio marks are hidden from screen readers, and which variant is selected is not reported.
- The resize grip is labeled "Drag to resize" and the splitter "Resize panels".

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | No effect on the keys. Scan options is the only screen with form controls, and it never has findings. | No effect. |
| Occurrence state | N and P skip done occurrences and wrap around; with every occurrence done they stay put. Space flips the active occurrence between done and unresolved. | A background check answer can mark an occurrence done after N has moved on, redrawing the panel and dropping focus. |
| Replacement selection | No effect on the shortcuts. N and P reset the selected replacement to the suggestion and disarm an armed swap, like any change of active occurrence. Space leaves both alone. | No effect. |
| Keyboard focus | On a button in the panel: the shortcuts work, Enter presses the button, Space toggles done. On a page checkbox: the shortcuts are off and Space ticks it. On the Figma canvas: keys go to Figma. | Moving focus has no effect on what is already pending. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | The panel does not handle Escape. Whether Figma does anything with it while the panel has focus was not checked. | No key withdraws a pending request. |
| Another plugin action | A shortcut is an ordinary plugin action and starts at once. | Repeated N or P presses each send their own requests; the canvas follows each in turn. |
| Undo or redo | The panel does not handle Cmd+Z or Shift+Cmd+Z. Whether they reach Figma while the panel has focus was not checked. See [undo and history](undo-and-history.md). | No effect. |
| A request fails | A failed Go to after N or P writes the error to the status line; the active occurrence has already changed. | Same. |
| The plugin is closed or run again | Focus returns to Figma. | Pending requests are abandoned. |
| The target changes elsewhere | No effect on the keys; N and P act on the scan-time list. See [file changes during a session](file-changes-during-a-session.md). | No effect. |
| The user works on the canvas | Clicking the canvas moves keyboard focus to Figma. | No effect. |
| Keyboard focus leaves the panel | N, P, and Space go to Figma and do what Figma does with them (for example, P picks the pen tool and holding Space pans the canvas). The plugin does not see them. | No effect. |

## Interactions with other systems

**Figma undo history.** The shortcuts change nothing in the file. N and P cause Go to, which Figma does not record.

**Pages and page loading.** N and P switch pages through Go to whenever the next occurrence is on another page.

**Containers and nested instances.** No interaction.

**Hidden and locked layers.** No interaction.

**Edit permissions.** No interaction; the shortcuts never edit the file.

**Multiplayer.** No interaction.

**Session persistence.** Done state set with Space lasts for the plugin session like any other. Focus is not remembered.

**Window size and layout.** The grip and splitter cannot be operated from the keyboard. When a focused row is scrolled into view by Tab it may land under the sticky selected-item rail.

## Edge cases

- **Space on a focused "Confirm swap".** Marks the occurrence done instead of arming. Enter arms.
- **Space after the last clean result.** Nothing is active, so Space does nothing, and it still does not press the focused button.
- **N with nothing active.** Does nothing at all, while P redraws the workspace and so drops focus.
- **A key held down.** Repeats, sending a Go to and a background check per repeat for N.
- **Shortcuts during a scan.** Mark occurrences done and move the canvas before the user has seen the results.
- **Focus after Enter on "Confirm swap".** Lost, so a second Enter does nothing until the user tabs back to "Apply swap to …".

## Open questions and verification

- Focus is lost on every redraw and never restored, which makes the workspace very slow to use from the keyboard and breaks the two-press swap. Likely a bug; the requirements ask for an explicit "Go to" control "for clarity and keyboard accessibility". Not confirmed by hand where the next Tab lands after focus is lost.
- The shortcuts work on the loading screen once findings arrive, and draw the workspace over it mid-scan. Likely a bug.
- Space overrides the native press of every button while there are findings. Possibly a product call, but it means no button can be pressed with Space.
- Whether Cmd+N, Cmd+P, Ctrl+N, or Shift+N reach the panel, or are taken by Figma or the system first, was not checked. If they reach it, they act as N and P.
- Whether Escape, Cmd+Z, and Shift+Cmd+Z do anything in Figma while the panel has focus was not checked.
- Whether Go to moves keyboard focus out of the panel was not checked; repeated N presses suggest it does not.
- The loading screen's live region is never announced as finished. Not checked with a screen reader.
- Whether a row focused with Tab can end up hidden under the sticky selected-item rail was not checked.
- Where focus goes after Tab on the last control in the panel was not checked.
- Neither drag handle responds to the keyboard. An accessibility gap; see [the plugin window](../foundations/plugin-window.md#open-questions-and-verification).

Verified against missing-component-variants commit `96a9abc`
