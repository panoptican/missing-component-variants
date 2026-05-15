# Issue breakdown: Missing Component Variants v1

Parent PRD: https://github.com/panoptican/missing-component-variants/issues/1

## Published issues

1. [Build a launch flow with scan scopes](https://github.com/panoptican/missing-component-variants/issues/2)
2. [Implement progressive scan traversal](https://github.com/panoptican/missing-component-variants/issues/3)
3. [Harden missing variant detection and diagnostics](https://github.com/panoptican/missing-component-variants/issues/4)
4. [Render grouped results](https://github.com/panoptican/missing-component-variants/issues/5)
5. [Render occurrence details and responsive shell](https://github.com/panoptican/missing-component-variants/issues/6)
6. [Add Figma navigation controls](https://github.com/panoptican/missing-component-variants/issues/7)
7. [Implement done state and queue navigation](https://github.com/panoptican/missing-component-variants/issues/8)
8. [Implement rescan state reconciliation](https://github.com/panoptican/missing-component-variants/issues/9)
9. [Add queue keyboard shortcuts](https://github.com/panoptican/missing-component-variants/issues/10)
10. [Add one-at-a-time variant repair](https://github.com/panoptican/missing-component-variants/issues/11)
11. [Suggest a closest valid sibling variant](https://github.com/panoptican/missing-component-variants/issues/12)
12. [Add scanner and detector tests](https://github.com/panoptican/missing-component-variants/issues/13)
13. [Add queue and repair workflow tests](https://github.com/panoptican/missing-component-variants/issues/14)
14. [Verify scan and detection behavior in Figma](https://github.com/panoptican/missing-component-variants/issues/15)
15. [Verify results, navigation, queue, and rescan in Figma](https://github.com/panoptican/missing-component-variants/issues/16)
16. [Verify one-at-a-time repair in Figma](https://github.com/panoptican/missing-component-variants/issues/17)

## Approved slices

1. **Build a launch flow with scan scopes**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** None
   - **User stories covered:** 1, 2, 3, 4, 5
   - **Shape:** Replace the probe-only launch surface with a real plugin launch flow for Selection, Current page, and Whole file. Whole-file scans include a pre-scan page checklist. Selection is disabled when unavailable. The boundary copy makes clear that v1 scans missing component variants, not missing main components.

2. **Implement progressive scan traversal**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 1
   - **User stories covered:** 6, 7, 8, 9, 10, 11, 12, 13, 14
   - **Shape:** Turn the probe traversal into a cancelable, batched scanner that supports all three scopes, streams findings progressively, preserves the active item while scanning, sorts after completion, and reports skipped nested instance contents.

3. **Harden missing variant detection and diagnostics**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 2
   - **User stories covered:** 15, 16, 17, 39, 40, 54, 55, 58, 59
   - **Shape:** Extract the detector around the proven orphan-component shape. Include only high-confidence missing variants in the main queue, exclude missing main components, reconstruct missing variant property chips where possible, preserve raw orphan names, and keep unknown cases in diagnostics.

4. **Render grouped results**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 3
   - **User stories covered:** 18, 19, 20, 21, 22, 23
   - **Shape:** Replace the probe table with the v1 grouped table hybrid: component-set groups, counts, done progress, occurrence rows with page and meaningful parent context, and deterministic occurrence ordering.

5. **Render occurrence details and responsive shell**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 4
   - **User stories covered:** 24, 25, 26, 27
   - **Shape:** Add the selected occurrence detail panel, full breadcrumb/path context, responsive stacked layout, and resizable initial plugin window.

6. **Add Figma navigation controls**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 5
   - **User stories covered:** 28, 29
   - **Shape:** Selecting a result row and using an explicit Go to control should select and zoom to the target occurrence in Figma, with graceful handling when a node no longer exists.

7. **Implement done state and queue navigation**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 4, 5, 6
   - **User stories covered:** 30, 31, 32, 33, 34, 35, 57
   - **Shape:** Add done checkboxes, checked-row de-emphasis, next/previous unchecked navigation, auto-check after manual fix/removal, intentional skip behavior, and a testable queue-state model.

8. **Implement rescan state reconciliation**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 7
   - **User stories covered:** 36, 37, 38
   - **Shape:** Add Rescan after scan completion, preserve same-session checked state by node id where possible, and flag checked items that still appear broken after rescan.

9. **Add queue keyboard shortcuts**
   - **Type:** AFK
   - **Label:** `ready-for-agent`
   - **Blocked by:** 7
   - **User stories covered:** 52, 53
   - **Shape:** Support `N`, `P`, and `Space` for next, previous, and toggle done only when focus is not inside a form control.

10. **Add one-at-a-time variant repair**
    - **Type:** AFK
    - **Label:** `ready-for-agent`
    - **Blocked by:** 3, 5, 6, 7
    - **User stories covered:** 41, 42, 43, 46, 47, 48, 49, 50, 51
    - **Shape:** Let the user choose one valid sibling variant from the same component set, confirm the swap, apply `swapComponent()`, re-inspect the occurrence, auto-check only if the missing-variant state clears, and show native Cmd+Z undo guidance. No bulk repair.

11. **Suggest a closest valid sibling variant**
    - **Type:** AFK
    - **Label:** `ready-for-agent`
    - **Blocked by:** 10
    - **User stories covered:** 44, 45, 56
    - **Shape:** Add a small testable matching module that scores valid sibling variants by matching reconstructed properties, breaks ties predictably, explains the suggestion, and presents it as a helper rather than an automatic choice.

12. **Add scanner and detector tests**
    - **Type:** AFK
    - **Label:** `ready-for-agent`
    - **Blocked by:** 2, 3
    - **User stories covered:** 56, 58, 59
    - **Shape:** Add focused behavior tests for scanner traversal, skipped instance contents, scan scopes, detector classification, orphan-name parsing, component-set lookup, sibling enumeration, and unknown-case handling.

13. **Add queue and repair workflow tests**
    - **Type:** AFK
    - **Label:** `ready-for-agent`
    - **Blocked by:** 7, 8, 9, 10, 11
    - **User stories covered:** 56, 57, 58, 59
    - **Shape:** Add focused behavior tests for done state, next/previous, rescan preservation, keyboard shortcut gating, replacement selection, confirmation, post-swap re-inspection, failure handling, and closest-match scoring.

14. **Verify scan and detection behavior in Figma**
    - **Type:** HITL
    - **Label:** `ready-for-human`
    - **Blocked by:** 1, 2, 3, 12
    - **User stories covered:** 1-17, 39, 40, 54, 55, 58, 59
    - **Shape:** Load the built plugin in Figma and manually verify scan scopes, page checklist behavior, progressive results, cancel behavior, skipped nested instance reporting, high-confidence missing variant detection, missing main component exclusion, diagnostics, and raw orphan-name fallback. Update verification notes.

15. **Verify results, navigation, queue, and rescan in Figma**
    - **Type:** HITL
    - **Label:** `ready-for-human`
    - **Blocked by:** 4, 5, 6, 7, 8, 9, 13, 14
    - **User stories covered:** 18-38, 52, 53, 57
    - **Shape:** Manually verify grouped results, occurrence context, responsive layout, row selection, Go to, done state, next/previous behavior, auto-check behavior, skip behavior, rescan reconciliation, still-detected flags, and keyboard shortcuts. Update verification notes.

16. **Verify one-at-a-time repair in Figma**
    - **Type:** HITL
    - **Label:** `ready-for-human`
    - **Blocked by:** 10, 11, 13, 14, 15
    - **User stories covered:** 41-51, 56
    - **Shape:** Manually verify sibling variant listing, property/value chips, closest suggestion explanation, explicit confirmation, `swapComponent()` repair, post-swap re-inspection, auto-check only after missing state clears, Cmd+Z guidance, and override preservation on real fixtures. Update verification notes with remaining repair risk.

## Review resolution

- Granularity was expanded from 10 slices to 16 slices to better match the number of user stories.
- Dependency relationships were accepted as correct and refined only where new smaller slices were introduced.
- Manual Figma verification was split into three smaller HITL checkpoints: scan/detection, results/queue, and repair.
- AFK implementation/testing issues should use `ready-for-agent`; HITL verification issues should use `ready-for-human`.
