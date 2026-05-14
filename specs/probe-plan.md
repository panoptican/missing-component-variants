# Figma API probe plan

## Goal

Before building the full Missing Component Variants UI, prove whether the public Figma plugin API can reliably detect and repair missing component variants.

The product depends on this distinction:

- Missing variant: the component exists, but the selected variant no longer exists.
- Missing main component: the main component is gone and Figma offers Restore Component.

The plugin should only include missing variants.

## Test fixtures

Create or use a Figma file with at least:

1. A known missing variant example.
2. A known missing main component example.
3. A healthy instance from the same component set as the missing variant.
4. Multiple valid sibling variants in the affected component set.
5. At least one broken instance inside an ordinary component instance, to verify skip behavior.
6. At least one broken instance inside a selected main component or component set, to verify authoring-source scan behavior.

## Probe UI

The probe can be rough. It should prioritize facts over polish.

It should inspect selected nodes and display:

- Node id
- Node name
- Node type
- Parent chain
- Main component result
- Component set or variant parent, if available
- `componentProperties`
- `variantProperties`
- `getMainComponentAsync()` result
- Available sibling variants, if discoverable
- Classification guess: missing variant, missing main component, healthy instance, unknown
- Repair possibility: yes, no, unknown

The output can include both:

- A designer-readable diagnostic table.
- A collapsible raw JSON block per inspected node.

## API facts to inspect

For each selected instance, inspect:

- `node.type`
- `node.name`
- `node.id`
- `node.parent`
- `node.mainComponent`, if accessible
- `await node.getMainComponentAsync()`, if available
- `node.componentProperties`
- `node.variantProperties`
- Whether any component property definitions indicate variant options.
- Whether the associated component set can be found.
- Whether valid sibling variants can be enumerated.
- Whether the current instance's apparent variant state can be matched against valid sibling variants.

For the associated main component or component set, inspect:

- Component name
- Component set name
- Variant definitions
- Child component variant properties
- Default or first variant behavior
- Valid property/value combinations

## Detection hypotheses

The probe should test these possible missing-variant detection strategies:

1. Direct API flag exists.
2. `getMainComponentAsync()` succeeds for missing variants but fails or returns null for missing main components.
3. The instance exposes variant/component property values that no longer match any valid sibling variant.
4. The component set exposes valid variant options, and the instance's stored combination can be compared against them.
5. No reliable public signal exists, in which case the product scope must be revised before implementation.

## Repair hypotheses

The probe should test whether a missing variant can be repaired by swapping the instance to a valid sibling variant.

For each repair test:

1. Capture relevant before state:
   - Selected node id
   - Name
   - Component properties
   - Variant properties
   - Main component result
   - Any visible text/property overrides
2. Apply `swapComponent()` with a selected valid sibling variant.
3. Capture after state.
4. Check whether Figma no longer reports the selected instance as a missing variant.
5. Compare before/after component properties and visible overrides.
6. Confirm whether Cmd+Z cleanly reverses the operation.

## Success threshold

Proceed to the full plugin UI only if the probe proves:

1. Missing-main-component instances can be excluded.
2. Missing-variant instances can be included with no false positives in the test file.
3. Valid sibling variants can be listed for the affected component set.
4. Swapping to a selected sibling variant preserves enough overrides to be materially better than Reset to default.

If 1 through 3 pass but 4 fails, the plugin is still worth building as a navigator/checklist, but repair actions should be deferred.

If 1 or 2 fail, the core premise is blocked by the public API and the project should pause before UI polish.

## Scan behavior to validate

The probe should also validate traversal rules:

- Selection scans recurse through selected frames, groups, sections, pages, and main components.
- Selection scans do not recurse into ordinary component instances.
- Current page scans follow the same skip rule.
- Whole-file scans can iterate pages incrementally.
- Scan work can be batched so the UI remains responsive.

## Probe deliverables

The first implementation milestone should produce:

- A minimal Figma plugin manifest.
- A code file that can inspect selected nodes.
- A simple UI that displays the diagnostic table and raw JSON.
- A short update to `specs/verification.md` with observed API behavior.
- A recommendation on whether to proceed with full UI, navigator-only UI, or stop.
