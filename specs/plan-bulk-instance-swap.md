# Plan — Bulk instance swap

Result of a grilling session on 2026-05-15. The feature lets users apply one selected replacement variant to every unresolved occurrence in the same bulk swap set. A bulk swap set is intentionally narrow: same component set, same missing variant signature, and therefore instances that would have pointed at the exact same now-missing variant.

## Why

Files can contain dozens of identical missing-variant occurrences. The current repair workflow is deliberately one-at-a-time, which is safe but too slow when the user has already decided that every identical occurrence should move to the same valid sibling variant.

Bulk swap should preserve the current safety model while reducing repeated clicking. The user still picks the replacement variant and confirms the mutation, but the plugin performs the same repair across the unresolved matching occurrences.

## Non-goals

- **No global "swap all missing variants" action.** Bulk swap is scoped to one bulk swap set only.
- **No cross-component-set repair.** Matching variant values are not enough if the component set differs.
- **No repair of excluded or unknown instances.** This applies only to repairable missing variant occurrences.
- **No custom undo system.** Continue relying on Figma's native undo stack and clear Cmd+Z guidance.
- **No hidden mutation of completed work.** Occurrences already marked done are skipped.
- **No all-or-nothing transaction requirement.** A bulk swap run can partially succeed.

## Design decisions

### Q1. Batch boundary — **Same component set + same missing variant signature**

The batch is the set of repairable occurrences that would have pointed at the exact same now-missing variant. In practical terms, every item in the set has:

- The same `componentSet.name`
- The same reconstructed `missingVariantProperties`
- The same orphan-derived missing variant signature

This is stricter than "same visible subgroup" and much stricter than "same component set."

### Q2. Done-state boundary — **Unresolved only**

Bulk swap skips any occurrence already marked done in the current session.

Rationale: in this plugin, done means the user is done with that occurrence for now. It may have been fixed manually, intentionally skipped, or accepted as no longer needing attention. Bulk mutation should not override that decision.

### Q3. Completion behavior — **Per-occurrence result handling**

After a bulk swap run:

- Occurrences that re-inspect cleanly are marked done and removed from the visible findings list, matching current single-repair behavior.
- Occurrences that fail or still re-inspect as missing remain visible and unresolved.
- The status summary should report both counts, for example: `Applied 41 of 44. 3 still need review.`

### Q4. Confirmation model — **One confirmation for the set**

After selecting a replacement variant, the user confirms once for the unresolved bulk swap set. The confirmation text must include the count and scope, for example:

`Apply to all 44 unresolved occurrences in this set`

Requiring per-occurrence confirmation would defeat the point of the feature.

### Q5. Singleton behavior — **No separate bulk affordance**

When a bulk swap set has only one unresolved occurrence, use the existing single-occurrence repair flow. The bulk affordance appears only when there are at least two unresolved occurrences in the set.

### Q6. Control placement — **Detail footer, next to swap confirmation**

Bulk swap belongs with the replacement decision, not in the navigation list. The left pane may show counts, but mutation controls stay in the detail footer where the selected replacement variant and confirmation state are visible.

When a selected occurrence belongs to a set with 2+ unresolved occurrences, the footer should offer both actions:

- Primary: `Apply to all 44 in this set`
- Secondary: `Apply to this occurrence`

### Q7. Primary action — **Bulk action is primary when available**

When bulk swap is available, it is the primary repair action. Single-occurrence repair remains available as a secondary action for cautious one-off handling.

### Q8. Failure handling — **Continue through failures**

Treat bulk swap as automation over repeated individual repairs. If one occurrence fails because the node disappeared, the replacement is no longer valid, or reinspection still detects a missing variant, continue with the rest of the set.

The code does not have to literally perform the swaps one UI round-trip at a time, but the outcome model should behave as though each occurrence was attempted independently.

### Q9. Progress feedback — **Show running progress**

Bulk swap needs visible in-progress feedback while repairs are being applied. At minimum:

- Show status such as `Applying 17 of 44...`
- Disable repair controls while the run is active.
- Avoid letting the user change the selected replacement decision mid-run.

If progress events add too much implementation complexity, an end-only result is acceptable for the first implementation, but the UI still needs a clear running state after confirmation.

## Implementation outline

Approximate change shape. Implementation may diverge if the code suggests a simpler route.

### `code.js`

1. Add a new UI message type, likely `repair-occurrences`, that accepts:
   - `requestId`
   - `nodeIds`
   - `componentId`
2. Validate the replacement component once at the start.
3. Attempt each target occurrence independently:
   - Load node by id.
   - Confirm it is still an `INSTANCE`.
   - Call `node.swapComponent(component)`.
   - Re-run `classifyInstance(node)`.
   - Record `resolved`, `stillMissingVariant`, or `error`.
