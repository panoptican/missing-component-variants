# The occurrence model

## Summary

The occurrence model is what the plugin means by a missing variant occurrence: how it recognizes one among the instances it inspects, how it rebuilds the properties the deleted variant had, how it decides which existing variant to suggest instead, and how occurrences are ordered and told apart. Every scan, every background check, and the re-inspection after every swap use the same rules, which are described here once. Other documents link here for what "missing variant", "Deleted variant", "Missing value", the match score, and the ★ mean.

## The simple case

A designer deletes a variant from a component set, say `Size=lg, Type=Badge, Color=Error` from Badge, while instances of it remain in the file. Figma does not delete those instances. Each keeps pointing at a detached copy of the deleted variant, named after the set and the old values with slashes (`Badge/lg/Badge/Icon trailing/Error`). On the canvas the instance still looks as it did, but its variant properties can no longer be read and Figma offers no variant picker for it.

The plugin finds each such instance, looks up the component set by the name before the first slash, and lists the instance as a missing variant occurrence under that set. It pairs the old values with the set's current properties, marks which pairs no longer exist, scores every current variant by how many pairs it still has, and stars the best one as the suggested replacement.

## Recognizing an occurrence

Each candidate instance is checked in this order. The first rule that applies decides its classification, and only `missing-variant` occurrences are listed in the results. All the others are excluded instances, counted in the footer described in [excluded instances](../results/excluded-instances.md). The reason text is shown there exactly as below.

| Check | Classification | Reason shown |
| --- | --- | --- |
| Reading the instance's variant properties fails with an error mentioning "component set" | `missing-main-component` | "Excluded because this looks like a missing main component, not a missing variant." |
| Reading them fails with any other error | `unknown` | "Variant properties could not be read safely." |
| The instance has readable variant properties | `healthy-or-nonvariant-instance` | "Variant properties are readable, so this does not match the missing-variant orphan shape." |
| Its main component cannot be read (error mentioning "component set") | `missing-main-component` | as above |
| Its main component cannot be read (other error) | `unknown` | "Main component could not be read safely." |
| It has no main component | `missing-main-component` | "Excluded because the instance has no readable main component." |
| Its main component sits inside a component set, or has no slash in its name | `healthy-or-nonvariant-instance` (or `missing-main-component` if reading its component properties fails with a component-set error) | "Main component is still attached to a component source." |
| The main component's name has nothing before the first slash | `unknown` | "Orphan component name did not match the verified variant naming shape." |
| No component set in the file has the name before the first slash | `unknown` | "No component set with the parsed orphan name was found in this file." |
| That component set has no variants | `unknown` | "The matching component set has no enumerable sibling variants." |
| Otherwise | `missing-variant` | "High-confidence missing variant: orphan component plus matching component set and valid siblings." |

Three consequences follow from these rules, and each shows up in the reference file:

- **The component set must be in this file.** The set is found by name among the local component sets of every page. If the set lives in a library, or has been deleted or renamed, the instance is `unknown`. On the reference file's WIP page, 18 instances of `Blog post card/Simple 01/Vertical/Desktop` and 2 of `Feed/Carousel layout 02/…` are `unknown` because no set named "Blog post card" or "Feed" exists.
- **A component set name with a slash never matches.** The name is cut at the first slash, so an orphan of a set called `Buttons/Button` would be looked up as "Buttons". The reference file has nine such set names.
- **Any detached-looking component with a slash in its name is treated as a deleted variant.** A healthy instance of a library component named `Contact page header/Form` matches the shape (Figma reports no parent for it) and is listed as `unknown` rather than healthy.

When two component sets in the file share a name, the first found, in page order, is used for every occurrence of that name.

> Technical note: the plugin identifies the deleted variant's copy by three facts: it is a component, it has no parent, and its name contains a slash. Figma gives library components no parent in this sense too, which is why the library component above matches.

## Reconstructing the missing properties

The values after the first slash of the orphan name are paired, in order, with the component set's variant properties, in the order the set defines them. The first value goes with the first property, the second with the second, and so on. Values left over after the last property are paired with placeholder properties that the UI calls "Deleted variant". Empty values (two slashes in a row) are dropped before pairing.

Each pair then gets a status, shown in the details pane's "Missing variant" section and, for the non-available ones, as chips on result rows:

- **"Missing property"** (red): there is no current property in that position. The property name shows as "Deleted variant".
- **"Missing value"** (amber): the property exists, but no current variant has that value for it. When no current variant has any value for the property, every value counts as available.
- **"Available"**: at least one current variant has that value for that property.

The pairing is by position, not by meaning. It is right when the set's properties have kept their order and number since the variant was deleted. When properties were added, removed, or reordered, values land on the wrong property. In the reference file, Table cell now has two properties (Type, State), and its orphans are named `Table cell/Text/md/Default`. The plugin reads this as Type=Text (missing value), State=md (missing value), and "Deleted variant"=Default (missing property), when the original was evidently a type, a size, and a state. The same shift appears on Badge and Badge group.

