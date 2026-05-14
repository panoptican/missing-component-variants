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

## 2026-05-14 real-file detection probe

Tested against Jason's Figma file `Test` (`[private file key removed]`) through Figma Console MCP and the live Plugin API.

Observed fixtures:

- `Button`: component set with 63 child components. Variant properties are exposed through `componentPropertyDefinitions` and `variantGroupProperties`.
- `healthy-variant`: ordinary instance. `getMainComponentAsync()` returns a component whose parent is the `Button` component set. `componentProperties` includes `VARIANT` entries, and `variantProperties` contains `{ type, size, state }`.
- `missing-variant`: instance whose selected variant was deleted. `getMainComponentAsync()` still returns a `COMPONENT`, but that component is orphaned with `parent: null`. The instance no longer exposes variant values through `componentProperties` or `variantProperties`. The returned main component name is `Button/.btn-primary/.btn-extra-large/.btn :enabled`, which encodes the deleted component set name and variant values.
- `missing-component`: instance whose main component is missing. Property reads throw `Component set for node has existing errors`. `getMainComponentAsync()` returns/encounters an errored component-set state rather than the clean orphan-component shape seen for missing variants.
- `healthy-variant-with-nested-missing-variant`: top-level instance is healthy. Its nested broken instances expose the same orphan-component shape as `missing-variant`, which confirms the scanner should skip nested contents of ordinary instances and only surface those children when scanning the main component source.

Detection viability:

1. Missing main components can be excluded by treating property/getMain errors containing component-set errors as not repairable missing-main cases.
2. Missing variants can be included when `getMainComponentAsync()` returns a `COMPONENT` with `parent: null` and an orphan variant-style name that can be mapped back to an existing component set.
3. Valid sibling variants can be listed from the matching component set.

## 2026-05-14 real-file repair probe

After Jason fixed the missing font, reran the safe clone-based repair test against `missing-variant`.

Test method:

1. Removed any stale temporary node named `probe-temp-swap-test`.
2. Loaded fonts used by `missing-variant`.
3. Cloned `missing-variant`.
4. Swapped the clone to valid sibling variant `type=.btn-primary, size=.btn-extra-large, state=.btn :hover`.
5. Captured before/after API state.
6. Removed the clone.

Result:

- `swapComponent()` succeeded with no error.
- Before swap, the clone had the missing-variant orphan component shape: main component `Button/.btn-primary/.btn-extra-large/.btn :enabled`, `parent: null`, and no `variantProperties`.
- After swap, the clone became a healthy `Button` instance: main component `1:159`, parent component set `Button`, and `variantProperties` `{ type: ".btn-primary", size: ".btn-extra-large", state: ".btn :hover" }`.
- Text content override `Label` remained present after swap.
- Boolean and instance-swap component properties were present after swap, though their internal property ids changed to the replacement component's property ids.

Repair viability is good enough for a one-at-a-time experimental repair action. The plugin should still avoid bulk repair until more fixture variations prove override preservation across text overrides, nested swaps, visibility booleans, and more complex component properties.

Previous blocked repair note: the first safe clone-based swap test failed because Figma could not load `SF Pro Text Medium` while cloning the fixture. That was resolved by replacing/fixing the font; the successful rerun loaded `Inter Medium`.

If further proof is needed, the next repair test should either:

- Run a live swap on `missing-variant`, then immediately swap it back to the orphan component in a `finally` block, with manual Cmd+Z as fallback.
- Use a fixture that only uses fonts the plugin runtime can load, so a clone/swap/remove test can run without touching the original fixture.
