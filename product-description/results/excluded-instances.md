# Excluded instances

## Summary

The excluded-instances footer is the last thing in the results list. It reports how many things the last scan looked at and did not list, as one line, "{N} excluded or unknown instances", with a "Show" link that opens a table of reasons and their counts ("Hide" closes it). It is a statistic only: the table cannot be clicked, and there is no way on `main` to see which instances are behind a count (browsing them is a [separate plan](../README.md#scope-decisions), out of scope here). The number is larger than its label suggests. It counts every candidate that was not listed, including every healthy instance, and adds a count of skipped nested contents that measures layers rather than instances. The footer changes nothing in the file.

## The simple case

A scan of the reference file's "↳ WIP" page completes. Below the four groups in the [results list](results-list.md), a small grey line reads "1687 excluded or unknown instances" with "Show" at the right. The page has 55 missing variant occurrences, so the footer appears to say that the plugin set aside about thirty times as many instances as it found.

The user presses "Show". The line's link changes to "Hide" and a table opens beneath it, one row per reason with its count at the right, largest first:

- "skipped nested contents" with 1519;
- one or two `healthy-or-nonvariant-instance` rows totaling 146, such as "healthy-or-nonvariant-instance · Variant properties are readable, so this does not match the missing-variant orphan shape.";
- "unknown · No component set with the parsed orphan name was found in this file." with 21;
- one `missing-main-component` row with 1.

Only the last two rows, 22 candidates, are instances that looked like missing variants and were set aside. The 21 `unknown` candidates are 18 `Blog post card/…` and 2 `Feed/…` instances whose component sets are not in the file, and one healthy library instance, `Contact page header/Form`, which the plugin mistakes for a deleted variant (see [the occurrence model](../foundations/occurrence-model.md#recognizing-an-occurrence)). The user presses "Hide" and the table closes. Nothing else in the panel changes, and the list keeps its scroll position.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> absent : scan completes, N is 0
    [*] --> closed : scan completes, N above 0
    closed --> open : Show
    open --> closed : Hide
    closed --> [*] : scan starts, or Scan options
    open --> [*] : scan starts, or Scan options
```

### Start

**What is counted.** When a scan completes, the panel holds two things from it: a verdict for every candidate the scan inspected (see [the occurrence model](../foundations/occurrence-model.md#recognizing-an-occurrence) for the rules), and a running count of skipped nested contents. N, the number on the footer, is:

- every candidate whose classification is anything other than `missing-variant`: `healthy-or-nonvariant-instance`, `unknown`, and `missing-main-component` alike; plus
- the skipped-nested-contents count.

Healthy instances are the bulk of the first part. Every instance of an ordinary component, and every instance of a variant that still exists, is a `healthy-or-nonvariant-instance` candidate and is counted as "excluded or unknown".

**What "skipped nested contents" counts.** The scan inspects only instances that are not inside another instance (see [running a scan](../scan/running-a-scan.md)). While it does, it adds up, for each scan root:

- for every candidate, the number of layers directly inside it (its immediate children, of any type, instance or not); and
- one for every instance it comes across that is inside another instance, at any depth.

So the number mixes two units, layers and instances, and counts some things twice: an instance that is an immediate child of a candidate counts once as a child layer and once as a nested instance. Layers deeper than the first level count only if they are instances. When a scan root is itself an instance (a selected instance under "Selection"), only its immediate children are counted, and nested instances inside it are not. On the reference page this count is 1519, against 223 candidates.

The footer's headline adds this layer count to the instance count and calls the total "instances".

**When the footer appears.** It is drawn below the last group whenever N is above 0, closed, with "Show". It is drawn below "No high-confidence missing variants found." too, so a scan that finds nothing still reports what it set aside. When N is 0 (the scan met no instances at all) there is no footer.

### End at once

- **"Show"** opens the reason table and changes the link to "Hide". The list is redrawn at the same scroll position; the details pane is redrawn too and scrolls back to its top.
- **"Hide"** closes the table and changes the link back to "Show", in the same way.

The table has one row per distinct reason, built when it is drawn:

- **"skipped nested contents"**, with the skipped count, when that count is above 0.
- **"{classification} · {reason}"** for each distinct pair among the candidates that were not listed, with how many candidates had it. The classification is shown as the code's own word (`healthy-or-nonvariant-instance`, `unknown`, `missing-main-component`) and the reason as the code's own sentence, for example "healthy-or-nonvariant-instance · Main component is still attached to a component source." The possible reasons are listed in [the occurrence model](../foundations/occurrence-model.md#recognizing-an-occurrence).

Rows are sorted by count, largest first; rows with the same count keep the order in which their reason was first met, with "skipped nested contents" ahead of the rest. Counts and the headline are plain numbers with no thousands separator ("1687", not "1,687"). The headline reads "1 excluded or unknown instance" when N is 1.

The rows are plain text. They cannot be clicked, focused, or hovered for more detail, and nothing on the footer explains what "skipped nested contents" means or what to do about it. The requirements asked for exactly that explanation, on hover or click ("Nested contents inside instances are skipped to avoid changing instance overrides. Select the main component to inspect its internals."), and for the count to be phrased as "Skipped nested contents of {n} component instances"; neither is present, and a test asserts that the earlier skip note has been removed.

Whether the table is open lasts until the next scan starts or the user presses "Scan options". Clicking rows, Next, Previous, marking done, choosing a replacement, and swapping all keep it open or closed as it was.

### Become pending

Never. The footer only shows what the panel already holds and asks nothing of the main thread.

### While pending

Not applicable. While another request is outstanding, "Show" and "Hide" still work.

### Settle

Not applicable. The footer's numbers are fixed when the scan completes and do not change until the next one. A swap, a background check, or "Mark done" does not change them.

## Modifiers

| Modifier | Set at the start | Changed while pending |
| --- | --- | --- |
| Scan scope | Decides which candidates and nested contents are counted. "Whole file" counts across every ticked page and can produce very large numbers. "Selection" with a single instance selected counts that instance's immediate children but none of the instances nested in it. | No effect. The footer shows the last completed scan. |
| Occurrence state | No effect. Done state and repairs do not change the footer. After a rescan, an occurrence repaired with a clean result is a healthy instance, so N grows by one for each one repaired. | No effect. |
| Replacement selection | No effect. | No effect; choosing a replacement keeps the table open or closed. |
| Keyboard focus | "Show" and "Hide" are buttons and can be reached with Tab; Enter presses them. While the list holds occurrences, Space marks the active occurrence done or not done instead of pressing them; when it holds none, Space presses them. Each press redraws the workspace, so focus is lost afterwards (see [keyboard and focus](../cross-cutting/keyboard-and-focus.md)). From the canvas, keys do nothing here. | No effect. |

## Cancel and interrupt

"Show" and "Hide" end at once, so "While pending" means while some other request is outstanding.

| Event | Before pending | While pending |
| --- | --- | --- |
| Cancel | Nothing to cancel; "Hide" closes the table. The panel does not handle Escape. | No effect. |
| Another plugin action | Clicking a row, Next, Previous, and the rail's "Go to" keep the table as it was, though the list jumps back to the top. "Rescan" replaces the counts with the new scan's and closes the table. "Scan options" closes it and leaves the workspace. | An answer that redraws the list keeps the table open or closed. |
| Undo or redo | No effect. The counts are from the scan and are not told about undo. | No effect. |
| A request fails | Not applicable. If a scan fails after some findings have arrived, the workspace shows a footer made only of the skipped-nested-contents count, because the per-candidate verdicts are only delivered when a scan completes. See [running a scan](../scan/running-a-scan.md). | Not applicable. |
| The plugin is closed or run again | The counts and the open state are lost. | Not applicable. |
| The target changes elsewhere | The counts describe the file as it was during the scan. Instances added, deleted, or fixed since are not reflected until the next scan. See [file changes during a session](../cross-cutting/file-changes-during-a-session.md). | No effect. |
| The user works on the canvas | No effect. Nothing in the footer refers to a layer, so it cannot be used to find excluded instances on the canvas. | No effect. |
| Keyboard focus leaves the panel | No effect. | No effect. |

## Interactions with other systems

**Figma undo history.** The footer records nothing and is not told about undo. A repaired instance was a missing variant when the scan ran, so it was never in the footer's count, and undoing its swap does not change the count either.

**Pages and page loading.** Counts cover only the pages in the scan's scope. Every page is loaded when the plugin opens, so no page is left out for being unloaded.

**Containers and nested instances.** Nested contents are the whole of the "skipped nested contents" row, with the counting rules above. Instances inside main components and component sets are candidates, not nested contents, so they appear in the classification rows. Broken instances nested inside other instances are never classified; they contribute to the skipped count as one nested instance each and nothing more, so the footer cannot tell the user that any exist.

**Hidden and locked layers.** Hidden and locked candidates are classified and counted like any other. Inside instances, the scan asks Figma to skip invisible layers when looking for nested instances, so hidden nested instances probably do not add to the skipped count. Not confirmed: whether hidden immediate children of a candidate are counted.

**Edit permissions.** The footer only shows counts. No interaction.

**Multiplayer.** No interaction until the next scan.

**Session persistence.** The counts and whether the table is open last until the next scan or "Scan options". Nothing is saved.

**Window size and layout.** The footer is in small secondary text, below the last group, and scrolls with the list; it is not pinned. Reason rows are long sentences and wrap within the results list's width, with the count kept at the right of each row.

## Edge cases

- **A page full of healthy components.** A scan that finds no missing variants still shows "No high-confidence missing variants found." with a large excluded count below it, made almost entirely of healthy instances and their child layers.
- **A scan with no instances.** No footer at all.
- **The count grows after repairs.** Repaired occurrences become healthy instances, so a rescan after repairing reports a larger N than before.
- **A selected instance.** Scanning "Selection" with one instance selected reports its immediate child layers as skipped nested contents, even when some of those layers are instances with contents of their own.
- **Duplicate counting.** Under "Selection", an instance inside a selected frame that is also selected itself is classified twice and counted twice. Read from the code, not confirmed by hand.
- **Unknown and healthy look alike.** A healthy library instance with a slash in its component name is counted as `unknown`, with the same reason as an orphan whose set is missing. On the reference page it is one of the 21.

## Open questions and verification

- The headline counts healthy instances as "excluded or unknown". On the reference page it reads 1687 where only 22 candidates were truly excluded or unknown. Likely a bug, or at least misleading copy (`ui.html` lines 1642–1648).
- The skipped-nested-contents count adds child layers and nested instances together and some things twice (`code.js` lines 255–276, especially 265 and 271), then is added to an instance count and labeled "instances". Likely a bug; the requirements describe it as a count of instances whose contents were skipped.
- The requested explanation of skipped nested contents, on hover or click, does not exist. A test in `tests/core.test.js` (the "diagnostic surface" test) asserts that the earlier skip note is absent, so it appears to have been removed on purpose; the reason is not recorded. A product call.
- The reason table shows raw classification codes and implementation wording ("orphan shape", "enumerable sibling variants") to designers. Likely a copy issue.
- Numbers have no thousands separator. Minor.
- The breakdown of the reference page's 146 healthy candidates between the two healthy reasons, and which `missing-main-component` reason the one remaining candidate has, were not recorded. That all 21 `unknown` candidates share the reason "No component set with the parsed orphan name was found in this file." is inferred from the code and the names involved, not confirmed in the panel.
- Whether Figma's "skip invisible instance children" setting also hides invisible immediate children from the count was not checked.
- Browsing the instances behind each row is planned in `specs/plan-browse-excluded-instances.md` and not on `main`.

Verified against missing-component-variants commit `96a9abc`
