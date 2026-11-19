# File changes during a session

## Summary

The plugin never listens to the file. It does not watch the file's selection, the current page, or edits to layers, whether made by the user on the canvas or by a collaborator. Everything the panel shows (the occurrences, their names and context, the reconstructed properties, the variant table, the suggestion, the page checklist, the selection count) is what the plugin read at launch or at the last scan. The plugin reads the file again in only three places: Go to, the background check that Next asks for, and a swap, each about one layer, fresh, at the moment it runs. A rescan reads everything again. This document walks through each kind of change and what the user sees, and points to the document that owns each behavior.

## The simple case

The user scans the current page and finds twelve Badge occurrences. While working through them they notice one in a corner of the canvas, right-click it, and swap it by hand to a valid variant. The panel still lists it as unresolved, with the same missing properties. If the user later moves past it with Next, the background check finds it healthy and marks it done without a word. If they reach it with Previous or a row click instead, it stays unresolved, and pressing "Confirm swap" and "Apply swap to …" replaces their hand fix with the plugin's selected replacement and reports a clean result.

> Technical note: the main thread registers no `figma.on("selectionchange")`, `"currentpagechange"`, or `"documentchange"` handlers. Its only listener is `figma.ui.onmessage`.

## The interaction, event by event

There is no operation of its own here: the change happens in Figma, and the plugin meets it the next time it reads the layer.

```mermaid
stateDiagram-v2
    [*] --> listed : scan
    listed --> stale : layer or set changed in the file (panel unchanged)
    stale --> stale : row click, Previous (Go to reads the layer; panel unchanged)
    stale --> done : Next leaves it and the check finds it deleted or not broken
    stale --> failed : swap refused ("Repair failed: …")
    stale --> listed : Rescan (read afresh)
```

### Start

The change is made on the canvas, in the layers panel, or by a collaborator. The panel is not told.

### End at once

Nothing in the panel changes. Row titles, row context, the rail, the details pane, group counts, and the finding count all keep their scan-time values.

### Become pending

The plugin notices only when it sends one of these requests, each of which reads the layer by id at the moment the main thread handles it:

- **Go to** (a row click, the rail's "Go to", Next, Previous, advancing after a swap). See [queue navigation](../results/queue-navigation.md).
- **The background check**, for the occurrence Next leaves. Previous and row clicks do not ask for one.
- **A swap**, which reads both the instance and the replacement variant. See [confirm and apply](../repair/confirm-and-apply.md).

### While pending

A few milliseconds, as for any of these requests; see [the operation model](../foundations/operation-model.md#become-pending).

### Settle

What each request makes of each change is listed below. None of them updates what the panel displays about the occurrence; only the status line, the done flag, or the list membership changes.

## Each kind of change

**The occurrence's instance is deleted.** Go to fails with "Node no longer exists." on the status line, but the row has already become active, so the details pane describes a layer that is gone. When Next leaves it, the background check marks it done without any message. A swap fails with "Repair failed: Target node is no longer an instance." A rescan no longer lists it. Done state for its id is kept but never shown again.

**The instance is detached or turned into something else.** If the layer keeps its id, Go to selects it, the background check marks it done, and a swap fails with "Repair failed: Target node is no longer an instance." If Figma gives the detached layer a new id, it behaves as deleted. Which happens was not checked.

**The instance is fixed by hand.** Swapped to a valid variant on the canvas, it is still listed as unresolved with the old details. Next's background check marks it done when Next leaves it. Previous, a row click, and the rail's "Go to" do not check, so it stays unresolved. Swapping it from the panel overwrites the hand fix with the selected replacement and reports a clean result. A rescan drops it, because it now inspects as healthy.

**The instance is moved, grouped, or renamed.** Go to finds it wherever it now is, switching pages if needed. The row's title, its "{page} · {parent context}" line, the rail, the "Context" path, and its place in queue order keep their scan-time values until a rescan. See [the results list](../results/results-list.md).

**The replacement variant is deleted.** The variant table still lists it, and it may still be the suggested and selected replacement. A swap to it fails with "Repair failed: Replacement variant is no longer available." Choosing another variant in the [replacement picker](../repair/replacement-picker.md) and swapping again works. Healthy instances of the deleted variant become new missing variant occurrences, found only by a rescan.

**A variant is renamed or its values are changed.** The swap finds the variant by id, so it still works, and uses the variant as it now is. The variant table, the armed button's "Apply swap to {variant name}", and the match scores still show the old name and values.

**Variants are added to the component set.** They are not in the variant table and cannot be chosen until a rescan. The suggestion and match scores do not take them into account. A new variant with exactly the deleted values does not repair anything by itself; the occurrence still points at the detached copy. See [the occurrence model](../foundations/occurrence-model.md#edge-cases).

**The component set is renamed or deleted.** Re-inspection looks the set up by name again, so it no longer finds it, and classifies the occurrence as `unknown`. The background check treats that as "not a missing variant any more" and marks the occurrence done when Next leaves it, although the instance is still broken. A swap still works if the chosen variant exists, because the variant is found by id. A rescan lists such instances under the excluded instances, not as occurrences; see [excluded instances](../results/excluded-instances.md).

**A component set is restored or renamed to match.** Instances that were `unknown` because no set of that name existed become occurrences at the next rescan, not before.

**A page is added, renamed, or deleted.** The page checklist on scan options is a snapshot from launch: a new page cannot be ticked, a renamed page keeps its old name, and a deleted page is skipped by "Whole file" scans. Rows keep the page name from the scan. Deleting a page deletes its occurrences' instances, with the results above. See [scan options](../scan/scan-options.md#cancel-and-interrupt).

**A layer is copied.** The copy is a new layer with a new id. It is not listed until a rescan, and done state does not carry over to it.

## Selection and current page

**The file's selection changes.** The "Selection" card's count and whether it is disabled were read at launch and never change; see [scan options](../scan/scan-options.md). "Start scan" and "Rescan" with "Selection" scan whatever is selected at the press. Every Go to replaces the file's selection with the one instance it navigated to, so pressing "Rescan" with the "Selection" scope after navigating scans only that instance, and the list shrinks to at most one occurrence. See [rescan](../scan/rescan.md).

**The current page changes.** "Current page" scans, and the "Selection" lookup, use the page current at the press. After Go to switches pages, or after the user switches pages on the canvas, "Rescan" with "Current page" scans that page rather than the one first scanned.

**The user navigates on the canvas.** The panel does not notice. The next Go to (including the one that follows a clean result) moves the canvas back to an occurrence, replacing the user's own selection and zoom.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | "Selection" and "Current page" mean whatever is selected or current at the press of "Start scan" or "Rescan", which Go to may have changed. "Whole file" uses the launch-time page list. | A change made during a scan affects only the layers and pages not yet inspected. |
| Occurrence state | Next and Previous skip done occurrences, so a change to one is noticed only by a rescan, or by a background check if the user makes it active and then presses Next. An unresolved one is checked whenever Next leaves it. | A background check answer that arrives after the change marks the occurrence done if it was deleted, fixed, or its set renamed. |
| Replacement selection | The selected replacement is the scan-time suggestion and may be a variant that no longer exists or has changed. | A swap reads the variant fresh; if it is gone the swap fails. |
| Keyboard focus | Editing on the canvas moves keyboard focus to Figma, so N, P, and Space then go to Figma. See [keyboard and focus](keyboard-and-focus.md). | No effect. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Nothing to cancel; the plugin does not react to changes. The panel does not handle Escape. | Requests that read the layer cannot be withdrawn. |
| Another plugin action | Each Go to, background check, or swap reads the layer fresh; nothing else does. | As in [the operation model](../foundations/operation-model.md#settle): the answer is applied when it arrives. |
| Undo or redo | Undo is a change like any other and is noticed in the same way. See [undo and history](undo-and-history.md). | Same. |
| A request fails | A change can turn a request into a failure: "Node no longer exists.", "Repair failed: Target node is no longer an instance.", "Repair failed: Replacement variant is no longer available." | The panel stays as it was, apart from the status line. |
| The plugin is closed or run again | Running the plugin again reads everything afresh, including the selection count and page list. | Abandoned. |
| The target changes elsewhere | As described above. | A change that lands between the press and the main thread's read is seen; one that lands after it is not. |
| The user works on the canvas | As described above. | No effect on a pending request. |
| Keyboard focus leaves the panel | Changes do not depend on focus. | No effect. |

## Interactions with other systems

**Figma undo history.** The plugin's own edits are swaps only. Undoing a collaborator's or the user's edits affects the plugin exactly as making them did.

**Pages and page loading.** All pages are loaded at launch, so Go to and re-inspection can reach any page, including one added after launch. Only the page checklist is limited to launch-time pages.

**Containers and nested instances.** Moving an occurrence into a container keeps it reachable; Go to then zooms to the new container. The scan never looks inside instances, so an occurrence that ends up nested inside another instance is no longer found by a rescan.

**Hidden and locked layers.** Hiding or locking an occurrence changes nothing the plugin checks. Go to selects it and the swap applies regardless.

**Edit permissions.** Not determined: how a swap behaves when the user's access changes during the session.

**Multiplayer.** A collaborator's changes are handled exactly like the user's own: invisible to the panel until the next read of that layer or the next rescan. The plugin shows no presence, conflict, or "changed by someone else" signal.

**Session persistence.** Done state is keyed by layer id, so it follows a layer through moves and renames, is lost for a layer that is deleted, and never applies to a copy.

**Window size and layout.** No interaction.

## Edge cases

- **A deleted instance is still active.** The details pane keeps describing it and "Confirm swap" can still be armed; only the swap's failure says it is gone.
- **Next marks a still-broken occurrence done.** When its component set was renamed or deleted, as above.
- **Rescan after a hand fix.** The fixed occurrence drops out of the list; any done mark it had is never shown again.
- **A collaborator repairs the same occurrence.** The user's swap still succeeds and replaces the collaborator's choice.

## Open questions and verification

- The background check marks an occurrence done when its component set has been renamed or deleted, because the re-inspection then says `unknown` rather than "missing variant". The requirements say an occurrence should be auto-checked only "if the orphan missing-variant shape is gone". Likely a bug.
- Swapping an occurrence that was already fixed by hand overwrites the fix without warning. Possibly a product call.
- Whether a detached instance keeps its layer id was not checked.
- Row titles, context, and the variant table go stale after renames and variant edits until a rescan. Read from the code, not confirmed by hand.
- Rescan with "Selection" after Go to scans only the navigated instance. Read from the code, not confirmed by hand; likely to surprise users who expect Rescan to repeat the first scan.
- How changes by a collaborator arrive in the plugin's reads (immediately, or after sync) was not checked.

Verified against missing-component-variants commit `96a9abc`
