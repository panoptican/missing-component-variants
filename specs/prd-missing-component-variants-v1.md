# PRD: Missing Component Variants v1

## Problem Statement

Design-system cleanup in Figma is slow and risky when component instances point at variants that no longer exist. Figma can show that an instance has a missing variant, but the designer still has to locate every occurrence, distinguish repeated layer names, decide what to do next, and manually recreate intended properties after resetting or swapping. Existing missing-component plugins help find broken instances, but they do not provide a focused cleanup workflow for missing component variants.

The specific user problem is that missing variants need to be found, reviewed, navigated to, checked off, and optionally repaired one at a time without confusing them with missing main components. Missing main components have a different recovery path and should not be mixed into this tool's queue.

## Solution

Build the first full Figma plugin for missing component variants as a focused navigator, checklist, and cautious one-at-a-time repair tool.

The plugin will scan a selected scope, classify high-confidence missing variant occurrences, group them by component set, show enough page and parent context to distinguish repeated results, and let the user move through a stable next/previous queue. Each occurrence can be marked done in the current session. For repairable missing variants, the plugin will list valid sibling variants from the same component set and let the user explicitly swap a single occurrence to a selected replacement variant using Figma's native instance-swap behavior.

The v1 product intentionally stays narrow: missing variants only, no missing main component repair, no bulk repair, no persistent cross-run state, no search, and no custom undo system.

## User Stories

1. As a designer, I want to scan my current selection for missing component variants, so that I can focus on the part of the file I am actively cleaning up.
2. As a designer, I want to scan the current page for missing component variants, so that I can clean up one page without selecting every frame manually.
3. As a designer, I want to scan selected pages in the whole file, so that I can audit a large design-system file without being forced into an all-or-nothing scan.
4. As a designer, I want the Selection scan option disabled when nothing is selected, so that I understand why that scope cannot be used.
5. As a designer, I want a clear launch statement that the plugin scans for instances whose component exists but selected variant is missing, so that I do not expect it to repair missing main components.
6. As a designer, I want scan results to stream progressively, so that I can start reviewing findings before a large scan finishes.
7. As a designer, I want scans to be cancelable, so that I can stop a long scan if I picked the wrong scope.
8. As a designer, I want the UI to remain responsive during large scans, so that the plugin does not feel frozen.
9. As a designer, I want new findings appended during scanning without disrupting my current active item, so that I can keep working while the scan continues.
10. As a designer, I want results sorted after scan completion, so that the finished list is predictable.
11. As a designer, I want the plugin to skip nested contents inside ordinary component instances, so that it does not surface or encourage changes to instance overrides.
12. As a designer, I want the plugin to scan inside selected main components and component sets, so that I can inspect the actual authoring source when nested broken instances need attention.
13. As a designer, I want to see how many nested instance contents were skipped, so that I understand why some internal broken nodes might not appear.
14. As a designer, I want an explanation for skipped nested instance contents, so that I know to select the main component source when needed.
15. As a designer, I want missing main components excluded from the queue, so that the plugin only shows items it is designed to handle.
16. As a designer, I want only high-confidence missing variant occurrences included, so that the queue does not fill with uncertain or unsafe repair targets.
17. As a designer, I want uncertain classifications excluded from the main queue or limited to diagnostics, so that v1 stays trustworthy.
18. As a designer, I want occurrences grouped by component set name, so that repeated issues are easier to understand.
19. As a designer, I want groups sorted alphabetically, so that I can find a component family quickly.
20. As a designer, I want each group to show total count and done progress, so that I can see how much cleanup remains for that component set.
21. As a designer, I want occurrence rows sorted by page order and document order within each group, so that the queue follows the structure of the file.
22. As a designer, I want each occurrence row to show its page, so that I know where in the file it lives.
23. As a designer, I want each occurrence row to show a meaningful parent container, so that repeated layer names are distinguishable.
24. As a designer, I want occurrence details to include the full layer path or breadcrumb, so that I can inspect exact context when needed.
25. As a designer, I want a resizable plugin window, so that I can make the results list large enough for real cleanup work.
26. As a designer, I want a two-pane UI with results on the left and details/actions on the right, so that navigation and repair decisions stay visible together.
27. As a designer using a narrow plugin width, I want the detail panel to stack below the selected row, so that the plugin remains usable in constrained layouts.
28. As a designer, I want selecting a row to select and zoom to that occurrence in Figma, so that the plugin acts as a navigator, not just a report.
29. As a designer, I want an explicit Go to control, so that navigation is clear and keyboard-accessible.
30. As a designer, I want a done checkbox per occurrence, so that I can track cleanup progress during the session.
31. As a designer, I want checked rows to stay visible but de-emphasized, so that I can review completed work without losing context.
32. As a designer, I want Next to move to the next unchecked item, so that I can process the queue efficiently.
33. As a designer, I want Previous to move to the previous unchecked item, so that I can revisit skipped or uncertain items.
34. As a designer, I want Next to auto-check the current item if it was fixed manually or removed, so that the queue reflects work I completed outside the plugin.
35. As a designer, I want Next to move forward even when the current item is still broken and unchecked, so that I can intentionally skip an item without losing it.
36. As a designer, I want same-session checked state preserved across rescans by node id when possible, so that rescanning does not erase my progress.
37. As a designer, I want Rescan after completion, so that I can refresh the queue after manual cleanup.
38. As a designer, I want checked nodes that still appear broken after rescan to remain checked but visibly flagged, so that I can reconsider intentionally skipped or accepted items.
39. As a designer, I want the detail panel to show reconstructed missing variant values, so that I understand what the deleted variant used to be.
40. As a designer, I want the raw orphan component name available in details, so that I have a fallback when reconstruction is uncertain.
41. As a designer, I want valid sibling variants listed for a missing variant, so that I can choose a safe replacement from the original component set.
42. As a designer, I want replacement variants shown as property/value chips when possible, so that I can compare options quickly.
43. As a designer, I want raw replacement variant names as fallback, so that the UI still works when parsing is imperfect.
44. As a designer, I want the plugin to suggest the closest valid variant, so that I have a reasonable starting point.
45. As a designer, I want any closest-match suggestion to be explainable, so that I can trust why it was suggested.
46. As a designer, I want replacement swaps to require explicit confirmation, so that the plugin never changes an occurrence accidentally.
47. As a designer, I want the repair UI to state that Figma's instance-swap behavior is used to preserve overrides, so that I understand the repair mechanism.
48. As a designer, I want repair to happen one occurrence at a time, so that I can inspect each risky change before applying it.
49. As a designer, I want no group-level bulk repair in v1, so that unproven override-preservation cases are not applied broadly.
50. As a designer, I want the plugin to re-inspect an occurrence after swap, so that it only auto-checks the item when the missing-variant state is actually gone.
51. As a designer, I want lightweight Cmd+Z undo guidance after a swap, so that I know how to reverse a repair using Figma's native undo.
52. As a designer, I want keyboard shortcuts for next, previous, and toggle done when focus is not in a form control, so that queue cleanup is fast.
53. As a designer, I want form controls to retain normal typing behavior, so that shortcuts do not interfere with selection, search-like controls, or future inputs.
54. As a plugin maintainer, I want the detector to use the proven orphan-component shape for v1, so that missing variants are distinguished from healthy variants and missing main components.
55. As a plugin maintainer, I want the detector to require a matching component set and enumerable sibling variants, so that repair actions only appear when a safe target set exists.
56. As a plugin maintainer, I want the scanner and detector separated behind testable interfaces, so that traversal and classification can be validated without the full UI.
57. As a plugin maintainer, I want the queue state modeled independently from rendering, so that next/previous, done state, rescans, and auto-check behavior can be tested in isolation.
58. As a plugin maintainer, I want diagnostics available for excluded or unknown cases, so that future fixture work can improve detection without polluting the v1 queue.
59. As a plugin maintainer, I want the existing probe's successful detection and repair findings preserved as implementation evidence, so that future agents do not repeat the same investigation.

