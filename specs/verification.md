# Verification

## 2026-05-14 API documentation review

Public Figma plugin API documentation confirms several probe assumptions:

- `InstanceNode.getMainComponentAsync()` returns the component an instance reflects, or `null`, and is the read path to prefer when the manifest uses `documentAccess: "dynamic-page"`.
- `InstanceNode.swapComponent(componentNode)` exists and uses the same override-preservation heuristics as the Figma editor's instance swap behavior.
- `InstanceNode.componentProperties` exposes attached component property values.
- `variantProperties` still exists on component and instance nodes, but is documented as deprecated in favor of `componentProperties`.
- `ComponentSetNode.componentPropertyDefinitions` exposes variant property definitions and options.
- `ComponentSetNode.defaultVariant` and component-set children can be used to enumerate valid sibling variants.

Documentation does not confirm whether a Figma "missing variant" instance exposes the deleted variant values through `componentProperties` or `variantProperties`, nor whether `getMainComponentAsync()` returns the previous component, the default variant, or `null`. That remains the central real-file test.

## 2026-05-14 local probe scaffold

Created a minimal Figma plugin probe:

- `manifest.json`
- `code.js`
- `ui.html`

The probe can inspect the current selection, recurse through selected containers, skip nested contents of ordinary component instances, display raw diagnostics, enumerate sibling variants when a component set is discoverable, and attempt a one-at-a-time `swapComponent()` repair.

## Next real-file verification

Ask Jason for a Figma file containing the fixtures listed in `specs/probe-plan.md`. Run the local plugin against that file and record:

- Missing variant API shape.
- Missing main component API shape.
- Whether the probe can classify both cases without false positives.
- Whether sibling variants are discoverable for the missing-variant case.
- Whether `swapComponent()` clears Figma's missing-variant state and preserves useful overrides.
- Whether Cmd+Z reverses the swap cleanly.
