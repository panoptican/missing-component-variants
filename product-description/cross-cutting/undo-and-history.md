# Undo and history

## Summary

The plugin has no undo of its own. It relies on Figma's undo history, and the only thing it puts there is a swap. Go to changes the current page, the file's selection, and the viewport, none of which Figma records as undo steps, and scans change nothing in the file. The plugin does not listen for Cmd+Z or Shift+Cmd+Z, so when the user undoes or redoes a swap, or anything else, the file changes and the panel does not. This document collects what Cmd+Z and Shift+Cmd+Z do to the file and what the panel shows afterwards. The swap itself is described in [confirm and apply](../repair/confirm-and-apply.md).

## The simple case

The user swaps an occurrence and gets a clean result. The repaired row leaves the results list, the next unresolved occurrence becomes active, and the canvas moves to it. The status line reads "Applied. Use Cmd+Z to undo." until that Go to finishes, a few milliseconds later, and then shows the finding count, so the user may never read the hint.

The user decides the swap was wrong and presses Cmd+Z with the canvas focused. Figma restores the instance to its broken state. The panel does not change: the occurrence is still done, still missing from the list, and the occurrence after it is still active. The panel does not offer the restored occurrence again until the user presses "Rescan", which finds it again, dimmed, with both the "Done" and the "Still detected" badges.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> swapped : clean result (done, removed from the list)
    swapped --> undone : Cmd+Z in Figma (file restored, panel unchanged)
    undone --> swapped : Shift+Cmd+Z in Figma (file re-swapped, panel unchanged)
    undone --> relisted : Rescan (listed again, "Done" and "Still detected")
    relisted --> unresolved : Mark not done or Space
    unresolved --> swapped : swap again