## Implementation Decisions

- Build from the existing probe into the full v1 plugin rather than starting from a separate implementation.
- Keep the product boundary strict: missing component variants are in scope; missing main components are excluded.
- Use three scan scopes: Selection, Current page, and Whole file.
- Show a pre-scan page checklist only for Whole file scans. Page selection is fixed once scanning starts.
- Make scan execution progressive, cancelable, and batched so the UI remains responsive.
- Preserve the active item while progressive findings arrive.
- Sort groups and occurrences after scan completion rather than constantly resorting during a live scan.
- Keep traversal rules explicit: scan through frames, groups, sections, pages, main components, and component sets; skip descendants of ordinary component instances.
- Keep a scanner module responsible for traversal, batching, skip counts, and scan-scope execution.
- Keep a detector module responsible for classifying healthy instances, high-confidence missing variants, missing main components, and unknown cases.
- Treat a repairable v1 missing variant as high-confidence only when an instance's main component resolves to an orphan component, the orphan name can be parsed into component set and variant values, the component set exists in the file, and valid sibling variants can be enumerated.
- Use component set variant property definitions to map orphan-name segments back to variant property/value chips.
- Preserve the raw orphan component name in details as a fallback because only one real naming pattern has been verified.
- Exclude missing main components from the main queue when component-property or main-component reads throw component-set errors.
- Keep diagnostics available for unknown or excluded cases, but do not treat them as repairable v1 queue items.
- Use a grouped table hybrid for the results list.
- Group by component set name and show count plus done progress.
- Sort groups alphabetically.
- Sort occurrences by page order and layer/document order within each group.
- Show page and nearest meaningful parent container in each occurrence row.
- Define nearest meaningful parent by preferring frame, section, component, component set, and page before falling back to less useful containers.
- Use a resizable plugin window with an initial size around 720 by 640 when supported by the current Figma API.
- Use a two-pane UI: grouped results on the left, selected occurrence details and actions on the right.
- Add a stacked narrow-width layout for constrained plugin widths.
- Selecting an occurrence navigates Figma to the target node by selecting and zooming to it.
- Keep an explicit Go to control in the details/actions pane.
- Keep queue state in a separate module that tracks active item, done flags, same-session node-id preservation, next/previous movement, and rescan reconciliation.
- Checked means the user is done with that item for this session, regardless of whether they fixed it, deleted it, accepted it, or intentionally skipped it.
- Checked rows remain visible but visually de-emphasized in v1.
- Do not persist checked state across plugin runs in v1.
- After scan completion, replace Cancel with Rescan.
- During rescan, preserve same-session checked state by node id where possible.
- If a checked item still appears broken after rescan, keep it checked and flag that it is still detected.
- Provide one-at-a-time repair by swapping the occurrence to an explicitly selected valid sibling variant from the same component set.
- Use Figma's native `swapComponent()` behavior for repair and rely on its override-preservation heuristics.
- Do not manually replay component properties in v1 unless later fixture work proves a repeatable gap.
- Suggest the closest valid variant using simple scoring: most matching variant properties wins, ties resolve by document order or default variant preference.
- Require explicit confirmation before applying any repair.
- After repair, re-inspect the occurrence and auto-check it only if the orphan missing-variant state is gone.
- Show "Applied. Use Cmd+Z to undo." after a successful repair.
- Do not build custom undo in v1.
- Support `N`, `P`, and `Space` keyboard shortcuts only when focus is not inside a form control.
- Avoid ambiguous Enter-key behavior in v1.

