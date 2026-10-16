# Missing Component Variants

Missing Component Variants is a Figma plugin for finding and carefully repairing component instances whose component set still exists, but whose selected variant has been deleted.

The plugin is built for design-system cleanup work. It scans a selection, the current page, or selected pages in a file; groups missing variant occurrences by component set; helps you navigate through each occurrence; and lets you swap an occurrence to an existing sibling variant after explicit confirmation, either one at a time or across every unresolved occurrence that pointed at the same now-missing variant.

## What it does

- Finds high-confidence missing variant occurrences.
- Excludes missing main components from the repair queue.
- Shows grouped results with page and parent context.
- Provides a queue workflow with done state, next/previous navigation, rescan, keyboard shortcuts, and Figma viewport navigation.
- Suggests the closest valid sibling variant using simple property matching.
- Applies one confirmed repair at a time using Figma's native `swapComponent()` behavior.
- Offers a bulk swap when two or more unresolved occurrences share the same component set and the same missing variant: one confirmation applies the selected replacement to all of them, each occurrence is attempted independently, and anything that fails or is still detected stays in the queue for review.
- Shows Cmd+Z guidance after repair instead of implementing a custom undo system.

## What it does not do

- It does not repair missing main components.
- It does not detach instances.
- It does not promise perfect override preservation for every component architecture.
- It does not perform broad "fix everything" automation. Bulk swap is limited to one bulk swap set (same component set, same missing variant) and never touches occurrences already marked done.
- It does not send data to any external service.

## Local development

1. Open Figma Desktop.
2. Go to `Plugins > Development > Import plugin from manifest...`.
3. Select `manifest.json` from this repo.
4. Run the plugin from `Plugins > Development`.

Run the automated checks with:

```bash
npm test
node --check code.js
node --check tests/core.test.js
git diff --check
```

## Support

For reproducible bugs and feature requests, use GitHub issues:

https://github.com/panoptican/missing-component-variants/issues

Figma Community comments are also expected after launch, but GitHub issues are the preferred place for actionable reports because they can include reproduction steps, file shape, expected behavior, and screenshots.

## Community launch status

The current launch packet lives in `specs/community-launch.md`.

Before submitting to Figma Community, replace the development manifest `id` with the real Figma-generated plugin id, complete the final Figma Desktop manual QA pass, and prepare the listing media described in the launch packet.
