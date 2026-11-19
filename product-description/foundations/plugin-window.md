# The plugin window

## Summary

The plugin window is the panel's frame: the three screens it can show, the sizes Figma gives it, the top bar across the workspace, and the two drag handles the user can use to reshape it, the resize grip in the bottom-right corner and the panel splitter between the results list and the details pane. This document owns every size and limit; other documents link here instead of restating them. The panel follows Figma's light or dark theme, using Figma's own colors.

## The simple case

The plugin opens as a small 560×440 panel showing "Loading file", then scan options. When the user starts a scan the panel grows to 1040×760, shows the loading screen, and then the workspace: a top bar, the results list on the left taking 42% of the width, a thin splitter, and the details pane on the right. The user can drag the grip at the bottom-right corner to make the panel bigger or smaller, and drag the splitter to give either pane more room. Both changes last until the plugin resizes itself again (the panel size) or until the plugin is closed (the splitter).

## Screens

Exactly one screen is shown at a time:

| Screen | Shown when | Top bar |
| --- | --- | --- |
| Loading screen | From opening until the page list arrives ("Loading file", "Preparing pages before scan options appear."); for the whole of every scan ("Loading instances" with a progress line) | Hidden |
| Scan options | After loading; after "Scan options"; after a scan fails with nothing found | Hidden |
| Workspace | After a scan completes or is canceled, even with nothing found; after a scan fails with some findings already received | Shown |

The loading screen is a spinner with a title and one line of detail, centered in the panel and announced as busy to screen readers. Because the top bar is hidden, it has no buttons at all.

## The top bar

The top bar exists only on the workspace. Its buttons, left to right, appear under these conditions:

- **"Scan options"** whenever the workspace is shown. It returns to scan options; see [rescan](../scan/rescan.md).
- **"Rescan"** (primary) when the last scan completed or was canceled. It is missing when the workspace is shown after a failed scan.
- **"Collapse all"** whenever the workspace is shown. See [the results list](../results/results-list.md).
- **"Cancel"** only while a scan is running, which is exactly when the top bar is hidden. It is never visible.

The [status line](operation-model.md#the-status-line) sits at the right. The buttons wrap onto a second line when the panel is narrow.

## Panel sizes

The plugin sets the panel's size itself at these moments, each time replacing whatever size the user had dragged to:

| Moment | Size |
| --- | --- |
| The plugin opens | 560×440 |
| Scan options appears with "Selection" or "Current page" chosen | 560×440 |
| "Whole file" is chosen | 560×760 |
| "Selection" or "Current page" is chosen | 560×440 |
| "Start scan" or "Rescan" is pressed | 1040×760 |

Returning to scan options with "Scan options" does not resize the panel; it stays at the workspace size until a scope card is clicked.

## The interaction, event by event

The resize grip and the panel splitter are both drags; they follow the same five phases.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> pressed : pointer down on the grip or splitter
    pressed --> idle : release without moving (no change)
    pressed --> dragging : first move
    dragging --> dragging : move (size or split follows the pointer)
    dragging --> idle : release (size or split kept)
```

### Start

Pressing on the grip (a 22-pixel square in the bottom-right corner, drawn as a corner mark) or on the splitter (the 6-pixel vertical bar between the panes) captures the pointer, so the drag continues even when the pointer leaves the handle or the panel. The grip remembers the panel's size at the press; the splitter turns blue.

### End at once

Releasing without moving changes nothing.

### Become pending

The first move starts resizing. Nothing is fixed at that instant except the starting size and pointer position.

### While pending

- **Grip.** The panel's size follows the pointer: the starting size plus however far the pointer has moved, clamped to between 520 and 1200 pixels wide and between 420 and 900 pixels high. Each move asks Figma to resize; the panel does not wait for one resize before asking for the next.
- **Splitter.** The results list's width follows the pointer, as a share of the workspace's width, clamped to between 28% and 64%. The panes also have minimum widths (240 pixels for the results list, 320 for the details pane), which take precedence when the panel is narrow.

### Settle

Releasing keeps the last size or split. The panel size lasts until the plugin next sets it (see [Panel sizes](#panel-sizes)). The splitter's share lasts for the plugin session, across rescans and returns to scan options, and resets to 42% the next time the plugin is run.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides the panel's size on scan options (see [Panel sizes](#panel-sizes)). | No effect on a drag. |
| Occurrence state | No effect. | No effect. |
| Replacement selection | No effect. | No effect. |
| Keyboard focus | Both handles can be reached with Tab, but neither responds to keys; they can only be dragged. | No effect. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | No effect. | There is no way to abandon a drag; the panel keeps the size or split reached so far. The panel does not handle Escape. |
| Another plugin action | No effect. | Not reachable with the pointer captured. A redraw of the workspace during a splitter drag (a scan or swap answer arriving) replaces the splitter, and the drag stops following the pointer. Not confirmed by hand. |
| Undo or redo | No effect; sizes are not part of the file. | No effect. |
| A request fails | Not applicable. | Figma does not report resize failures; none are shown. |
| The plugin is closed or run again | The size and split are lost. | The drag ends with the panel. |
| The target changes elsewhere | No effect. | No effect. |
| The user works on the canvas | No effect. | Not reachable while the pointer is captured. |
| Keyboard focus leaves the panel | No effect. | The drag continues as long as the pointer stays captured. |

If the system takes the pointer away mid-drag (pointer cancel), both handles stop where they are, exactly as on release.

## Interactions with other systems

**Figma undo history.** Sizes and splits are not recorded.

**Pages and page loading.** The "Loading file" screen lasts for as long as Figma takes to load every page.

**Containers and nested instances.** No interaction.

**Hidden and locked layers.** No interaction.

**Edit permissions.** No interaction.

**Multiplayer.** No interaction; each user's panel is their own.

**Session persistence.** The splitter's share lasts for the plugin session. The panel size lasts until the plugin next sets it. Neither is saved.

**Window size and layout.** As above. When the panel is narrower than about 540 pixels (so only between the 520-pixel minimum and 540), the workspace stacks the results list above the details pane instead of side by side; read from the CSS, not confirmed by hand. Below the panel's minimum size the workspace's two panes keep their minimum widths and the panel scrolls; the details pane keeps its footer, with the swap button, pinned to its bottom.

## Edge cases

- **Resizing larger, then rescanning.** The panel jumps back to 1040×760.
- **Choosing a scope card after returning to scan options.** The panel jumps from the workspace size to 560×440 or 560×760.
- **Dragging the grip past the screen edge.** The panel stops at 1200×900 regardless of how large the screen is, and may also be stopped earlier by Figma.
- **Starting size before the first resize.** The grip measures from the panel's size as the panel last asked for it, so a size Figma silently refused would make the next drag jump.

## Open questions and verification

- The plugin replaces any size the user dragged to whenever a scan starts or a scope card is clicked. This may be a product call: the user's chosen size is lost on every rescan.
- Neither drag handle responds to the keyboard, so neither can be used without a pointer. An accessibility gap.
- A redraw arriving mid-splitter-drag was read from the code, not confirmed by hand.
- Whether Figma enforces its own limits on plugin window size below 1200×900 was not checked.

Verified against missing-component-variants commit `96a9abc`
