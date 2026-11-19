# The results list

## Summary

The results list is the left pane of the workspace. It lists every missing variant occurrence the last scan found, one row per occurrence, in one group per component set, in queue order. Each group has a header with the set's name and "{done}/{total} done" and can be collapsed. A group of more than 40 occurrences is split into subgroups, which start collapsed. Rows show the layer name, where the occurrence is, its done state, and, when the group holds occurrences with different missing signatures, chips that tell them apart. The [selected-item rail](selected-item.md) is pinned to the top of the list and the [excluded-instances footer](excluded-instances.md) sits at the bottom. The list changes nothing in the file; clicking a row makes that occurrence active and runs Go to, described in [queue navigation](queue-navigation.md). Most things the user does in the workspace redraw the list scrolled back to the top.

## The simple case

A scan of the reference file's "↳ WIP" page completes and the workspace appears with the status line reading "55 missing variants". The results list shows the selected-item rail for the first occurrence, then four groups in alphabetical order:

- "Badge", "0/1 done", with one row.
- "Badge group", "0/1 done", one row.
- "CTA", "0/1 done", one row.
- "Table cell", "0/52 done", with no rows showing, only one collapsed subgroup header labeled "Column" with "0/52".

Each row's title is the instance's layer name ("Badge", "CTA") and its second line reads "{page} · {parent context}"; every Table cell row, once its subgroup is open, reads "↳ WIP · Column". The first row has a tinted background and a blue left edge because it is the active occurrence. No row on this page shows chips, because every group holds either one occurrence or occurrences that all share one missing signature.