4. Continue after per-node failures.
5. Return one result payload with per-node results and aggregate counts.
6. If practical, emit progress messages during the run; otherwise emit only start/end UI states.

### `ui.html`

1. Add a helper to derive a stable bulk swap signature from an occurrence:
   - Component set identity/name
   - Reconstructed missing variant properties
   - Any existing signature fields already used by `buildSubgroups`
2. Add a helper to find unresolved occurrences in the active item's bulk swap set.
3. Render bulk action only when that helper returns 2+ unresolved items.
4. Extend the footer confirmation state so single and bulk confirmations are distinct.
5. When a selected replacement exists and bulk is available:
   - Primary button starts/confirms bulk swap.
   - Secondary button starts/confirms single swap.
6. Disable repair controls during an in-flight bulk swap run and show running status.
7. On result:
   - Remove/mark done only resolved node ids.
   - Leave failures and still-detected nodes visible.
   - Keep active selection on a remaining unresolved item if possible; otherwise move to next unresolved item.
   - Show an aggregate status summary.

### Tests

- Bulk set helper includes only same component set + same missing signature.
- Bulk set helper excludes done occurrences.
- Bulk affordance is absent for singleton unresolved sets.
- Footer renders bulk as primary and single repair as secondary when bulk is available.
- Bulk message contract sends multiple node ids plus one replacement component id.
- Bulk result handling removes/marks only resolved occurrences.
- Failed and still-detected occurrences remain visible and unresolved.
- In-flight bulk state disables repair controls and shows progress/running status.

## Documentation updates during implementation

- Update `specs/verification.md` with automated test results.
- Add Figma manual verification notes when the new flow is exercised in the live test file.
- If implementation discovers a broader safety trade-off around Figma undo behavior for multi-node repair, consider an ADR. Do not create one unless the final behavior is hard to reverse, surprising, and the result of a real trade-off.

## Open follow-ups

- Whether to add a left-pane count badge for bulk swap sets after the footer behavior ships.
- Whether to stream detailed per-node progress or keep progress coarse.
- Whether one Cmd+Z undoes the whole bulk run as one Figma transaction or steps through each swap; this needs live Figma verification.

## Implementation status (2026-10-16)

Implemented on branch `feat/bulk-instance-swap`, built on `main` at `96a9abc`. Every design decision above (Q1–Q9) is implemented as written; nothing diverged.

### Prior branch decision

`codex/bulk-instance-swap` (`204f7e0`, one commit, worktree gone) held a near-complete implementation of this plan. It was used as a reference and **not cherry-picked**, for two reasons:

- Its footer wired both the bulk and the single confirm buttons to the same `id="repair"` handler calling `repairActive("bulk")`, so a pending single-occurrence confirmation flipped into a bulk confirmation on the second click instead of applying the single swap.
- Its tests were source-regex matches only. The decisions here (set boundary, done-skip, partial failure, no mutation of done work) needed behavioral tests, which required the helpers to be pure and injectable.

The message names (`repair-occurrences`, `repair-progress`, `repair-occurrences-result`), payload fields, and the per-node loop shape were kept, so the branch's design is preserved. `codex/bulk-instance-swap` can be deleted once this branch lands.

### What was built

`code.js`

- `repair-occurrences` message: validates the replacement component once (`getReplacementComponent`), then `runBulkRepair` attempts every requested node independently, posting `repair-progress` (`current`, `total`, `nodeId`) before each attempt and yielding to the UI between nodes.
- `repairInstanceWithComponent` is the single mutation path for both single and bulk repair: reload node by id, require `INSTANCE`, `swapComponent`, re-run `classifyInstance`, return `{ nodeId, ok, stillMissingVariant, error? }`. `repairOccurrence` (single) now goes through it too, so the result shape is identical.
- `summarizeRepairResults` produces `total`, `resolvedCount`, `stillMissingCount`, `errorCount` for the `repair-occurrences-result` payload.

`ui.html`

