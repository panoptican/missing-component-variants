# The replacement picker

## Summary

The replacement picker is the "Replacement" section of the details pane, where the user chooses which existing variant the active occurrence should be swapped to. It lists every variant in the occurrence's component set as a row in a table, with a column for each variant property and a "Match" column giving each variant's match score. The suggested replacement carries a ★ and starts as the selected replacement every time an occurrence becomes active; the user can click any other row to select it instead. Choosing a variant changes nothing in the file. It only decides what [confirm and apply](confirm-and-apply.md) will swap to.

## The simple case

The user makes a Badge occurrence active. Under "Replacement" the details pane says "Figma's instance-swap behavior is used to preserve overrides. Repair applies to this occurrence only." Below it is a table: a header row reading the set's property names and "Match", then one row per variant, 24 in all for Badge on the reference file's "↳ WIP" page. One row has a filled radio, a blue outline, and a ★ after its score: "Size=lg, Type=Badge, Color=Error", scoring "2/4". Hovering the ★ shows "2 of 4 missing variant properties match. Ties prefer the default variant, then document order."

The user decides a different color is right and clicks another row. Its radio fills and it gets the outline; the ★ stays where it was, on the suggestion. The details pane keeps its scroll position. The footer still reads "Confirm swap", which will now swap to the row the user chose.

If the user moves to another occurrence and comes back, the picker shows the suggestion selected again. The choice is not remembered per occurrence.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> suggested : an occurrence becomes active
    suggested --> other : click another row
    other --> other : click another row
    other --> suggested : click the ★ row
    suggested --> suggested : click the selected row (redraw only)
    other --> suggested : another occurrence becomes active, or the same one again
    suggested --> [*] : scan starts, Scan options
    other --> [*] : scan starts, Scan options
