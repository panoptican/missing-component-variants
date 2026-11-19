# The operation model

## Summary

Everything the user does in the plugin is an *operation*: a press, a keystroke, or a drag that begins something, which either finishes at once inside the panel or waits for an answer from the main thread or a second press from the user. This document defines the five phases every feature document narrates, lists every operation the plugin has and how long each is pending, defines the eight interrupt events that every document's cancel-and-interrupt table asks about, and owns the rules for the status line and for what lasts for a plugin session. Other documents link here instead of restating these rules.

## The simple case

Most operations are over before the user could notice a phase at all. Clicking a group header collapses it; pressing "Mark done" dims the row. A few operations ask Figma to do something: Go to moves the canvas, Next checks the occurrence being left, "Apply swap to …" changes the file. These are pending for a few milliseconds while the main thread works and then settle, usually by redrawing the panel or rewriting the status line. One operation, the scan, is pending for as long as the file takes to inspect, from a fraction of a second to minutes. And one, the armed swap, is pending for as long as the user leaves it.

The panel never blocks input while anything is pending. Every button stays live, so a second operation can start before the first has settled. When the first one's answer arrives it is applied anyway, to whatever the panel shows by then.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> idle : end at once (panel redraws; nothing asked of Figma)
    idle --> pending : start (request sent, or swap armed)
    pending --> idle : settle (answer applied, or second press)
    pending --> idle : cancel (only an armed swap)
    pending --> pending : another operation starts (both stay pending)