The user clicks a row. It becomes the active occurrence, the canvas goes to it, and the list is drawn again scrolled to the top. The user clicks the "Table cell" header; the group collapses to its header and the list keeps its scroll position. They click it again and it expands to show the "Column" subgroup header, still collapsed. Opening that subgroup takes two clicks the first time; see [End at once](#end-at-once).

## The interaction, event by event

The results list has three operations of its own, all of which end at once: collapsing or expanding a group, collapsing or expanding a subgroup, and "Collapse all". Clicking a row is described from the list's side here; the operation it starts (making the occurrence active and Go to) belongs to [queue navigation](queue-navigation.md).

### Groups

```mermaid
stateDiagram-v2
    [*] --> expanded : scan completes (group not collapsed before)
    [*] --> collapsed : Rescan, group collapsed before
    expanded --> collapsed : click header, or Collapse all
    collapsed --> expanded : click header
    collapsed --> collapsed : Collapse all
    expanded --> [*] : Scan options (forgotten)
    collapsed --> [*] : Scan options (forgotten)
```

### Subgroups

```mermaid
stateDiagram-v2
    [*] --> collapsed : scan completes
    collapsed --> collapsed_marked : first click on header (nothing visible changes)
    collapsed --> collapsed_marked : Collapse all while the group is open
    collapsed_marked --> expanded : click header
    expanded --> collapsed_marked : click header, or Collapse all while the group is open
```

### Start

**What the list shows.** The list is drawn whenever the workspace is drawn: when a scan completes, and after almost everything the user does in the workspace. Each time, it is built from the occurrences the panel holds, in queue order (see [the occurrence model](../foundations/occurrence-model.md#telling-occurrences-apart)):

- **The rail** for the active occurrence, pinned to the top while the list scrolls. See [the selected item](selected-item.md).
- **One group per component set**, in alphabetical order of the set's name, because queue order sorts by set name first. Within a group, rows follow queue order: by page order in the file, then by the order the scan met them.
- **The excluded-instances footer**, after the last group, scrolling with the list. See [excluded instances](excluded-instances.md).

When the panel holds no occurrences, the groups are replaced by the line "No high-confidence missing variants found." The rail is absent, and the footer still appears below the line if anything was excluded.

**Group headers.** The whole header is one button: a caret, the component set's name, and, at the right, "{done}/{total} done". The caret points down when the group is open and right when it is collapsed. The header has a tinted background and is not pinned: it scrolls away with the group's rows. The total counts the occurrences in the group that are still listed; occurrences removed after a clean swap are gone from both numbers, so "{done}/{total} done" never counts repairs (see [confirm and apply](../repair/confirm-and-apply.md#settle) and [done state](done-state.md)).

**Subgroups.** When a group has more than 40 listed occurrences, its rows are not shown directly. Instead, the group is divided into subgroups, each with its own header: a caret, a label, and "{done}/{total}" (without the word "done"). The division is decided each time the list is drawn:

- If the group's occurrences have more than one missing signature, there is one subgroup per signature, labeled with the signature, for example "Deleted variant=Default, State=md, Type=Text". An occurrence with no missing properties or missing values has the signature "Missing variant" and goes in a subgroup of that name.
- If every occurrence in the group has the same signature, there is one subgroup per parent-context name, labeled with that name. Different frames that share a name share one subgroup. On the reference page all 52 Table cell occurrences sit in frames named "Column", so the group shows one subgroup, "Column", with "0/52".

Subgroups appear in the order of their first occurrence in queue order. A subgroup label longer than the pane is cut off with an ellipsis, with no tooltip to show the rest.

**Rows.** Each row is one button. It shows:

- **The title**, the instance's layer name as it was during the scan. Most rows in a group share a title, because instances are usually named after their component.
- **Badges** after the title: "Done" (neutral) when the occurrence is done, and "Still detected" (amber) when it was done before this scan and the scan found it again. Their meaning belongs to [done state](done-state.md).
- **The meta line**, "{page} · {parent context}": the page name, then the name of the nearest frame, section, component, component set, or page around the instance.
- **Chips**, on a third line, when the row needs them to be told apart from its neighbors (below).

The active occurrence's row has a tinted background and a 2-pixel blue left edge. A done row is dimmed to about 60% opacity, title, badges, and chips alike. A row can be both.

**Chips.** A row shows chips only when all of these hold: its group has more than one occurrence, the row's occurrence has at least one missing property or missing value, and at least one other occurrence in the same group has a different missing signature. When a row qualifies it shows every one of its missing properties and missing values, in the component set's property order, as `Name=value`, with "Deleted variant" as the name of a missing property. Each chip is a small neutral pill with a colored dot: red for a missing property, amber for a missing value. Available pairs never appear as chips. The comparison is with the whole group, so inside a subgroup split by signature, where every row has the same signature, rows still show chips that repeat the subgroup's label.

### End at once

- **Clicking a group header** collapses the group to its header, or expands it again. The list is redrawn at the same scroll position. The details pane is redrawn too, and scrolls back to its top.
- **Clicking a subgroup header** toggles the subgroup in the same way, keeping the list's scroll position. The first click on a subgroup that has not been touched since the scan does nothing visible: the subgroup was collapsed by default, and the click records "collapsed" explicitly. The second click expands it. After that, each click toggles. See [Open questions](#open-questions-and-verification).
- **"Collapse all"** in the top bar collapses every group, then redraws the list scrolled to the top. It also marks every subgroup currently drawn as collapsed, which only matters for subgroups inside groups that were open (the subgroups of an already-collapsed group are not drawn, so they keep whatever state they had, and an expanded one is still expanded when its group is reopened). Marking a subgroup collapsed this way also means the next click on it expands it in one press. There is no "Expand all"; groups are reopened one at a time. "Collapse all" is shown whenever the workspace is, including when the list is empty, where it does nothing visible.

None of these change the active occurrence, the selected replacement, the armed swap, or done state.

**Collapsing never follows the active occurrence.** The active occurrence's row can be inside a collapsed group or subgroup, and nothing expands it: not making it active by Next or Previous, not the rail's "Go to", not arriving at it after a swap. The rail still shows it. The panel contains code to expand the active occurrence's group and subgroup, scroll its row into view, and show a "return to active" button when the row is off screen, but none of it runs: nothing calls it and the button is never drawn.

### Become pending

The list's own operations never become pending. Clicking a row does: it makes the occurrence active, resets the selected replacement to the suggestion, disarms any armed swap, and asks the main thread to go to the occurrence, as described in [queue navigation](queue-navigation.md). On the list's side, the click redraws the list at once, before the canvas has moved, with the clicked row highlighted and the list scrolled back to the top. If the row was far down the list, it is now out of view; the rail shows it.

### While pending

The list stays fully usable while any request is outstanding. Groups can be collapsed and rows clicked; each click sends another Go to.

### Settle

When the answer to a row click's Go to arrives, only the status line changes. The list is not redrawn.

Other answers do redraw it. A background check that finds the occurrence it checked no longer broken marks it done, and a swap answer (clean result or still detected) changes the active occurrence or the list. Each of these redraws the list scrolled to the top, wherever the user had scrolled to.

**Scroll position.** The list keeps its scroll position only when a group or subgroup is collapsed or expanded, and when the excluded-instances table is shown or hidden. Every other redraw puts it back at the top: clicking a row, Next, Previous, the rail's "Go to", "Mark done", "Mark not done", Space, choosing a replacement, "Confirm swap" (arming), "Cancel" beside an armed swap, a swap answer, a background check that marks an occurrence done, "Collapse all", and every scan. Working through a long group by clicking rows therefore means scrolling back down after every click.

> Technical note: the panel draws the whole workspace from scratch on each of these events, replacing the list's contents. Only the group, subgroup, and footer toggles save the list's scroll offset before redrawing and restore it after.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides which occurrences, and so which groups, the list holds. A "Whole file" scan can put occurrences from many pages in one group; the meta line's page name is then the only way to tell them apart at a glance. | No effect. The scope cannot be changed from the workspace. |
| Occurrence state | Done rows are dimmed, carry "Done", and count in "{done}/{total} done"; still-detected rows carry "Still detected". Unresolved rows are drawn normally. Occurrences removed after a clean swap are not in the list at all. | A background check that marks the occurrence it checked done, or a swap answer, redraws the list with the new state, scrolled to the top. |
| Replacement selection | No effect on what the list shows. | Choosing a replacement redraws the list scrolled to the top; the rows themselves do not change. |
| Keyboard focus | Rows and headers are buttons and can be reached with Tab. Enter on a row clicks it; Enter on a header collapses or expands it. Space never presses a row or header while there are occurrences: it marks the active occurrence done or not done instead. N and P move through the queue. Every redraw replaces the focused button, so focus is lost after each press (see [keyboard and focus](../cross-cutting/keyboard-and-focus.md)). On the canvas, keys go to Figma. | No effect on what is pending. |

## Cancel and interrupt

The list's own operations end at once, so "While pending" here means while some other request is outstanding, typically the Go to from clicking a row, or a background check after Next.

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | There is nothing to cancel; a collapse is undone by clicking the header again. The panel does not handle Escape. | The Go to started by clicking a row cannot be withdrawn. |
| Another plugin action | Clicking a row, Next, or Previous redraws the list at the top with collapse state kept. "Rescan" keeps which groups are collapsed (by component set name) but redraws every subgroup collapsed, with the first-click problem again. "Scan options" forgets all collapse state. | The later action redraws the list; the earlier answer is applied when it arrives and, if it is a background check or swap answer, redraws the list at the top again. |
| Undo or redo | No effect. The list is not told about Figma's undo. A swap undone with Cmd+Z leaves its occurrence missing from the list until the next scan. See [undo and history](../cross-cutting/undo-and-history.md). | No effect. |
| A request fails | Not applicable to collapsing. | A failed Go to only writes the error to the status line. The clicked row stays active and highlighted. |
| The plugin is closed or run again | Collapse state and scroll position are lost. | Pending requests are abandoned; the list goes with the panel. |
| The target changes elsewhere | Rows keep what the scan read: a renamed layer keeps its old title, a moved layer keeps its old page and parent context, and a deleted layer stays listed. See [file changes during a session](../cross-cutting/file-changes-during-a-session.md). | A background check that finds a deleted or fixed occurrence marks it done: the row stays, dimmed, with "Done". |
| The user works on the canvas | The list does not follow the canvas. Selecting an occurrence's instance on the canvas does not highlight its row or make it active. | No effect on the list. |
| Keyboard focus leaves the panel | No effect on the list. N, P, and Space go to Figma. | No effect. |

After any of these, the list shows the same groups and rows as before, with the same collapse state, except after "Scan options" and a new scan; only its scroll position and highlighted row may have changed.

## Interactions with other systems

**Figma undo history.** Nothing the list does is recorded in Figma's undo history. Collapsing, expanding, and the highlight are panel state only.

**Pages and page loading.** Every page is loaded when the plugin opens, so rows from any page can be shown and clicked. The meta line uses page names as they were at scan time; leading spaces collapse in the panel's text.

**Containers and nested instances.** The meta line names the nearest frame, section, component, component set, or page around the instance; groups and other wrappers are skipped. An instance placed directly on a page has the page as its parent context, so its meta line names the page twice ("↳ WIP · ↳ WIP"). Subgroups split by parent context group by the container's name, so same-named containers in different places merge into one subgroup. Occurrences nested inside other instances are never listed; see [running a scan](../scan/running-a-scan.md).

**Hidden and locked layers.** Rows do not show whether the instance is hidden or locked. They are listed like any other.

**Edit permissions.** The list only reads what the scan reported. Not determined: whether a view-only user can reach the workspace at all.

**Multiplayer.** A collaborator's edits do not change the list until the next scan, except that a background check can mark an occurrence done.

**Session persistence.** Which groups are collapsed lasts for the plugin session and survives "Rescan", keyed by component set name; "Scan options" clears it. Subgroup collapse is reset by every scan. Scroll position is not kept at all beyond the next redraw. Nothing is saved.

**Window size and layout.** The list takes 42% of the workspace's width by default, adjustable with the [panel splitter](../foundations/plugin-window.md), and never narrower than 240 pixels. It scrolls on its own, independently of the details pane, with the rail pinned to its top. Titles, meta lines, and chips wrap; subgroup labels are cut off with an ellipsis. Below a panel width of about 540 pixels the workspace's two panes stack, list above details (not confirmed by hand).

## Edge cases

- **The active row is hidden.** After Next or Previous moves into a collapsed group or subgroup, or a swap advances into one, the active occurrence has no visible row. Only the rail shows it. On the reference page, moving past "CTA" lands on the first Table cell occurrence, inside the collapsed "Column" subgroup.
- **The active row is scrolled out of view.** Clicking a row lower down the list jumps the list to the top, so the row just clicked is out of view.
- **Every occurrence repaired.** Each clean result removes a row. When the last one goes, the list shows "No high-confidence missing variants found.", although the scan did find occurrences and the user repaired them. The N, P, and Space shortcuts stop working, because the panel holds no occurrences.
- **A group shrinks to 40.** Subgroups are recalculated on every redraw from the occurrences still listed. Repairing occurrences in a group of 41 drops it to 40, and the subgroups disappear: the rows are shown directly under the group header.
- **One occurrence with no missing pairs.** An occurrence whose reconstructed pairs are all available has the signature "Missing variant". It shows no chips itself, but its presence gives every other row in its group chips.
- **Duplicate rows.** Under "Selection", if the user selected both a frame and an instance inside it, the scan inspects that instance twice and the list shows two identical rows, both highlighted when active, both counted in the group's total. Read from the code, not confirmed by hand.
- **A failed scan with some findings.** If a scan fails after occurrences have arrived, the workspace shows them in the order found, not sorted, so groups may not be alphabetical and a set's occurrences may be split across more than one place. See [running a scan](../scan/running-a-scan.md).
- **Clicking the active row.** It redraws the list at the top, runs Go to again, and puts the selected replacement back to the suggestion.

## Open questions and verification

- The first click on a subgroup header does nothing visible; the second expands it. On the reference page, "Column" needs two clicks to open, and needs two again after every Rescan. Likely a bug: the default "collapsed" state and the toggle disagree (`ui.html` lines 1513–1514 read an unset state as collapsed; line 1723 toggles an unset state to collapsed).
- Nothing scrolls the active row into view or expands the group or subgroup that hides it. The code for both, and for a "return to active" button, exists (`scrollActiveRowIntoView`, `expandActiveContainers`, `updateActiveRowVisibility`, `ui.html` lines 1809–1873) but is never called, and the button is never drawn. Likely a bug or unfinished work; the requirements ask for the active item to stay findable in long lists.
- Almost every action redraws the list scrolled to the top. Likely a bug for long lists: the user loses their place after each click. Not confirmed by hand.
- Collapsing a group or subgroup, or showing the excluded-instances table, keeps the list's scroll but resets the details pane's scroll. Read from the code, not confirmed by hand.
- Group done counts never include repaired occurrences, because those are removed. Possibly a product call; see [confirm and apply](../repair/confirm-and-apply.md#open-questions-and-verification).
- After every occurrence is repaired, the list says "No high-confidence missing variants found." Likely misleading copy for that situation.
- Chips inside a subgroup split by signature repeat the subgroup's label. Possibly redundant by design.
- An instance placed directly on a page shows the page name twice in its meta line. Read from the code, not confirmed by hand.
- Duplicate rows from overlapping selections were read from the code, not confirmed by hand.
- Whether Space on a focused group header or row is fully suppressed (so the header does not also toggle) was read from the code, not confirmed by hand.
- The stacked layout below about 540 pixels wide was read from the CSS, not confirmed by hand, and is not described in [the plugin window](../foundations/plugin-window.md).

Verified against missing-component-variants commit `96a9abc`
