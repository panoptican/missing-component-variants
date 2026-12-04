# Missing Component Variants

This context describes the cleanup workflow for Figma component instances whose original variant no longer exists.

## Language

**Missing variant occurrence**:
A Figma component instance whose component set still exists but whose selected variant no longer exists.
_Avoid_: Broken component, missing component

**Bulk swap set**:
Repairable missing variant occurrences from one component set that would have pointed to the exact same now-missing variant.
_Avoid_: Group, all results, selected rows

**Unresolved occurrence**:
A missing variant occurrence that has not been repaired, fixed on canvas, or skipped in the current plugin session.
_Avoid_: Active, visible, selected

**Remaining**:
The panel's count word for unresolved occurrences, as in `4 of 7 remaining`. It is a label, not a second concept.
_Avoid_: Left, open, to do

**Resolved occurrence**:
A missing variant occurrence that re-inspects cleanly, whether the plugin repaired it or it was fixed on canvas.
_Avoid_: Hidden, successful row, done

**Fixed on canvas**:
A resolved occurrence that a re-check found healthy, or gone, without a plugin swap.
_Avoid_: Resolved (as a badge), done, marked done

**Skipped occurrence**:
A missing variant occurrence the user set aside without repairing. It is still broken. Bulk swap, Next and Previous pass over it, and it is counted apart from what remains.
_Avoid_: Done, marked done, resolved

**Excluded instance**:
An instance the scan looked at and could not put in the queue: its main component is missing, or it could not be classified. It is listed under the queue, read-only, to find and fix by hand. Healthy instances and nested instances are not excluded instances.
_Avoid_: Diagnostic, skipped instance

**Selected replacement variant**:
The existing sibling variant that the user chooses as the repair target for one missing variant occurrence or one bulk swap set.
_Avoid_: Suggested variant, closest match

**Bulk swap run**:
One confirmed automation that applies the same selected replacement variant across unresolved occurrences in a bulk swap set.
_Avoid_: Atomic transaction, global repair

## Relationships

- A **Bulk swap set** contains one or more **Missing variant occurrences**.
- Every **Missing variant occurrence** in a **Bulk swap set** has the same component set and the same missing variant signature.
- Bulk swap applies only to **Unresolved occurrences** inside a **Bulk swap set**.
- A bulk swap may produce both **Resolved occurrences** and still-unresolved **Missing variant occurrences** in the same **Bulk swap set**.
- A bulk swap applies one **Selected replacement variant** to every **Unresolved occurrence** in the **Bulk swap set** after one explicit confirmation.
- The bulk swap affordance is only distinct from single repair when a **Bulk swap set** contains at least two **Unresolved occurrences**.
- Bulk swap is a repair decision, not a navigation-list action; it belongs with the replacement choice and confirmation controls.
- When bulk swap is available, it is the primary repair action and single-occurrence repair is secondary.
- A **Bulk swap run** continues across the rest of the **Bulk swap set** when one occurrence fails or remains unresolved.
- A **Bulk swap run** needs visible in-progress feedback while it is applying repairs.
- The results list draws each **Bulk swap set** as its own subgroup when a component set holds more than one, and the count beside it is the number of **Unresolved occurrences** a bulk swap would apply to.
- A **Skipped occurrence** is not a **Resolved occurrence**. A queue with only skips left is not finished.
- A **Skipped occurrence** that a re-check finds healthy becomes **Fixed on canvas**.

## Example dialogue

> **Dev:** "Should bulk swap apply to every Badge result?"
> **Domain expert:** "No — only the **Bulk swap set** whose occurrences would have pointed to the exact same missing Badge variant."

## Flagged ambiguities

- "bulk swap" was clarified to mean a **Bulk swap set**, not all currently visible results or every missing variant in the scan.
