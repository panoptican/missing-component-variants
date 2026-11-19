# Verification

The feature documents were written from the plugin's code and tests. This directory is the protocol for checking them against the running plugin, one observable claim at a time.

## What is here

| File | Covers |
| --- | --- |
| [foundations-and-scan.md](foundations-and-scan.md) | `foundations/*` and `scan/*` |
| [workspace.md](workspace.md) | `results/*` and `repair/*` |
| [cross-cutting.md](cross-cutting.md) | `cross-cutting/*` |

Each file has one table per document. Each row is an item with a stable ID (`SCOPE-07`, `APPLY-12`), a priority, what it needs, the claim with a link to the document section, the setup, numbered steps, the expected result, and a Result column. Items that cannot be checked by hand (design questions, things that need a product decision) are listed under each document as "Not checkable by hand".

Priorities: **P1** is an established fact, a claim many documents depend on, or a suspected bug; **P2** is an ordinary claim; **P3** is a number, a color, or a timing.

## How to run a pass

1. Open Figma Desktop. Import the plugin with `Plugins > Development > Import plugin from manifest...` and the plugin repo's `manifest.json`, if it is not imported already. Open a duplicate of the reference file ("❖ Design System Next (Copy)") and go to the page "↳ WIP". Work only in a duplicate: several items swap instances.
2. Confirm the commit. Every document says `Verified against missing-component-variants commit 96a9abc`. Run `git rev-parse --short HEAD` in the plugin repo; if it differs, the documents describe a different build and some failures will be drift, not defects. Make sure `main` is checked out, not `feat/bulk-instance-swap`.
3. Run the plugin with `Plugins > Development > Missing Component Variants`. Close the panel and run it again whenever an item's setup says "fresh session".
4. Keep the documents open beside Figma. Read the linked section before each item; the item is a summary, the section is the claim.
5. Work through P1 first across all files, then P2, then P3.
6. Record `pass`, `fail`, or `blocked` in the Result column, with a short note for anything other than a clean pass. A fail is something the document says that the plugin does not do; a blocked item could not be run.
7. File every fail in [`bug-triage.md`](../bug-triage.md): if the entry exists, add a Status line quoting the item ID; if not, add an entry with the item ID under "Raised by". A fail is not automatically a product bug; sometimes the document is wrong, and the fix is to the document. Say which in the Status line.
8. When every P1 and P2 item for a document has passed or been filed, change its row in the [coverage table](../README.md#coverage) from `drafted` to `verified`.
9. Undo every swap you made (Cmd+Z on the canvas), or discard the duplicate file afterwards.

## Devices and conditions

- **mouse**: clicking and dragging in the panel and on the canvas.
- **keyboard**: N, P, Space, Tab, Enter, Cmd+Z with focus in the panel unless the item says "canvas focus". Click an empty part of the panel (not a button) to give it focus without pressing anything; click an empty part of the canvas to give Figma focus.
- **reference file**: the WIP page of the duplicated reference file, which has 55 missing variant occurrences (Table cell 52, Badge 1, Badge group 1, CTA 1), 21 unknown instances, and 1 missing main component.
- **scratch file**: a new file where you build a small case: make a component set with two properties (for example Size = sm, lg; State = Default, Hover), place instances of every variant, then delete one variant from the set. Its instances become missing variant occurrences.
- **second user**: a collaborator with edit access in the same file, for multiplayer items. A second window signed into the same account is not a second user.
- **view-only**: an account with view-only access to the file.

## Driving the plugin from a console

Figma runs one plugin at a time in a file, so a console bridge (such as the Figma Console MCP's Desktop Bridge plugin) cannot run alongside Missing Component Variants or see its panel. What a bridge can do, before or after a session with the plugin:

- Set up a starting state exactly: select layers, switch pages, delete a variant, rename a component set.
- Run the plugin's own classification, reconstruction, and suggestion logic against the file, by pasting the relevant functions from `code.js` (everything except the top-level `figma.showUI` block, which would replace the bridge's window). This checks the occurrence model and the scan's counts without the panel.
- Perform the same file operations the plugin performs (select and zoom like Go to; `swapComponent` like a swap) and read the result back.
- Read state back after a real session: what is selected, which page is current, which variant an instance now uses.

It cannot click the panel, read the panel's text, or observe the status line, so every item about what the panel shows must be run by hand.

## Results so far

A first pass was run on 2026-11-04 against commit `96a9abc`, by driving Figma Desktop through the Figma Console MCP bridge on the duplicated reference file ("❖ Design System Next (Copy) (Copy)", page "↳ WIP"). It covered only what the bridge can observe, as described above: the plugin's own scan and classification logic run against the page, the file operations behind Go to, and one swap (then reversed by swapping back to the orphan). It did not open the plugin's panel, so nothing about what the panel shows, its timing, its keyboard handling, or its status line was checked.

The three checklists hold 362 items, 136 of them P1. 24 items carry a "pass (bridge)" result, each saying what the bridge confirmed and that the panel was not checked; no item failed. Every other item is `—`. The bridge results back four triage entries: B-03 (in part), B-04, B-08, and B-09 (in part). No document is marked `verified`, because no document has had its P1 and P2 items run in the panel.
