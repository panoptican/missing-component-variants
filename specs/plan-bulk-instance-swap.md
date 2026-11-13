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

## UI3 port notes (issue 61)

Ported onto the UI3 workspace redesign with the following concrete behavior:

- **Footer controls**: When 2 or more unresolved occurrences belong to the active bulk swap set (same component set, reconstructed chips, and raw orphan name, excluding rows marked done), the decision footer renders `Mark done`, secondary `Swap this one`, and primary `Swap all N`. Arming `Swap all N` shifts to `Cancel` and `Confirm swap of N`; arming `Swap this one` shifts to `Cancel` and `Confirm swap`. Singletons keep `Mark done` and primary `Swap instance`.
- **Queue row disambiguation**: When a component-set group contains 2 or more distinct bulk swap sets, queue rows show differing property chips using neutral `.row-chip` dots for surviving properties (and `.warning` / `.danger` for missing values) so rows from separate bulk sets stay distinguishable at a glance.
- **Kept Repaired rows and pre-swap refusal**: Reusing `repairInstanceWithComponent()` keeps pre-swap refusal (issue 40) and post-swap classification identical between single and bulk paths. Clean swaps mark occurrences `Repaired` and `Done` while leaving them visible in the queue (issue 39); pre-swap healthy refusals tick rows off as `Done`; failures, unverified swaps, and still-missing swaps stay unresolved and advance focus to the first item needing review.
- **Undo framing**: `runBulkRepair()` commits an undo step before the first swap executes and once after the batch finishes if at least one swap ran, so one `Cmd+Z` in Figma is framed to undo the entire batch.
- **In-flight lock and progress**: During an active bulk swap, the button reads `Applying k of N…`, navigation, row selection, variant selection, `toggle-done`, `go-to`, and `rescan` are disabled, and late responses after leaving the workspace or rescanning are ignored.