```

### Start

An operation starts on a click or press of a panel control, a keydown of N, P, or Space while the panel has focus, or a pointer press on the resize grip or the panel splitter. At that instant the panel decides everything it needs from its own state: which occurrence is active, which replacement is selected, what scope is chosen. Nothing about the file is read at the start; the panel works from what the last scan reported.

### End at once

An operation that needs nothing from Figma redraws the panel and is over. Nothing is recorded in the file, nothing enters Figma's undo history, and the result lasts only for the plugin session. These are: choosing a scope card, ticking a page, "Select all", "Deselect all", "Scan options", collapsing a group or subgroup, "Collapse all", "Show" and "Hide" in the excluded-instances footer, "Mark done" and "Mark not done" (and Space), choosing a replacement, the first press of "Confirm swap" (which arms), and "Cancel" beside an armed swap. A drag of the grip or splitter that ends without moving also ends at once, with no change.

### Become pending

An operation becomes pending when the panel sends a request to the main thread or, for a swap, when the first press arms it. Requests that are sent:

| Operation | What is asked | Pending for |
| --- | --- | --- |
| Opening the plugin | Load every page; report the selection count, current page, and page list | Until pages load; longer on large files |
| "Start scan", "Rescan" | Scan the chosen scope | Until the scan completes, is canceled, or fails |
| Clicking a row, the rail's "Go to", Next, Previous, advancing after a swap | Go to the occurrence on the canvas | A few milliseconds |
| Next | Re-inspect the occurrence being left (the background check) | A few milliseconds |
| "Apply swap to …" | Swap the occurrence to the selected replacement, then re-inspect it | A few milliseconds |
| Dragging the resize grip | Resize the panel | Each move is its own request; none is awaited |

Clicking a row, Next, and Previous change the active occurrence in the panel at once, before Go to has happened on the canvas; only the canvas lags.

### While pending

The panel stays fully interactive. Nothing is disabled, no spinner appears (except the loading screen during a scan), and repeated presses send repeated requests. The armed swap is the one pending state the user can see: its button reads "Apply swap to {variant name}" with "Cancel" beside it.

### Settle

When an answer arrives, the panel applies it to its current state, whatever has happened since the request was sent:

- **Scan messages** are applied whichever scan sent them. If two scans are running, both feed the same results.
- **Go to answers** rewrite the status line: the finding count on success, the error on failure.
- **Background check answers** mark the checked occurrence done if it no longer looks broken, even if the user has since moved on or marked it not done.
- **Swap answers** act on the occurrence that was swapped, not the one active when the answer arrives: on a clean result they remove it from the list and make the occurrence after it active, even if the user had clicked a different row in between.

> Technical note: each request carries the panel's timestamp in milliseconds as its id, and only the background check uses the id to decide what to do. Two background checks sent in the same millisecond would share an id; the second answer would be ignored.

## The status line

The status line, at the right of the top bar, reports the last thing that happened. It is a single line that each new message replaces; nothing clears it on a timer. It is hidden whenever the top bar is hidden, on scan options and the loading screen, so messages written there are never seen. Every message the plugin writes:

| Message | When |
| --- | --- |
| "Ready to scan the current page", "{n} selected node(s)", "{n} page(s) selected" | Scan options drawn (hidden) |
| "Choose at least one page." | "Start scan" with no pages ticked (hidden) |
| "Checking instances before results appear.", "Scanning {i}/{n}: {root} / {layer} / {k} candidates checked" | During a scan (hidden; the same text is the loading screen's detail line) |
| "{n} missing variant(s)" | A scan completes; also after any successful Go to |
| "Canceled with {n} finding(s)" | A scan is canceled (unreachable; see [running a scan](../scan/running-a-scan.md)) |
| "Scan failed: {error}" | A scan fails. Hidden when nothing had been found yet, because the plugin returns to scan options; visible when some findings had already arrived, because the plugin then shows the workspace |
| "Node no longer exists." or Figma's error | Go to fails |
| "Applied. Use Cmd+Z to undo." | A swap has a clean result |
| "Swap applied, but this occurrence is still detected." | A swap succeeded but the occurrence still looks broken |
| "Repair failed: {error}" | A swap fails |

Because every Go to that succeeds rewrites the line to the finding count, any message is replaced by the count as soon as the user navigates. The one exception is the workspace shown after a failed scan: there, a successful Go to leaves the line as it is, so "Scan failed: {error}" stays. After a clean swap the plugin itself runs Go to on the next occurrence, so "Applied. Use Cmd+Z to undo." is replaced almost at once; see [confirm and apply](../repair/confirm-and-apply.md#settle). The finding count counts the occurrences in the list, done or not, and leaves out those removed after a clean swap.

## What lasts for a plugin session

These last from when the plugin is run until its panel is closed, survive "Scan options" and "Rescan", and are never saved: the chosen scope and page ticks; done state for every occurrence, by layer id; the panel splitter position; which groups are collapsed (cleared by "Scan options", kept by "Rescan"). These are read once when the plugin opens and never refreshed: the selection count, the current page used for the default scope, and the page list. Everything else (findings, excluded instances, the active occurrence, the selected replacement, the armed swap, subgroup collapse, and whether the excluded-instances table is open) is reset by every scan.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Read when a scan or rescan starts; nothing else uses it. | Changing it during a scan has no effect on that scan. |
| Occurrence state | Next and Previous skip done occurrences; the rail's labels and the row's dimming follow it. | A background check or swap answer can mark an occurrence done after the user has moved on. |
| Replacement selection | Read when "Confirm swap" is pressed and again when it is pressed the second time. | Choosing a different variant while armed disarms. |
| Keyboard focus | The N, P, and Space shortcuts work only while the panel has focus, there are findings, and focus is not on a text field or checkbox. | No effect on what is already pending. |

## Cancel and interrupt

The eight events every document asks about, defined once here; the per-feature answers are in each document's table.

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | The panel has no general cancel and does not handle Escape. | Only an armed swap can be canceled, with its "Cancel" link. A scan's Cancel button exists but is never visible. No other pending request can be withdrawn. |
| Another plugin action | The new operation simply starts. | Both operations proceed. The earlier one's answer is applied when it arrives, to whatever the panel then shows. |
| Undo or redo | Figma's undo affects the file only; the panel is not told and does not change. | A swap's undo step exists only once the swap has been applied. See [undo and history](../cross-cutting/undo-and-history.md). |
| A request fails | Not applicable. | The error is written to the status line (hidden on scan options and the loading screen). The panel otherwise stays as it was. |
| The plugin is closed or run again | Everything that lasts for the plugin session is lost. | Pending requests are abandoned. A swap Figma has already applied stays applied. |
| The target changes elsewhere | The panel still shows what the last scan found. | The main thread reads the layer fresh when it handles the request, so the answer reflects the change. See [file changes during a session](../cross-cutting/file-changes-during-a-session.md). |
| The user works on the canvas | The plugin does not listen for selection or page changes. | No effect on what is pending. Go to may then undo the user's own canvas navigation when it arrives. |
| Keyboard focus leaves the panel | Keystrokes go to Figma, not to the plugin. | No effect. |

## Interactions with other systems

**Figma undo history.** Only a swap enters Figma's undo history; whether each swap is its own step is not known (see [undo and history](../cross-cutting/undo-and-history.md)). Go to changes the current page, the file's selection, and the viewport; Figma does not record these as undo steps. Scans change nothing in the file.

**Pages and page loading.** Every page is loaded once when the plugin opens. After that, Go to can switch to any page without waiting for it to load.

**Containers and nested instances.** Operations act on one instance at a time and never on its nested contents. See [the occurrence model](occurrence-model.md).

**Hidden and locked layers.** No operation checks whether a layer is hidden or locked before acting on it.

**Edit permissions.** Not determined: how Figma treats a swap requested by a user without edit access.

**Multiplayer.** Collaborators' edits reach the plugin only when the main thread next reads the affected layer.

**Session persistence.** As in [What lasts for a plugin session](#what-lasts-for-a-plugin-session).

**Window size and layout.** Resizing is the one operation whose requests are not awaited; each pointer move sends a new size.

## Edge cases

- **Two scans at once.** Pressing "Start scan" twice quickly, before the loading screen appears, runs two scans whose findings and completion messages arrive in one panel. The panel removes duplicate occurrences while streaming, but each completion message replaces the whole list.
- **An answer for an occurrence that is no longer listed.** A background check for an occurrence removed after a swap marks it done harmlessly. A swap answer for an occurrence no longer in the list still makes some other occurrence active: the plugin looks for "the next unresolved one after it" starting from the top of the list, so it lands on the second unresolved occurrence in the list (or the first, if it is the only one).
- **Repeated presses.** Pressing Next five times quickly sends five Go to requests and five background checks; the canvas follows each in turn and ends on the last.

## Open questions and verification

- Whether Figma does anything with Escape while the panel has focus was not checked.
- Whether Cmd+N, Cmd+P, or Shift+N reach the panel's shortcuts was not checked. The panel ignores modifier keys, so Cmd+P would move to the previous occurrence if Figma lets it through.
- The status line is hidden on the two screens that write the most important failure messages (scan options and the loading screen). Likely a bug; see [scan options](../scan/scan-options.md#open-questions-and-verification).
- Answers are applied to whatever the panel shows when they arrive, with no check that the occurrence is still the one the user is working on. The swap case can move the user to a different occurrence than the one they had just clicked. Not confirmed by hand.
- Two scans running at once was not confirmed by hand.

Verified against missing-component-variants commit `96a9abc`
