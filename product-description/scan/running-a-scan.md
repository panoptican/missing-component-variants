# Running a scan

## Summary

Running a scan is the stretch between pressing "Start scan" (or "Rescan") and seeing the workspace. The plugin works out its scan roots from the chosen scope, collects the candidates under each root, inspects every candidate with the rules in [the occurrence model](../foundations/occurrence-model.md), and reports what it found. For the whole of the scan the panel shows the loading screen, titled "Loading instances", with one line of progress. Findings arrive while the scan runs, but the panel holds them and shows nothing until the scan completes; then it sorts them into queue order and shows the workspace. A scan only reads the file. It adds nothing to Figma's undo history and does not change the file's selection or the current page.

## The simple case

The user presses "Start scan" with "Current page" chosen. The panel grows to 1040×760 and switches to a spinner titled "Loading instances" with the line "Checking instances before results appear." Almost at once the line changes to a running count, for example "Scanning 1/1: ↳ WIP / Table cell / 120 candidates checked". On the reference file's "↳ WIP" page the scan checks 223 candidates in about 0.2 seconds, so the loading screen is barely seen.

When the scan completes, the workspace appears. The results list shows one group per component set, in alphabetical order: on the reference page, Badge (1), Badge group (1), CTA (1), and Table cell (52, split into collapsed subgroups). One occurrence is already active, with its suggested replacement selected, and the status line reads "55 missing variants". The canvas has not moved; nothing is navigated to until the user clicks a row or presses N or P.

## The interaction, event by event

```mermaid
stateDiagram-v2
    state "Scan requested (previous screen, 1040×760)" as requested
    state "Loading screen" as loading
    state "Workspace" as workspace
    state "Workspace, partial and unsorted" as partial
    state "Scan options" as options
    [*] --> requested : Start scan or Rescan
    requested --> loading : main thread begins
    requested --> options : setup fails, nothing listed
    loading --> loading : progress (findings held, not shown)
    loading --> workspace : complete (sorted)
    loading --> options : fails, nothing found yet
    loading --> partial : fails after findings arrived
    loading --> partial : canceled (unreachable)
    workspace --> [*]
    partial --> [*]
```

### Start

A scan starts when the user presses "Start scan" on [scan options](scan-options.md) or "Rescan" in the workspace (see [rescan](rescan.md)). The panel sends the chosen scope and, for "Whole file", the ticked pages, and sets its own size to 1040×760. The main thread then decides the scan roots from the file as it is at that moment:

- **"Selection"**: each layer in the file's selection on the current page, in the order Figma lists the selection. This is whatever is selected at the press, not what was counted on the scope card. After any Go to it is only the one occurrence Go to selected; see [rescan](rescan.md#open-questions-and-verification).
- **"Current page"**: the page that is current at the press.
- **"Whole file"**: every ticked page that still exists, in file order.

Under each root, the candidates are every instance that is not inside another instance. A root that is itself an instance is a candidate. Everything else is searched all the way down: frames, groups, sections, boolean groups, pages, and also main components and component sets, so a missing variant used inside a main component is found. The scan never descends into an instance. A broken instance nested inside another instance is never found, whatever the depth, unless it is itself selected as a root; the requirements say the user should select the main component to inspect it instead. Hidden instances that are not inside another instance are candidates and are inspected like any other.

Instead of inspecting nested contents, the scan counts them, as "skipped nested contents". The count is not a count of instances whose contents were skipped. For each root it adds one for every instance found inside another instance (at any depth) and, for every candidate, the number of layers directly inside it, of any type. A nested instance that sits directly inside a candidate is therefore counted twice, and layers deeper than the first level that are not instances are not counted at all. On the reference page the count is 1,519 for 223 candidates. The count is added to the excluded-instances footer's total; see [excluded instances](../results/excluded-instances.md).

> Technical note: the scan asks Figma to skip invisible layers inside instances for speed, so hidden nested instances are neither found nor counted. The setting is left on for the rest of the plugin session.

