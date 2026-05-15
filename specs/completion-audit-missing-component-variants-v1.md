# Completion audit: Missing Component Variants v1

## Objective

Implement GitHub issues #2-#14 for Missing Component Variants v1 in dependency order, using GitHub issue #1, `specs/prd-missing-component-variants-v1.md`, and `specs/issue-breakdown-missing-component-variants-v1.md` as source of truth. Use Figma Console MCP for live verification where possible. Do not close or claim completion of HITL issues #15-#17.

## Prompt-to-artifact checklist

| Requirement | Evidence | Status |
| --- | --- | --- |
| Issue #2: launch flow with scan scopes | `ui.html` renders Selection, Current page, and Whole file scope cards; Selection disables when no selection exists; Whole file renders a page checklist; boundary copy is shown on launch. | Complete |
| Issue #3: progressive scan traversal | `code.js` implements `runScan`, `collectScanNodes`, batched `scan-progress`, cancel handling, final sorting, active-preserving UI append behavior, and skipped nested instance child counts. | Complete |
| Issue #4: missing variant detection and diagnostics | `code.js` implements `classifyInstance`, orphan-component parsing, component-set lookup, sibling enumeration, missing-main-component diagnostics, raw orphan names, and reconstructed property values. | Complete |
| Issue #5: grouped results | `ui.html` groups findings by component set, shows done progress, renders page and meaningful parent context, and relies on sorted findings from `code.js`. | Complete |
| Issue #6: occurrence details and responsive shell | `ui.html` renders a two-pane results/details shell, breadcrumb details, missing variant details, repair actions, and a stacked narrow layout; `code.js` starts at 720 x 640. | Complete |
| Issue #7: Figma navigation controls | `code.js` implements `goToNode`, page switching, selection, and `scrollAndZoomIntoView`; `ui.html` navigates on row activation and provides a Go to button. | Complete |
| Issue #8: done state and queue navigation | `ui.html` implements done checkboxes, checked-row de-emphasis, Next/Previous, manual-fix/removal auto-check via `check-occurrence`, and skip behavior. `code.js` exports tested queue helpers. | Complete |
| Issue #9: rescan state reconciliation | `ui.html` replaces Cancel with Rescan after completion, preserves same-session done state by node id, and flags checked findings that still appear after rescan. | Complete |
| Issue #10: queue keyboard shortcuts | `ui.html` handles `N`, `P`, and `Space` when focus is not in a form control. | Complete |
| Issue #11: one-at-a-time variant repair | `ui.html` requires selecting a sibling and confirming; `code.js` applies one `swapComponent()`, re-inspects, auto-checks only when cleared, and reports Cmd+Z guidance. No bulk repair UI exists. | Complete |
| Issue #12: closest valid sibling suggestion | `code.js` implements `scoreClosestVariant`; `ui.html` marks the suggested variant and shows the explanation. | Complete |
| Issue #13: scanner and detector tests | `tests/core.test.js` covers orphan parsing, property reconstruction, component-set error recognition, occurrence sorting, and related detector contracts. | Complete |
| Issue #14: queue and repair workflow tests | `tests/core.test.js` covers queue state preservation, next/previous unchecked movement, closest-match scoring, repair confirmation message contract, post-swap reinspection handling, check-before-next behavior, keyboard gating, and the diagnostics surface. Repair API behavior was also verified through Figma smoke checks. | Complete |
| Figma Console MCP scan/detection verification | `specs/verification.md` records the current-page scan simulation against `Test`, including 130 candidates, 409 skipped nested nodes, one missing variant, healthy exclusions, and missing-main diagnostic exclusion. | Complete |
| Figma Console MCP navigation verification | `specs/verification.md` records node selection/zoom to `missing-variant`; screenshot export of node `1:772` succeeded. | Complete |
| Figma Console MCP repair verification | `specs/verification.md` records safe clone repair using `swapComponent()` to sibling variant `1:159`, reattachment to `Button`, preserved text `Label`, healthy variant properties, and temp clone cleanup. | Complete |
| Automated checks | `npm test` passed; `node --check code.js` passed; extracted `ui.html` script parsed with `new Function`; `git diff --check` passed. | Complete |
| Verification documentation | `specs/verification.md` includes the v1 implementation checks and explicitly leaves HITL issues #15-#17 open. | Complete |
| Coherent commits | Commit `32751fb feat: implement missing variant workflow` contains the implementation, tests, manifest update, and verification notes. | Complete |
| HITL issues #15-#17 | Not closed or claimed complete; verification doc says they remain open for human checks. | Complete |

## Residual risk

The implementation is verified by automated helper tests plus Figma API smoke checks, but not by loading the local plugin UI inside Figma and clicking through every visual state. That is the purpose of the already-open HITL issues #15-#17 and should remain a separate manual verification pass.