## Testing Decisions

- Good tests should exercise externally visible behavior and domain contracts: which nodes are scanned, which occurrences are classified, how queue navigation behaves, and when repair controls appear. Tests should not lock onto DOM structure or private implementation details unless there is no better observable seam.
- Test the scanner module for traversal behavior, including selection descendants, current-page traversal, whole-file page filtering, ordinary instance child skipping, selected main component scanning, skip counts, batching, and cancellation.
- Test the detector module for high-confidence missing variant inclusion, healthy variant exclusion, missing main component exclusion, unknown-case handling, orphan-name parsing, component-set lookup, sibling variant enumeration, and raw-name fallback behavior.
- Test the queue state module for done toggles, next unchecked, previous unchecked, auto-check after manual fix/removal, intentional skip behavior, active item stability during progressive scan updates, and rescan preservation by node id.
- Test the variant matching module for property/value reconstruction, closest valid sibling scoring, tie handling, and fallback behavior when definitions are incomplete.
- Test the repair workflow around observable contracts: selected replacement required, explicit confirmation required, `swapComponent()` invoked with a valid sibling component, post-swap re-inspection performed, auto-check only when missing-variant classification clears, and failure messages shown without mutating queue state.
- Test UI behavior at the level of rendered user flows where feasible: launch scope availability, grouped results, active detail rendering, skipped count explanation, repair confirmation, and keyboard shortcuts outside form controls.
- Use the existing probe verification as prior art for expected Figma API behavior: orphan component with `parent: null` for the tested missing variant, component-set errors for missing main components, valid sibling enumeration from the component set, and successful one-at-a-time swap repair.
- Keep fixture-driven tests focused. The current proven fixture covers one real `Button` component set pattern; add additional fixtures before broadening detection or repair confidence.
- Manual verification remains required inside Figma for plugin API behaviors that cannot be faithfully simulated, especially live scan responsiveness, selection and zoom navigation, plugin resizing, Cmd+Z behavior, and swap override preservation.
- Record substantial manual verification in the verification spec after each milestone.

## Out of Scope

- Missing main component repair.
- Detaching instances.
- Bulk repair across a group or all occurrences.
- Persistent state across plugin runs.
- Search across results.
- Changing the page checklist after a whole-file scan begins.
- Custom undo.
- Group-level hide/show completed controls.
- Broad diagnostics for every Figma component error in the main v1 workflow.
- Manual replay of component property overrides after swap unless later fixtures prove a specific gap.
- Guaranteeing repair safety for untested override/property patterns beyond the current probe evidence.

## Further Notes

The existing probe establishes enough viability to proceed with the full v1 plugin. Detection worked in the tested real file by identifying missing variants as instances whose `getMainComponentAsync()` result is an orphan `COMPONENT` with no parent and a variant-style name. Missing main components produced component-set errors and should be excluded from the repairable queue. Valid sibling variants were discoverable from the matching component set. A safe clone-based repair test using `swapComponent()` cleared the missing-variant state and preserved visible text plus component properties well enough for cautious one-at-a-time repair.

The remaining risk is breadth rather than core viability. v1 should keep the repair path explicitly cautious and fixture-driven until more real files prove override preservation across more complex text overrides, nested instance swaps, visibility booleans, and component property combinations.