Before it reports that the scan has begun, the main thread indexes every component set on every page, whatever the scope. On a large file this is the gap described in [scan options](scan-options.md#while-pending), during which the previous screen stays up and live.

### End at once

A scan never ends inside the panel; it always waits for the main thread. The closest thing is a scan with nothing to do: "Selection" with nothing selected at the press, or a page with no instances. The loading screen flashes "Checking instances before results appear." and the workspace appears with the empty result described under [Settle](#settle).

### Become pending

When the main thread reports that the scan has begun, the panel clears the previous results, excluded instances, active occurrence, selected replacement, armed swap, subgroup collapse, and the excluded-instances table's open state, and switches to the loading screen: spinner, the title "Loading instances", and the line "Checking instances before results appear." The top bar is hidden on the loading screen. Done state and collapsed groups are not cleared; see [rescan](rescan.md).

From this point the roots are fixed. Selecting other layers, switching pages, or changing the scope on the canvas or in the panel does not change what this scan covers.

### While pending

The loading screen's line is rewritten with each progress report:

"Scanning {i}/{n}: {root} / {layer} / {k} candidates checked"

where {i} is the root being scanned, {n} the number of roots, {root} the root's name (the page name, or the selected layer's name), {layer} the name of the last candidate inspected, and {k} the number of candidates checked so far across all roots ("1 candidate checked" in the singular). When a root begins, the line omits the layer: "Scanning 2/5: Components / 340 candidates checked". A layer or root with an empty name shows as "Current scope".

The main thread reports when each root begins, after every 20 candidates, and after every candidate that is a missing variant occurrence. Between reports it yields so that the panel can redraw. Collecting a root's candidates happens all at once, before any of them is inspected, so on a large page the line can sit on "Scanning {i}/{n}: {root} / {k} candidates checked" for a while before it starts counting.

Each report carries the findings made since the last one. The panel adds them to its list, skipping any occurrence it already has, in the order they were found, and keeps the latest skipped-nested-contents count. None of this is shown: the loading screen stays up until the scan settles. The first occurrence to arrive becomes the active occurrence, with its suggested replacement selected, and stays active for the rest of the scan. This contradicts the requirements, which ask for findings to stream into a usable list while the scan runs.

No Cancel button is visible. The panel draws a "Cancel" button in the top bar while a scan is running, but the top bar is hidden on the loading screen, so the button is never shown and cannot be reached with Tab. There is no other way to stop a scan short of closing the plugin.

The N, P, and Space shortcuts are live on the loading screen as soon as at least one finding has arrived, as long as the panel has keyboard focus. Pressing one draws the workspace in place of the loading screen, without its top bar, showing only the findings received so far, unsorted:

- **N** makes the next unresolved occurrence in found order active, runs Go to on it (switching the current page and replacing the file's selection), and asks for a background check of the one it left.
- **P** does the same backwards, without the background check.
- **Space** marks the active occurrence done or not done.

The next progress report puts the loading screen back. Done marks set this way stay set, and when the scan completes the occurrence shows both "Done" and "Still detected", as if it had been marked done in an earlier scan. On a scan as short as the reference page's, there is no time to press anything.

### Settle

A scan settles in one of four ways.

**Complete.** The main thread sends the full list, sorted into queue order (by component set name, then page order, then the order the scan met them), together with every excluded instance and the final skipped-nested-contents count. The panel replaces its held list with the sorted one, marks as "Still detected" every occurrence that was done before this scan (see [done state](../results/done-state.md)), and shows the workspace with "Scan options", "Rescan", and "Collapse all" in the top bar. The status line reads "{n} missing variants" ("1 missing variant" in the singular).

The active occurrence is the one that arrived first during the scan, not the first in queue order. On a file where the first occurrence found belongs to a component set late in the alphabet, the rail shows that occurrence while the list starts with another group; and if the active occurrence's group has more than 40 occurrences, its row is inside a collapsed subgroup and not visible at all. Its suggested replacement is selected again at completion. The canvas is not moved to it. The results list is drawn scrolled to the top. Groups and subgroups are drawn as described in [the results list](../results/results-list.md).

**Empty.** A scan that finds no missing variant occurrences still shows the workspace, with "Scan options", "Rescan", and "Collapse all". The results list reads "No high-confidence missing variants found.", followed by the excluded-instances footer if anything was excluded or skipped. The details pane reads "No occurrence selected" and "Select a result after scanning." The status line reads "0 missing variants". N, P, and Space do nothing, because there are no findings.

**Failed.** If the main thread hits an error, the panel writes "Scan failed: {error}" to the status line and stops scanning. What the user sees depends on whether anything had been found:

- **Nothing found yet**: the panel returns to scan options, at 1040×760. The status line is hidden there, so the user sees no reason. This is the same failure described in [scan options](scan-options.md#settle).
- **Some findings received**: the panel shows the workspace with the findings received so far, unsorted, in the order found. The top bar shows "Scan options" and "Collapse all" but no "Rescan", and the status line, now visible, reads "Scan failed: {error}". The excluded-instances footer counts only the skipped nested contents, because excluded instances are sent only with a completed scan. To scan again the user must go back through "Scan options".

One reliable way to fail a scan: a "Selection" scope that includes a layer that cannot contain other layers, such as a rectangle, text layer, or vector. The scan reaches that root and stops with an error. Roots before it in the selection have been scanned and their findings are shown; roots after it are not scanned.

**Canceled.** Not reachable on `main`, because the Cancel button is never visible. If it were, the main thread would stop before the next candidate and send what it had. The panel would show the workspace with those findings in the order found, not sorted, with "Scan options", "Rescan", and "Collapse all", and the status line "Canceled with {n} findings" ("1 finding" in the singular). The active occurrence would be the first one found. The skipped-nested-contents count would be the last one reported during the scan, which can be lower than the count the main thread had reached.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides the scan roots, read from the file at the press: the file's selection on the current page, the current page, or the ticked pages. Also decides the "{i}/{n}" in the progress line. | No effect on the running scan. The scope cannot be changed from the loading screen; a change made in the gap before the loading screen applies to the next scan only. |
| Occurrence state | Done marks from earlier in the plugin session are kept. An occurrence found again that was done shows "Done" and "Still detected" after completion. | Space on the loading screen marks the active occurrence done; it then shows "Still detected" after completion. A background check answer arriving mid-scan marks its occurrence done. |
| Replacement selection | No effect; the previous selected replacement is cleared when the scan begins. | The first occurrence found gets its suggested replacement selected, and again at completion. |
| Keyboard focus | On "Start scan" or "Rescan", Enter presses it. Space on "Rescan" marks the active occurrence done instead whenever there are findings (see [rescan](rescan.md#modifiers)). From the canvas, no key starts a scan. | Once a finding has arrived, N, P, and Space work on the loading screen while the panel has focus, and draw the workspace over it until the next progress report. With focus on the canvas, keys go to Figma. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | No cancel control before the loading screen. The panel does not handle Escape. | The "Cancel" button exists but is in the hidden top bar, so it cannot be seen or reached. The scan always runs to the end. Escape is not handled. |
| Another plugin action | In the gap before the loading screen the previous screen is live: a second "Start scan" or "Rescan" starts a second scan (see [Edge cases](#edge-cases)); on the workspace, clicking rows, Next, Previous, and swaps still work and are cleared when the scan begins. | Only N, P, and Space can be used, as described under [While pending](#while-pending). An answer to an earlier request (a background check, a swap) is applied when it arrives; a clean swap result draws the workspace over the loading screen and runs Go to, until the next progress report. |
| Undo or redo | A scan has no undo step. Undoing on the canvas before the press changes what the scan finds. | Undo during a scan changes the file under it; the scan sees whatever state each candidate is in when it reaches it. A swap undone mid-scan may or may not be found again, depending on whether it has been passed. |
| A request fails | An error in setting up the scan (before the loading screen) returns to scan options with the message on the hidden status line; on a rescan it leaves the previous results up without "Rescan" (see [rescan](rescan.md#settle)). | "Scan failed: {error}". Scan options if nothing had been found, otherwise the partial, unsorted workspace without "Rescan". |
| The plugin is closed or run again | The request is dropped. Nothing was written to the file. | The scan is abandoned with the panel; nothing was written to the file. Done marks and everything else of the plugin session are lost. |
| The target changes elsewhere | The roots are read at the press, so a layer deleted before then is simply not scanned. | Each candidate is read when the scan reaches it. An instance a collaborator fixes before it is reached is not listed; one fixed after it is reached is listed and found healthy only by a later check. Not determined from the code: what happens if a root, or a candidate already collected but not yet inspected, is deleted mid-scan; reading a removed layer may fail the scan. |
| The user works on the canvas | The file's selection and current page at the press decide "Selection" and "Current page". | No effect on the roots. N or P pressed on the loading screen run Go to, which switches the current page and replaces the file's selection. |
| Keyboard focus leaves the panel | No effect. | No effect on the scan. N, P, and Space go to Figma instead. |

After any of these the user ends on the workspace (complete, empty, failed with findings, or canceled) or on scan options (failed with nothing found). Nothing in the file has changed, except through a swap or Go to the user started.

## Interactions with other systems

**Figma undo history.** A scan adds nothing to the history and changes nothing that could be undone. Go to, which a scan does not run on its own, is not recorded either.

**Pages and page loading.** Every page was loaded when the plugin opened, so a scan never waits for pages. The component set index always covers every page, whatever the scope, which is why an occurrence on the current page can be matched to a component set on another page.

**Containers and nested instances.** The scan searches through frames, groups, sections, boolean groups, pages, main components, and component sets, and stops at every instance. A broken instance nested inside another instance is never found; the user has to scan the main component that contains it. Selecting a layer inside an instance and scanning "Selection" scans that layer as a root: a nested instance selected this way is a candidate, but instances inside a selected frame of an instance are still treated as nested and skipped.

**Hidden and locked layers.** Hidden and locked instances that are not inside another instance are scanned like any other. Hidden layers inside instances are skipped entirely and are not counted in the skipped-nested-contents count.

**Edit permissions.** A scan only reads. Not determined: whether a view-only user can run the plugin at all.

**Multiplayer.** A scan reads each candidate when it reaches it, so a collaborator's edits during a long scan show up for candidates not yet reached and not for those already passed. The results are a snapshot taken over the length of the scan, not at one instant.

**Session persistence.** The results of a scan last until the next scan starts or "Scan options" is pressed. Done marks carry over from earlier scans in the same plugin session. Nothing is saved.

**Window size and layout.** The panel is set to 1040×760 at the press, replacing any size the user dragged to, and stays there through the loading screen and into the workspace. See [the plugin window](../foundations/plugin-window.md).

## Edge cases

- **Two scans at once.** Pressing "Start scan" or "Rescan" twice before the loading screen appears starts two scans. Each clears the panel's results when it begins, so the second clears whatever the first had sent. Both then feed the same list, without duplicates. When the first completes, its sorted list replaces the list and the workspace appears while the second is still running. Each later progress report from the second scan redraws the workspace, scrolling the list back to the top, and writes its "Scanning …" line to the status line, which is now visible. When the second completes, its list replaces the first's. The panel does not tell the two scans apart.
- **"Selection" with overlapping roots.** If the selection could include both a frame and an instance inside it, the instance would be inspected twice. The panel skips the duplicate while streaming, but the completed list is taken as sent and would list it twice. Not determined whether Figma allows such a selection.
- **Queue order under "Selection".** Occurrences on the same page are ordered by the order the scan met them, which follows the order of the layers in the selection, not their position on the page.
- **A selected layer that cannot hold children.** A rectangle, text layer, or vector in the selection fails the scan at that root, as described under [Settle](#settle).
- **Every occurrence already done.** The list after completion shows them all with "Done" and "Still detected"; the active occurrence is the first found, even though it is done.
- **A clean swap answer during a scan.** If the user pressed "Apply swap to …" just before a rescan began, the answer can arrive mid-scan. It marks the swapped occurrence done, makes another occurrence in the new, partial list active, runs Go to on it, and draws the workspace over the loading screen until the next progress report.
- **The loading screen's layout.** On the loading screen the top bar is hidden, but the panel's layout still reserves a row for it; whether the spinner is centered vertically or sits near the top was not confirmed.

## Open questions and verification

- No Cancel button is visible during a scan, because it lives in the top bar and the top bar is hidden on the loading screen (`ui.html` lines 72 and 1158). Likely a bug: the requirements ask for cancelable scans, and the only way to stop a long scan is to close the plugin.
- Findings stream in but are not shown until the scan completes (`ui.html` lines 1000–1008 and 1121–1137). The requirements ask for progressive results that the user can start reviewing during a long scan. A deliberate change of direction, judging by the test "scan startup stays on the dedicated loading screen until completion", but the requirements were not updated.
- The active occurrence after completion is the first one found, not the first in queue order (`ui.html` lines 1905–1906 and 1915–1918). The requirements' "stable active item while scan continues" explains keeping it during streaming, but since the list is not shown until completion, nothing is gained, and the user lands on an occurrence that may be in the middle of the list or inside a collapsed subgroup. Likely a bug. Which occurrence is found first on the reference page was not checked.
- The keyboard shortcuts are live on the loading screen and draw the workspace over it without a top bar (`ui.html` lines 1054–1073 and 1945–1953). Pressing Space there marks an occurrence done that then shows "Still detected" after completion. Likely a bug. Not confirmed by hand.
- The skipped-nested-contents count adds nested instances and the direct children of every candidate, double-counting nested instances that are direct children (`code.js` lines 262–272). The requirements describe a count of component instances whose contents were skipped ("Skipped nested contents of 83 component instances"). Likely a bug in what is counted, compounded by the excluded-instances footer adding it to its "excluded or unknown instances" total. On the reference page that total would be 168 excluded instances plus 1,519, or "1687 excluded or unknown instances"; worked out from the figures above, not seen in the panel.
- A "Selection" scope that includes a layer which cannot hold children (rectangle, text, vector) fails the scan at that root (`code.js` line 281: `root.findAll` does not exist on such layers). Likely a bug; read from the code, not confirmed by hand. When nothing was found before it, the failure is invisible, because the plugin returns to scan options with the message on the hidden status line.
- After a failure with partial findings, "Rescan" is missing (`ui.html` line 1159) and the excluded-instances footer counts only skipped nested contents. Possibly intended for "Rescan"; the footer is misleading.
- The canceled path would show the findings unsorted (`code.js` line 143 sends the unsorted list; `ui.html` lines 1023–1029 do not sort) and would not update the skipped-nested-contents count. Unreachable on `main`.
- Cancel, if it were reachable, would only stop the most recent scan; an earlier scan running alongside it would continue (`code.js` line 98).
- Two scans at once was read from the code, not confirmed by hand.
- The 0.2-second timing and the counts for the reference page come from one run; the per-candidate timing on larger files was not measured.
- Whether the progress line visibly stalls while a large page's candidates are collected was not confirmed by hand.
- Whether Figma allows a selection that includes both a layer and one of its descendants (overlapping roots) was not checked.
- What happens if a root, or a collected candidate, is deleted while the scan is running was not determined.

Verified against missing-component-variants commit `96a9abc`