```

### Start

The picker is drawn whenever an occurrence is active. It shows, in this order:

- The "Replacement" heading and the note "Figma's instance-swap behavior is used to preserve overrides. Repair applies to this occurrence only."
- **A header row**: an empty cell above the radios, one cell per variant property, and "Match". The header is shown in small capitals and scrolls away with the table; it is not pinned.
- **One row per variant** in the component set, in the order the set holds them. Each row has a radio, one cell per property with that variant's value, and the match score.

The property columns are the variant property names in the order they are first met reading the variants from the top: every property of the first variant, then any property a later variant has that the first does not. A variant with no value for a column shows "—" in it. Values that do not fit are cut off with an ellipsis; hovering anywhere on a row shows the variant's full Figma name, such as "Size=lg, Type=Badge, Color=Error".

The "Match" cell reads "{k}/{n}": k is how many of the active occurrence's reconstructed properties the variant has exactly, and n is the number of reconstructed properties, "Deleted variant" pairs included. It reads "—" when the occurrence has no reconstructed properties (an orphan name with nothing after the set's name). The scoring rules are in [the occurrence model](../foundations/occurrence-model.md#suggesting-a-replacement); the picker shows the same numbers the suggestion was chosen by.

The suggested replacement's score is followed by a ★. Hovering the ★ itself shows the explanation worked out during the scan: "{k} of {n} missing variant properties match. Ties prefer the default variant, then document order." or "No reconstructed properties were available. Suggestion falls back to default variant, then document order." Hovering elsewhere on the row shows the variant's name.

The selected replacement's row has a filled radio and a brand-colored outline. Every time an occurrence becomes active, the selected replacement is reset to that occurrence's suggestion: on clicking a row (including the row that is already active), the rail's "Go to", Next, Previous, arriving at the next occurrence after a clean swap, and when a scan completes. Marking done, collapsing groups, and showing or hiding the excluded-instances table do not reset it.

### End at once

Clicking a row ends at once. Nothing is sent to Figma and nothing is recorded in the file.

- **Clicking a row that is not selected** selects it. If a swap was armed, it is disarmed, and the footer goes back to "Confirm swap".
- **Clicking the row that is already selected** changes nothing. An armed swap stays armed.

Either way the workspace is redrawn. The details pane keeps its scroll position, so the clicked row stays under the pointer. The results list does not: it jumps back to its top. The "Raw orphan component name" disclosure closes if it was open, and keyboard focus is lost with the clicked row.

The ★ never moves. It marks the suggestion, not the selection, so after choosing another row the table shows a filled radio on one row and a ★ on another.

### Become pending

Choosing a variant never becomes pending. It feeds the armed swap, which is pending in [confirm and apply](confirm-and-apply.md): the armed button names the selected replacement as "Apply swap to {variant name}", and the swap uses it.

### While pending

The picker stays live while a swap is armed and while a swap is in flight.

- **While armed**, choosing a different variant disarms; choosing the same one keeps it armed.
- **After "Apply swap to …" has been pressed**, choosing a variant changes the selection shown, but the swap already requested goes ahead with the variant it was sent with.

### Settle

The selection lasts until another occurrence becomes active, the same occurrence is made active again, a scan starts, or the user presses "Scan options". After a clean swap the next occurrence becomes active with its own suggestion selected. After a swap that is still detected or fails, the selection the user had is kept.

### Why the scores can mislead

The match score is computed against the reconstructed properties, which pair the orphan name's values with the set's properties by position, not by meaning. When the set's properties have changed since the variant was deleted, values land on the wrong property, and the scores reflect the wrong pairing. Two effects follow:

- **"Deleted variant" pairs count against every variant.** No variant has a "Deleted variant" property, so an occurrence with one such pair can never score {n}/{n}; the best any variant can reach is one short.
- **A value paired with the wrong property scores zero even when the right variant has it.** On the reference file, Table cell's set has two properties: Type, whose only value is "File type icon", and State, with "Default" and "Hover/selected". Every Table cell occurrence (orphan `Table cell/Text/md/Default`) is read as Type=Text, State=md, and "Deleted variant"=Default. Both rows in the picker score "0/3", and the ★ goes to "Type=File type icon, State=Default" only because it is the default variant. The orphan's "Default" was evidently a State value; paired correctly it would have scored, but positional pairing put it under "Deleted variant".

The ★ and the "Match" column are therefore a starting point, not a verdict. The "Missing variant" section above the picker shows the same pairing, so a user who reads it can see when values have landed on the wrong property.

### No sibling variants

When the occurrence's set has no variants, the picker shows "No sibling variants available." in place of the table, and the footer's "Confirm swap" is disabled because there is no suggestion to select. This cannot happen for a listed occurrence: the scan lists an instance as a missing variant occurrence only if its component set has at least one variant, and the suggestion is always one of those variants, so every listed occurrence has a table and a suggestion. A set whose variants are all deleted after the scan still shows the table from the scan; the swap then fails with "Repair failed: Replacement variant is no longer available."

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | No effect. The table lists the whole component set, wherever it is in the file, whatever the scope. | No effect. |
| Occurrence state | No effect. A done occurrence has the same table, suggestion, and scores as an unresolved one. Marking done or not done keeps the selected replacement. | Marking done or not done while armed keeps the swap armed and the selection unchanged. |
| Replacement selection | The suggested variant is selected each time an occurrence becomes active. Another variant is selected by clicking its row. None is selected only when the occurrence has no suggestion, which cannot happen for a listed occurrence. | Choosing a different variant while armed disarms. Choosing one after "Apply swap to …" has been pressed does not change that swap. |
| Keyboard focus | Each row is a button and can be reached with Tab. Enter on a focused row chooses it. Space does not: while there are findings, Space marks the active occurrence done or not done instead (see [done state](../results/done-state.md)). There are no arrow-key controls between rows. From the canvas, keys do nothing here. | No effect on a swap already requested. |

## Cancel and interrupt

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | There is no cancel for a choice; clicking the ★ row puts the suggestion back. The panel does not handle Escape. | "Cancel" beside an armed swap disarms but keeps the selected replacement. |
| Another plugin action | Clicking a row, Next, Previous, or the rail's "Go to" resets the selection to the new active occurrence's suggestion. "Scan options" and "Rescan" clear it until the next scan completes. | The same, and each also disarms. A swap already requested goes ahead with its variant. |
| Undo or redo | No effect. Choosing a variant is not in Figma's undo history, and the panel is not told about undo. | Undoing a swap does not change the picker; see [undo and history](../cross-cutting/undo-and-history.md). |
| A request fails | Choosing cannot fail. | A failed swap keeps the selection; see [confirm and apply](confirm-and-apply.md#settle). |
| The plugin is closed or run again | The selection is lost. | Abandoned. A swap Figma has already applied stays applied. |
| The target changes elsewhere | The table shows the set as the scan saw it. A variant added since is missing from it; a deleted variant is still listed and a swap to it fails with "Repair failed: Replacement variant is no longer available."; a renamed or re-valued variant shows its old values, and a swap to it uses the variant as it now is, since the swap goes by the variant's id. Scores and the ★ are not recomputed until the next scan. | The swap reads the variant fresh; see [confirm and apply](confirm-and-apply.md#cancel-and-interrupt). |
| The user works on the canvas | No effect. Selecting a variant on the canvas does not select it in the picker. | No effect. |
| Keyboard focus leaves the panel | No effect; the selection waits. | No effect. |

After any of these the user is still in the workspace. The selection is either the one they chose or the active occurrence's suggestion.

## Interactions with other systems

**Figma undo history.** Choosing a variant adds nothing to Figma's undo history. Only the swap does.

**Pages and page loading.** The component set can be on a different page from the occurrence; the table lists it all the same, and choosing a variant does not switch pages.

**Containers and nested instances.** The table lists the component set's own variants, its direct component children, and nothing nested inside them.

**Hidden and locked layers.** Hidden and locked variants are listed and scored like any other, and a hidden variant can be the suggestion.

**Edit permissions.** Choosing only changes the panel. Not determined: what happens when a user without edit access swaps.

**Multiplayer.** The table is a snapshot from the scan. A collaborator's changes to the set appear only after a rescan; until then the target-changes row above applies.

**Session persistence.** The selection is not kept per occurrence, across occurrences, or across scans. It is reset to the suggestion every time an occurrence becomes active.

**Window size and layout.** The table fills the details pane's width. The radio and "Match" columns take what they need; the property columns share the rest equally, so with many properties or a narrow pane the values are cut off with an ellipsis and only the row's tooltip shows them in full. A long table scrolls inside the details pane while the footer with the swap button stays pinned. The [panel splitter](../foundations/plugin-window.md#the-interaction-event-by-event) gives the details pane more room.

## Edge cases

- **Re-clicking the active occurrence's row.** Resets the selection to the suggestion and disarms, even though the occurrence did not change.
- **Two occurrences of the same set.** Both show the same table; only the scores and the ★ differ when their reconstructed properties differ. All 52 Table cell occurrences on the reference page share one signature, so their pickers are identical.
- **Ties.** Several rows can show the same top score; only one carries the ★, the default variant if it is among them, otherwise the first.
- **A row whose score is higher than the ★ row's.** Not possible: the suggestion always has the highest score.
- **Column order.** The columns follow the variants' own property order, while the reconstruction follows the set's property definitions. These normally agree; when they do not, the table and the "Missing variant" section list the properties in different orders.
- **"Hover/selected".** Table cell's State value contains a slash. The picker shows it as written; it matters to the orphan name only if a deleted variant had such a value (see [the occurrence model](../foundations/occurrence-model.md#edge-cases)).
- **Choosing a variant scrolls the results list to the top.** The details pane keeps its place; the results list does not. A user working down a long group loses their place in the list each time they pick a variant.
- **The selected state is visual only.** The radios are hidden from screen readers and the rows are plain buttons, so a screen reader cannot tell which variant is selected or which is suggested except by the ★ character in the row's text.

## Open questions and verification

- Choosing a variant redraws the workspace keeping only the details pane's scroll, so the results list jumps to the top. Likely a bug, or at least an inconsistency with the care taken to keep the details pane's scroll. ui.html:1734–1742.
- The selected replacement resets to the suggestion whenever the active occurrence's row is re-clicked or the rail's "Go to" is pressed, losing a choice the user made without moving to another occurrence. Possibly a product call. ui.html:1945–1952.
- The match score's denominator includes "Deleted variant" pairs, which no variant can match, so "{k}/{n}" understates every variant whenever there is one. Possibly a product call. ui.html:1589.
- Positional pairing makes the scores misleading on the reference file: every Table cell occurrence scores 0/3 on every variant, and its suggestion is the default variant by fallback. Confirmed against the reference file through the plugin's own logic, not in the panel.
- On Badge, the suggestion "Size=lg, Type=Badge, Color=Error" scores 2 of 4. Which two pairs matched was not recorded; whether the orphan's "Error" counted toward the score depends on the position it was paired with.
- "No sibling variants available." and the disabled "Confirm swap" are unreachable for listed occurrences. Read from the code (code.js:523–531, code.js:714–718), not confirmed by hand.
- Space on a focused variant row toggles done instead of choosing it, so keyboard users must use Enter. Rows have no radio semantics and no arrow-key movement. An accessibility gap. ui.html:1069–1072, ui.html:1597–1607.
- Whether the column order can differ from the reconstruction's property order in a real file was not checked.
- The requirements ask for replacement variants to be shown as property/value chips with raw names as fallback; the plugin shows a table with the raw name as a tooltip. The variants' chips are computed during the scan but not shown. A difference from the stated intent, probably deliberate.

Verified against missing-component-variants commit `96a9abc`