```

### Start

An undo starts in Figma, not in the panel: Cmd+Z (Ctrl+Z on Windows) or Edit > Undo, with Figma's keyboard focus. The panel has no undo control and does not handle Cmd+Z itself. Whether Cmd+Z pressed while the panel has keyboard focus reaches Figma at all was not checked; see [Open questions](#open-questions-and-verification).

### End at once

Undo never waits on the plugin. Figma applies it to the file at once, and the plugin is not told. Nothing in the panel redraws.

### Become pending

Not applicable. The plugin sends no request when the user undoes.

### While pending

Not applicable.

### Settle

The panel keeps showing what it last knew. What it shows depends on what was undone:

- **A swap with a clean result.** The instance is broken again. The panel still counts it as done and has removed it from the results list, so neither Next, Previous, nor any row reaches it. The finding count on the status line does not include it. A rescan lists it again with "Done" and "Still detected", and Next and Previous skip it because it is still done; "Mark not done" or Space makes it unresolved. See [done state](../results/done-state.md) and [rescan](../scan/rescan.md).
- **A swap that was still detected.** The instance goes back to its original broken variant. The panel still lists it as unresolved, which happens to be right, though the details pane does not know the swap was made or undone.
- **Several swaps.** Each Cmd+Z restores an earlier swap, newest first, if each swap is its own step (see the technical note below). The panel shows none of them.

> Technical note: the plugin swaps with Figma's `swapComponent` and never calls `figma.commitUndo()`. Figma's plugin documentation says plugin changes are not committed to the undo history as separate steps unless the plugin calls it. So it may be that several swaps made in one plugin session undo together, or that the boundary falls somewhere else. This must be checked by hand before the claim is relied on.

## Redo

Shift+Cmd+Z (Ctrl+Shift+Z on Windows) re-applies an undone swap. The plugin does not notice this either. After a redo that follows a plain undo, the panel's state (done, removed) happens to match the file again. After a redo that follows a rescan, the row still shows "Done" and "Still detected" although the instance is no longer broken; the next rescan drops it, because it then inspects as healthy. A background check does not correct this, because Next only checks the occurrence it leaves, and leaving a done occurrence still marks it done.

## Undoing other edits

While the panel is open, Cmd+Z can just as well undo something the user did on the canvas, or before running the plugin. The plugin finds out only when it next reads the layer (Go to, the background check, a swap) or rescans:

- **Undoing the deletion of a listed instance** brings the layer back with the same id. Go to, the background check, and the swap work on it again. If Next's background check had already marked it done while it was deleted, it stays done.
- **Undoing a hand fix** makes the instance broken again. If the background check had marked it done, it stays done; a rescan shows "Done" and "Still detected".
- **Undoing a change to the component set** (a rename, a deleted variant) restores what the scan read. The plugin's suggestion and variant table, computed at the scan, are right again. A variant brought back by undo keeps its id, so a swap to it that had failed with "Repair failed: Replacement variant is no longer available." now works.

How each of these looks before the undo is in [file changes during a session](file-changes-during-a-session.md).

## What is not an undo step

- **Go to.** Switching the current page, replacing the file's selection, and zooming are not recorded by Figma. Cmd+Z after Go to undoes the last edit, not the navigation, and the plugin offers no way back to where the user was.
- **Scans.** A scan only reads.
- **Everything in the panel.** Done state, the active occurrence, the selected replacement, arming, collapsing, the splitter, and the panel size live in the panel and are not part of the file.
- **The plugin's hidden-layer setting.** At the start of every scan the plugin tells Figma's plugin runtime to skip hidden layers inside instances. This is a setting of the plugin's own connection to the file, not a change to the file: it is not saved, it adds no undo step, collaborators do not see it, and it ends when the plugin closes. Its only visible effect is that hidden layers inside instances are left out of the "skipped nested contents" count in the [excluded instances](../results/excluded-instances.md) footer.

> Technical note: the setting is `figma.skipInvisibleInstanceChildren = true`, set in `runScan` and never set back.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | No effect on undo. A rescan after an undo uses the remembered scope, and with "Selection" scans whatever is selected at that moment, which after Go to is a single instance. | Not applicable. |
| Occurrence state | Undo does not change it. A repaired occurrence stays done after its swap is undone, and is listed again only by a rescan, with "Done" and "Still detected". | Not applicable. |
| Replacement selection | No effect. Undo does not change the selected replacement or the armed state. | Not applicable. |
| Keyboard focus | With the canvas focused, Cmd+Z undoes in Figma. With a button in the panel focused, whether Cmd+Z reaches Figma was not checked; the panel itself ignores it. Page checkboxes are only on scan options, where there is nothing of the plugin's to undo. | Not applicable. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Undo is the only way to take back a swap; "Cancel" beside an armed swap withdraws it before anything is changed. The panel does not handle Escape. | Not applicable: undo is never pending. |
| Another plugin action | Clicking a row, Next, Previous, or Go to after an undo works from the panel's stale state. Go to on a restored instance still works, because the layer keeps its id. | Not applicable. |
| Undo or redo | As described above. Repeated undos go further back through Figma's history, including edits made before the plugin ran. | Not applicable. |
| A request fails | Undo has no plugin request to fail. A later swap or Go to on a layer whose creation was undone fails with "Repair failed: Target node is no longer an instance." or "Node no longer exists." | Not applicable. |
| The plugin is closed or run again | Swaps stay in Figma's history and can be undone after the plugin closes. Running the plugin again finds undone swaps as ordinary occurrences, without "Done" or "Still detected", because done state does not outlast the plugin session. | Not applicable. |
| The target changes elsewhere | A collaborator's undo changes only their own edits; it does not undo the user's swaps. Either way the plugin finds out on the next read or rescan. | Not applicable. |
| The user works on the canvas | Undo in Figma is canvas work; the plugin does not listen for it. | Not applicable. |
| Keyboard focus leaves the panel | Clicking the canvas gives Figma focus, so Cmd+Z then undoes in Figma. | Not applicable. |

## Interactions with other systems

**Figma undo history.** As above: only swaps enter it, and the plugin neither reads nor writes it otherwise.

**Pages and page loading.** After a clean result the plugin's Go to may move to another page before the user presses Cmd+Z. The undone instance is then on a page the user is not looking at. Whether Figma's undo switches back to that page was not checked.

**Containers and nested instances.** Undoing a swap restores the instance's previous contents, including any nested instances and overrides; that is Figma's own behavior.

**Hidden and locked layers.** The plugin's hidden-layer setting is described above. Undo does not involve it.

**Edit permissions.** A user without edit access has no swaps to undo. Not determined whether such a user can swap at all.

**Multiplayer.** Figma's undo history is per user. The user can undo their own swaps; a collaborator cannot undo them with Cmd+Z.

**Session persistence.** Undo steps belong to Figma and outlast the plugin session. The plugin's record of what it swapped does not.

**Window size and layout.** No interaction.

## Edge cases

- **Undo with nothing active.** After the last clean result nothing is active and "Applied. Use Cmd+Z to undo." stays on the status line, because no Go to follows. This is the one case where the hint lasts.
- **Undo, then swap the same occurrence again.** Only possible after a rescan lists it. The swap works like any other and adds a new undo step.
- **Undo past the plugin's swaps.** Further undos reach edits made before the plugin ran. If one of them was the deletion of the variant that made an occurrence, undoing it brings the variant back. Whether the instance then reattaches to it, or keeps pointing at the detached copy and stays listed, was not checked. Re-adding a variant with the same values by hand does not reattach it; see [the occurrence model](../foundations/occurrence-model.md#edge-cases).
- **Undo during a scan.** The scan reads layers as it reaches them, so an undo during a scan affects only the layers not yet inspected.

## Open questions and verification

- The plugin never calls `figma.commitUndo()`. Whether each swap is its own undo step, or several swaps in one plugin session undo together, was not checked. High consequence: it decides what one Cmd+Z takes back.
- Whether Cmd+Z reaches Figma while the panel has keyboard focus was not checked. If it does not, the user must click the canvas before the hint "Applied. Use Cmd+Z to undo." can be followed.
- "Applied. Use Cmd+Z to undo." is replaced by the finding count as soon as the plugin's own Go to on the next occurrence succeeds, so it may only flash. Likely a bug; it is the plugin's only undo guidance. See [confirm and apply](../repair/confirm-and-apply.md#open-questions-and-verification).
- After an undo, the panel keeps the occurrence done and removed with no way to reach it short of a rescan. Possibly a product call, since the requirements rule out custom undo, but the panel gives no sign that it is now out of step with the file.
- Whether Figma's undo switches to the page of the undone swap was not checked.
- Whether undoing a variant's deletion reattaches its broken instances was not checked.
- That the hidden-layer setting has no effect on the file was read from Figma's API documentation and the code, not confirmed by hand.

Verified against missing-component-variants commit `96a9abc`
