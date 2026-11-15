# Figma Community launch packet

## Launch position

Launch `Missing Component Variants` as a free v1 Figma Community plugin.

The plugin is a focused design-system maintenance utility: it helps designers and design-system maintainers find component instances whose selected variant was deleted, review each occurrence, choose a valid sibling variant, and confirm either a single swap or a scoped bulk swap across unresolved matching occurrences in that set.

GitHub issues are the formal support path. Figma Community comments should still be monitored because many designers will naturally report feedback there first.

## Pre-submission blockers

- Replace the development manifest id `missing-component-variants` with the real Figma-generated plugin id before publishing.
- Complete final manual QA inside Figma Desktop and record results in `specs/verification.md`.
- Create listing media: icon, thumbnail, carousel images/video, and optional playground file.
- Confirm the listing publisher identity and support contact in Figma's publish modal.

## Code readiness checklist

- Manifest declares `documentAccess: "dynamic-page"`.
- Manifest declares no network access with `networkAccess.allowedDomains: ["none"]`.
- No network calls, remote assets, telemetry, ads, payments, licensing checks, or third-party account requirements are present in the shipped plugin code.
- No runtime dependency install is needed; the plugin ships as `code.js` plus `ui.html`.
- Automated checks pass:
  - `npm test`
  - `node --check code.js`
  - `node --check tests/core.test.js`
  - extracted `ui.html` script parse check
  - `git diff --check`
- Live Figma Desktop QA covers:
  - local manifest import
  - Selection, Current page, and Whole file scans
  - loading/progress states in a large file
  - result grouping, row navigation, Go to, rescan, done state, keyboard shortcuts, resize, splitter, and collapse controls
  - one-at-a-time repair, scoped bulk swap (`Swap all N`), single-batch Cmd+Z undo, and post-swap reinspection
  - missing-main-component and unknown cases remaining excluded from repair

## Listing copy

### Name

Missing Component Variants

### Tagline

Find and repair deleted component variant instances.

### Category

Design tools

### Short description

Design systems change. Variant combinations get renamed or deleted. Missing Component Variants helps you find affected instances, inspect what they used to point to, and carefully swap each one to an existing sibling variant.

### Full description

Missing Component Variants scans your selection, current page, or selected pages in a Figma file for component instances whose component set still exists but whose selected variant no longer does.

The plugin groups findings by component set, shows page and parent context, lets you move through the queue with next/previous controls, and navigates Figma to the selected occurrence. For repairable missing variants, it shows existing sibling variants, suggests the closest match, and requires explicit confirmation before swapping a single occurrence or all unresolved occurrences of that same missing variant in the set.

The repair path uses Figma's native instance swap behavior so normal override preservation can apply. After a repair, the plugin re-checks the occurrence and reminds you that Cmd+Z can undo the change.

This v1 intentionally does not repair missing main components, detach instances, or run cross-set or unconfirmed automation. It is built for careful review-first cleanup, not blind automation.

### Support copy

For reproducible bugs and feature requests, please use GitHub issues:

https://github.com/panoptican/missing-component-variants/issues

Community comments are welcome for quick feedback, but GitHub issues are easier to track and fix.

### Keywords to use naturally

missing variant, component variants, design system cleanup, Figma components, deleted variants, component maintenance, design systems, instance swap

## Listing media

### Required

- Icon: 128 x 128px.
- Thumbnail: 1920 x 1080px.

### Recommended carousel

Use public or synthetic files only. Do not use private Design System/client screenshots.

1. Problem state: a Figma instance with a deleted/missing selected variant.
2. Scan setup: Selection, Current page, and Whole file.
3. Results overview: grouped missing variant occurrences.
4. Detail view: reconstructed deleted variant values and valid sibling variants.
5. Confirmation: explicit swap confirmation and Cmd+Z safety copy.
6. Large-file scan: loading/progress state.
7. Optional short video: scan, navigate, choose replacement, confirm repair.

### Playground file

Create a public playground file with:

- One healthy component set with several variants.
- One intentionally missing variant occurrence.
- One missing-main-component example that the plugin excludes.
- A short instruction frame explaining how to run the plugin.
- No private client content, private file names, or proprietary design-system assets.

## Marketing notes

- Lead with the maintenance pain: design systems evolve, deleted variants leave old instances behind, and manual cleanup is slow.
- Keep the promise specific: scan, review, choose a replacement, confirm, undo with Cmd+Z if needed.
- Avoid implying official Figma affiliation.
- Avoid promising perfect override preservation.
- Avoid saying the plugin fixes missing main components.
- Launch channels:
  - Figma Community listing
  - short LinkedIn post for design-system maintainers
  - README update with the Community URL after approval
  - optional short demo video reused from the carousel

## LinkedIn launch draft

Design-system cleanup gets messy when old component variant combinations disappear.

I built Missing Component Variants, a free Figma plugin that scans a file for instances whose component set still exists but whose selected variant was deleted. It groups the findings, navigates you through them, suggests the closest existing sibling variant, and asks for confirmation before swapping one occurrence at a time.

It is intentionally careful: no bulk magic, no missing-main-component repair, and Cmd+Z stays your safety net.

Figma Community link: [add link after approval]

## Current Figma submission facts

Based on Figma's current publishing documentation:

- Publishing is done from the Figma Desktop app.
- Two-factor authentication must be enabled.
- The publish flow asks for name, tagline, description, category, icon, thumbnail, optional playground file, optional carousel media, support contact, publisher identity, and network access review.
- Plugin review can take up to two weeks.
- Figma recommends declaring network access in the manifest; this plugin declares no network access.

Sources:

- https://help.figma.com/hc/en-us/articles/360042293394-Publish-plugins-to-the-Figma-Community
- https://help.figma.com/hc/en-us/articles/360039958914-Plugin-and-widget-review-guidelines
- https://developers.figma.com/docs/plugins/manifest/
- https://developers.figma.com/docs/plugins/making-network-requests/
