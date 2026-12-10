# Figma Community launch packet

Use the [December 9 submission packet](../community/launch/listing.md) for the current tagline, description, icon, thumbnail, carousel, walkthrough, and Figma playground. The earlier copy and media directions below are retained for reference.

## Launch position

Launch `Missing Component Variants` as a free v1 Figma Community plugin.

The plugin is a focused design-system maintenance utility: it helps designers and design-system maintainers find component instances whose selected variant was deleted, review each occurrence, choose a valid sibling variant, and confirm either a single swap or a scoped bulk swap across unresolved matching occurrences in that set.

GitHub issues are the formal support path. Figma Community comments should still be monitored because many designers will naturally report feedback there first.

## Pre-submission blockers

- Replace the development manifest id `missing-component-variants` with the real Figma-generated plugin id before publishing.
- Complete final manual QA inside Figma Desktop and record results in `specs/verification.md`.
- In the publish modal, use Jason’s personal Figma profile and the repository’s GitHub issues for support.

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

## Earlier listing copy

### Name

Missing Component Variants

### Tagline

Find instances whose variant was deleted, and swap them to one that still exists.

### Category

Design tools

### Description

Paste this into the Description field.

When a variant is deleted from a component set, every instance that used it is left behind. Figma still draws the old layers, but the instance no longer points at any variant in the set, and tracking them all down by hand is slow.

Missing Component Variants finds those instances and helps you swap each one to a variant that still exists. Scan your selection, the current page, or the pages you choose. Results are grouped by component set, with the page and parent frame for each occurrence.

Pick an occurrence and the plugin takes you to it on the canvas. The panel shows the variant it used to point to, marks the property value that no longer exists, and suggests the closest variant that does. Check the preview, then swap that one instance. When several instances lost the same variant, you can swap them all at once after confirming. Skip anything you want to leave for later. N and P move between occurrences, G goes to the current one, and Space skips it.

Swaps use Figma's own instance swap, so overrides carry over the way they do when you swap by hand, and Cmd+Z undoes them.

The plugin doesn't fix instances whose main component was deleted. It counts them separately so you know they're there. It doesn't detach instances, change your components, or swap across component sets, and nothing is swapped until you press a swap button.

The plugin makes no network requests, so nothing leaves your file.

Bug reports and ideas are welcome on GitHub: https://github.com/panoptican/missing-component-variants/issues

### Support copy

For reproducible bugs and feature requests, please use GitHub issues:

https://github.com/panoptican/missing-component-variants/issues

Community comments are welcome for quick feedback, but GitHub issues are easier to track and fix.

### Keywords to use naturally

missing variant, component variants, design system cleanup, Figma components, deleted variants, component maintenance, design systems, instance swap

## Earlier listing media

### Required

- Icon: 128 x 128px. Upload `community/assets/icon.png` (`icon@2x.png` and `icon-512.png` are larger copies).
- Thumbnail: 1920 x 1080px. Upload `community/assets/thumbnail.png`.

Both are rendered from the HTML in `community/source/` with `node community/render.js`. The thumbnail's panel screenshot comes from the test harness's synthetic document; retake it with `node community/capture-panel.js` after UI changes. The icon follows the same pattern as Sheets to Layers and Description Generator: a black field with saturated, translucent, grainy shapes.

### Recommended carousel

Use public or synthetic files only. Do not use private Design System/client screenshots.

1. Problem state: a Figma instance with a deleted/missing selected variant.
2. Scan setup: Selection, Current page, and Whole file.
3. Results overview: grouped missing variant occurrences.
4. Detail view: reconstructed deleted variant values and valid sibling variants.
5. Swap: one-press single swap, two-press "Swap all N" confirmation, and the Cmd+Z status line.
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

I built Missing Component Variants, a free Figma plugin that scans a file for instances whose component set still exists but whose selected variant was deleted. It groups the findings, takes you to each one, and suggests the closest variant that still exists. You can swap one instance, or every instance that lost the same variant after confirming.

It doesn't touch instances whose main component was deleted, and Cmd+Z undoes any swap.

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