> Technical note: the property order comes from the component set's property definitions. The orphan name's value order is whatever Figma wrote when the variant was deleted. Nothing in the file records which value belonged to which property, so position is the only link available.

## Suggesting a replacement

Every variant in the set is given a match score: how many of the reconstructed pairs it has exactly, by property name and value. "Deleted variant" pairs never match anything. The variant with the highest score is the suggested replacement. Ties go to the set's default variant (the first variant, as Figma defines it), then to whichever comes first in the set. The ★ in the replacement picker marks the suggestion, and hovering it shows one of two explanations:

- "{k} of {n} missing variant properties match. Ties prefer the default variant, then document order."
- "No reconstructed properties were available. Suggestion falls back to default variant, then document order."

When nothing matches, the suggestion is simply the default variant, with a score of 0. In the reference file every Table cell occurrence is suggested `Type=File type icon, State=Default` with a score of 0 of 3, because positional pairing put "Default" under "Deleted variant" instead of State.

The suggestion is worked out once per scan and does not change if the set changes before the next scan. How it is shown and chosen is in [the replacement picker](../repair/replacement-picker.md).

## Telling occurrences apart

- **Identity.** An occurrence is identified by its layer's id. Done state, the active occurrence, and duplicate removal all use the id, so an occurrence keeps its done state across rescans for as long as the layer exists.
- **Name.** The row and rail show the instance's layer name, which is often the same as the component set's name ("Badge", "Table cell"). Most rows in a group therefore have the same title.
- **Context.** Each occurrence carries its page, the nearest frame, section, component, component set, or page around it (its *parent context*), and its full layer path. Rows show "{page} · {parent context}".
- **Missing signature.** The sorted list of an occurrence's missing properties and missing values. Occurrences with the same signature pointed at the same deleted variant. All 52 Table cell occurrences on the reference page share one signature.
- **Queue order.** When a scan completes, occurrences are sorted by component set name (alphabetical, as the panel's language sorts it), then by the page's position in the file, then by the order the scan met them on the page. During a scan, before sorting, they are held in the order found.

## Re-inspection

The same classification runs again, on one layer, after a swap and for the background check when Next leaves an occurrence. Re-inspection reads the layer fresh, so it sees edits made since the scan: an instance swapped by hand to a valid variant re-inspects as healthy, and a deleted layer counts as no longer broken. Re-inspection only answers "is this still a missing variant?"; it does not update the occurrence's reconstructed properties, suggestion, or context in the panel.

## Cancel and interrupt

Classification itself is not something the user interacts with; these rows say how the model responds to each event.

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | No effect. | A scan, if it could be canceled, would keep the occurrences classified so far. A single classification is not interruptible. |
| Another plugin action | No effect. | No effect on a classification in progress. |
| Undo or redo | No effect on what the panel holds. | A re-inspection after an undo sees the restored state. |
| A request fails | Not applicable. | A read error during classification becomes an `unknown` or `missing-main-component` verdict, not a failure. |
| The plugin is closed or run again | All classifications are lost and redone by the next scan. | Abandoned. |
| The target changes elsewhere | The panel keeps the reconstruction and suggestion from the scan until the next scan. | A re-inspection reads the change. |
| The user works on the canvas | No effect. | No effect. |
| Keyboard focus leaves the panel | No effect. | No effect. |

## Interactions with other systems

**Figma undo history.** Classification reads only and adds nothing to the history.

**Pages and page loading.** The component set lookup searches every page, which is possible because all pages are loaded when the plugin opens.

**Containers and nested instances.** Only candidates (instances not inside other instances) are classified. A missing variant nested inside another instance is never found. A missing variant inside a main component is found, because main components are searched like frames.

**Hidden and locked layers.** Hidden and locked instances are classified like any other.

**Edit permissions.** Classification only reads.

**Multiplayer.** A collaborator who restores or renames a component set changes the lookup for the next scan or re-inspection.

**Session persistence.** Nothing here is stored beyond the scan that produced it.

**Window size and layout.** No interaction.

## Edge cases

- **Values containing slashes.** A deleted variant whose value contained a slash splits into extra values, which shift every later pairing by one.
- **More properties than values.** Trailing properties get no pair and are not shown.
- **An instance of a variant whose set was renamed after the deletion.** The orphan name keeps the old set name, so the instance is `unknown`.
- **A variant restored by re-adding the same values.** The orphan still points at the old copy, so the instance is still listed until it is swapped.

## Open questions and verification

- Positional pairing misassigns values in the reference file (Table cell, Badge, Badge group), which makes the suggestion fall back to the default variant with a score of 0. Confirmed against the reference file through the plugin's own logic, not in the panel. Likely worth treating as a defect, or at least a product call on how much to trust the reconstruction.
- Component set names with slashes cannot be matched. Read from the code; the reference file has such sets, but no orphans of them were present to confirm.
- A healthy library component whose name contains a slash is classified `unknown`. Confirmed on the reference file (`Contact page header/Form`).
- Which of two same-named component sets is used was read from the code (first found in page order), not confirmed by hand.

Verified against missing-component-variants commit `96a9abc`