- `bulkSwapSignature(item)`: `componentSet.id :: componentSet.name :: sorted missingVariantProperties :: rawOrphanName`.
- `bulkSwapSet(findings, doneById, item)`: unresolved occurrences sharing that signature, in findings order; done occurrences (including a done active occurrence) are never included.
- `applyBulkRepairResults(findings, doneById, results)`: marks and removes only resolved occurrences; failed and still-detected occurrences stay visible and unresolved; occurrences outside the run are untouched.
- Footer: when the set has 2+ unresolved occurrences, primary `Apply to all N in this set` (`#repair-bulk`) and secondary `Apply to this occurrence` (`#repair-single`); the bulk confirm step reads `Apply to all N unresolved occurrences in this set`. Single and bulk pending confirmations are distinct and never confirm each other. Singleton sets keep the existing `Confirm swap` flow.
- Running state: `state.activeRepair` freezes variant rows, repair buttons, next/previous, done toggles, and row activation; the footer and status bar show `Applying 17 of 44...`.
- Result: `Applied 41 of 44. 3 still need review. Use Cmd+Z to undo.` (or `Applied 44 of 44. Use Cmd+Z to undo.`). The active selection stays if still unresolved, otherwise moves to a still-unresolved occurrence from the run, otherwise to the next unresolved occurrence in queue order, with Figma navigation to it.

### Verified headlessly

Run from the worktree with `npm test`, `node --check code.js`, `node --check tests/*.test.js`, extracting the `ui.html` script and parsing it with `new Function(...)`, and `git diff --check`. All green: 43 tests (32 existing + 11 in `tests/bulk-swap.test.js`).

The new tests run the shipped source, not regex matches, except where noted:

- Set boundary: same component set + same properties + same orphan name in (property order irrelevant); different set, different property value, or different orphan name out.
- Done skip: done occurrences excluded from the set, including the active occurrence itself; `null` item yields an empty set; singleton sets have length 1.
- Result handling: only resolved occurrences are marked done and removed; still-missing and errored occurrences remain and are unresolved; occurrences outside the run keep their done state.
- Partial failure: a five-node run with a missing node, a throwing `swapComponent`, a non-instance, and a still-missing re-inspection attempts all five in order, records the right error text, reports progress 1..5, and summarizes 1 resolved / 1 still missing / 3 errors.
- No mutation outside the set: `swapComponent` is called only on requested ids.
- Message contract: driving `figma.ui.onmessage` with a stub `figma` posts three `repair-progress` messages and one `repair-occurrences-result` with per-node results; an invalid replacement fails the whole run with zero swaps and `error: "Replacement variant is no longer available."`.
- Single repair still posts the same `repair-result` payload shape through the shared mutation path.
- Footer and status copy, button ids, run-guards, and the `repair-occurrences` message shape in `ui.html` (source assertions, since the renderer needs a DOM).

No typecheck or lint step exists in this project (plain JS, no `package.json` scripts beyond `node --test`), so none was run.

### Still needs a native Figma check (disposable file)

Not verifiable headlessly. Run in a throwaway Figma file with a component set (for example `Badge`) that has several variants, where one variant has been deleted after instances of it were placed.

1. Set up: place 5+ instances of one variant across two frames, 2 instances of a second variant, then delete both variants from the set. Scan the page.
2. Select a `Badge` occurrence from the larger group. Footer should read `Apply to this occurrence` (link) and `Apply to all 5 in this set` (primary); the Replacement copy should mention 5 unresolved occurrences. Selecting an occurrence from the 2-instance group should show `Apply to all 2 in this set`; marking one of those done and reselecting the other should drop back to `Confirm swap`.
3. Mark one of the 5 done, reselect another: count drops to 4. Confirm the done one is never swapped after step 5 (its orphan name is unchanged).
4. Click `Apply to all 4 in this set` once: the confirm step appears with `Apply to all 4 unresolved occurrences in this set` and `Cancel`; variant rows are still selectable before confirming; `Cancel` returns to the two-button footer.
5. Confirm. Watch for a visible `Applying n of 4...` state in the footer and status bar, and that the variant rows, Next/Previous, Space (done), and row clicks do nothing during the run.
6. After the run: status reads `Applied 4 of 4. Use Cmd+Z to undo.`; the 4 occurrences leave the queue; selection moves to a remaining unresolved occurrence and Figma navigates to it. Overrides on the swapped instances should be preserved as with single repair.
7. Partial failure: repeat with one target instance deleted from the canvas between the scan and the confirm. Status should read `Applied 3 of 4. 1 still need review. Use Cmd+Z to undo.`; the deleted node's row stays in the queue and is unresolved.
8. Single path regression: pick `Apply to this occurrence`, confirm with `Apply swap to <variant>`; only that instance changes and the bulk count on the next occurrence drops by one.
9. Undo: press Cmd+Z once after a bulk run and record whether Figma reverts all swaps as one step or one swap at a time. The UI copy says `Use Cmd+Z to undo` either way; if it is one-at-a-time, decide whether to call `figma.commitUndo()` before the run and update the copy to match.
10. Record file name, Figma version, and results in `specs/verification.md`.
