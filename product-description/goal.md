# Goal: complete the Missing Component Variants product description

You are working in the `missing-component-variants-product-description` repo. Read `README.md`, `glossary.md`, `foundations/operation-model.md`, and `scan/scan-options.md` first. The README defines the purpose, the document template, the method, the structure, and the coverage table. The other three are the exemplars: match their depth, tone, and structure exactly. Your job is to write every document in the README's structure until the coverage table has no `not started` rows, then run a consistency pass.

## Source of truth

The plugin repo is checked out at `/Users/jason/Projects/missing-component-variants`, branch `main`, commit `96a9abc`. Describe the experience of running the plugin from Figma Desktop (`Plugins > Development > Missing Component Variants`) on a design file, in the default configuration, with nothing customized. Bulk swap (branch `feat/bulk-instance-swap`) and browsing excluded instances (`specs/plan-browse-excluded-instances.md`) are out of scope; `CONTEXT.md` mentions bulk swap, but `main` does not have it.

For each document, read in this order before writing:

1. The panel's side: the `state` object, `window.onmessage`, and the render and handler functions for the feature in the `<script>` at the bottom of `ui.html` (lines 924–2096). This is where most interaction state lives.
2. The main thread's side: the message handler at the top of `code.js` and the functions it calls (`runScan`, `getScanRoots`, `getScanCandidates`, `classifyInstance`, `scoreClosestVariant`, `goToNode`, `checkOccurrence`, `repairOccurrence`).
3. The tests in `tests/core.test.js`. The pure-function tests (`parseOrphanVariantName`, `mapOrphanVariantParts`, `buildMissingVariantChips`, `scoreClosestVariant`, `sortOccurrences`, `moveQueue`, `createQueueState`) are specifications. Most UI tests assert that source text exists; treat them as statements of intent, not proof of behavior. Note that `createQueueState` and `moveQueue` in `code.js` are tested but the panel does not use them; it has its own copies of that logic in `ui.html`.
4. The CSS at the top of `ui.html` (lines 6–912) for what is visible or hidden in each screen mode (`.app.loading-mode`, `.app.launch-mode`), sticky elements, and disabled states.
5. Defaults and thresholds: the constants at the top of `code.js` and the `windowSize` and `state` objects at the top of the `ui.html` script.
6. Intent: `specs/requirements.md`, `specs/prd-missing-component-variants-v1.md`, `CONTEXT.md`. Where the code differs from the intent, describe the code and note the difference in "Open questions".

Do not describe code. Describe what the user sees and does. Technical detail goes only in `> Technical note:` block quotes, and only when the mechanism changes what the user would expect.

## Writing rules

- Follow the eight-section template in the README for every feature document. Foundations and cross-cutting documents may drop sections that do not apply but must still cover cancel and interrupt behavior wherever an interaction exists.
- Modifiers and cancel/interrupt go in tables, split by phase ("Before pending" / "While pending") as in `scan/scan-options.md`. The four modifier rows, the eight interrupt rows, and the order of cross-cutting concerns are fixed in the README; do not add, drop, or reorder them in a single document. Every cell is filled, with "No effect." where that is the answer.
- Use the glossary's words. If you need a term the glossary lacks, add it to `glossary.md` in the right section with a one-paragraph definition, then use it. Quote UI labels exactly, in quotation marks.
- Sentence case for all headings. Direct, concrete language. No hedging, no marketing.
- State surprising behavior plainly and say why if the reason is in the code, a comment, a test, or a spec. If it looks like a bug, say so in "Open questions" rather than smoothing it over.
- Cross-reference other documents with relative links rather than repeating their content. The operation model owns the phases and the interrupt definitions; the occurrence model owns classification, reconstruction, and suggestion scoring; the plugin window owns sizes and screen modes. Do not restate them; link.
- Every document ends with "## Open questions and verification" listing what was read from code but not confirmed by hand, followed by `Verified against missing-component-variants commit \`96a9abc\``.
- One Mermaid `stateDiagram-v2` per interaction. Keep it to the states the user passes through.

## Things already established (do not re-derive, do not contradict)

Numbers and defaults:

- The panel opens at 560×440 on scan options, grows to 560×760 when "Whole file" is chosen, shrinks back to 560×440 for the other two scopes, and is set to 1040×760 every time a scan starts (including Rescan), discarding any size the user dragged to. The resize grip clamps to 520–1200 wide and 420–900 high. The splitter clamps the results list to 28–64% of the width, starting at 42%.
- At launch the default scope is "Selection" when anything is selected on the current page, otherwise "Current page". Every page starts ticked in the page checklist.
- The selection count shown on the "Selection" card, and whether that card is disabled, are read once when the plugin opens and never refreshed. The scan itself uses the file's selection at the moment "Start scan" or "Rescan" is pressed.
- A group with more than 40 occurrences is split into subgroups, which start collapsed.
- The main thread reports progress every 20 candidates and whenever a finding is made.

Rules:

- During a scan the loading screen is shown and the top bar is hidden, so no Cancel button is visible. Findings that stream in are held in the panel but not shown until the scan completes. The keyboard shortcuts are live as soon as at least one finding has arrived, even on the loading screen.
- Only occurrences whose component set is found by name among the file's local component sets are listed. Instances of library components whose set is not in the file show up as `unknown` in the excluded-instances table.
- The orphan name is split on every slash; the first part is taken as the component set name. A component set whose own name contains a slash (the reference file has `Buttons/Button`) can never be matched.
- Reconstructed properties are paired with the component set's variant properties by position. In the reference file this misassigns values (Table cell's orphan `Table cell/Text/md/Default` is read as Type=Text, State=md, "Deleted variant"=Default).
- The suggestion is the highest match score, ties to the default variant, then to the first in the set. It is computed once per scan and becomes the selected replacement every time an occurrence becomes active, including when the user clicks the already-active row.
- "Confirm swap" never swaps on the first press; it arms. The second press, on "Apply swap to {variant name}", swaps. Choosing a different variant, making another occurrence active, or pressing "Cancel" disarms.
- A clean result marks the occurrence done, removes it from the results list (so group "done" counts never include repaired occurrences), makes the next unresolved occurrence after it active, and runs Go to on it. The status line reads "Applied. Use Cmd+Z to undo."
- Done state lasts for the plugin session and survives "Scan options" and "Rescan". It is keyed by layer id.
- Next asks for a background check of the occurrence it leaves; Previous does not. A background check that finds the layer deleted or no longer broken marks it done.
- Next and Previous skip done occurrences and wrap around. With every occurrence done, they leave the active occurrence where it is.
- Clicking a row, Next, Previous, "Mark done", and arriving at a new occurrence after a swap all redraw the results list scrolled to the top. Only collapsing a group or subgroup and showing or hiding the excluded-instances table keep the list's scroll position, and those reset the details pane's scroll. Choosing a replacement and the "Cancel" beside an armed swap keep the details pane's scroll and reset the list's. Every redraw drops keyboard focus and closes the "Raw orphan component name" disclosure.
- A subgroup takes two clicks to open the first time (and again after every scan), because its unset state is drawn as collapsed and the first click sets it to collapsed.
- "Selection" fails the whole scan if any selected layer cannot contain children (a text, rectangle, or vector layer), with the error on the hidden status line when nothing has been found yet.
- The background check also marks an occurrence done when its component set has since been renamed or deleted, because the occurrence then inspects as `unknown`, not as a missing variant.
- Whether each swap is its own step in Figma's undo history is not known: the plugin never commits undo steps itself. Do not write "one swap is one undo step".
- Go to selects the occurrence on the canvas (replacing the file's selection), switches pages if needed, and zooms to the nearest frame, section, or component around it (passing over groups and component sets). It zooms to the instance itself only when no such container sits between it and the page.
- The plugin never listens to the canvas: selection changes, page switches, undo, and edits by collaborators are noticed only when the plugin next asks about a specific layer (a background check, a swap) or rescans.
- Nothing lasts beyond the plugin session.

Naming decisions:

- The UI's "Selected item" is the *active occurrence*; "selected" in these documents is reserved for the *selected replacement* and for the file's selection, always qualified.
- The code's `pendingSwap` is *armed*. The code's `doneById` is *done*. The code's `diagnostics` are *excluded instances*. The code's "Unknown dimension N" is the UI's "Deleted variant".
- Write keyboard shortcuts as the key name: N, P, Space. Write Figma's undo as Cmd+Z, as the plugin's own copy does; Ctrl+Z on Windows is the same.

Which document owns which part of the workspace:

- `results/results-list.md`: groups, subgroups, rows, chips, collapsing, "Collapse all", the empty state, list scroll.
- `results/selected-item.md`: what makes an occurrence active, the rail, the "Missing variant" and "Context" sections of the details pane.
- `results/queue-navigation.md`: Next, Previous, clicking a row, the rail's "Go to", the background check, and what Go to does on the canvas.
- `results/done-state.md`: "Mark done", "Mark not done", Space, the "Done" and "Still detected" badges, group done counts.
- `repair/replacement-picker.md`: the variant table, match scores, the ★, choosing a variant.
- `repair/confirm-and-apply.md`: the footer button, arming, the swap, its three outcomes, advancing.

## Order of work

1. `scan/scan-options.md` (the pilot), then `foundations/` in this order: `operation-model.md`, `occurrence-model.md`, `plugin-window.md`.
2. `scan/running-a-scan.md`, then the workspace documents in `results/` and `repair/`. Read every handler in the `ui.html` script before starting any of them, because the active occurrence, the selected replacement, and the armed state hand off to each other.
3. `scan/rescan.md`, `results/excluded-instances.md`, and `cross-cutting/`. These are independent and can be drafted in parallel with subagents once the foundations and workspace documents exist. If you parallelize, give each subagent this prompt, the exemplars, and the specific document to write; then review every result yourself for consistency with the glossary and the established facts above before accepting it.
4. Consistency pass over the whole set: same term for the same thing everywhere, no two documents describing the same behavior differently, every relative link resolves (`python3 ~/.claude/skills/product-description/references/check-links.py .`), every document has a verification footer, every glossary term used is defined.
5. Update the coverage table in `README.md` as you go: `drafted` when written, never `verified` (that needs a hand pass).

## Working rules

- Commit after each document or coherent group of documents with a message of the form `docs: add {path}` or `docs: revise {path}`. Do not add AI attribution lines to commit messages.
- Do not modify anything in the plugin repo outside this folder. It is read-only reference material.
- Do not add files outside the README's structure without updating the structure and coverage table to match.
- When a behavior cannot be determined from code and tests, write down what you could determine, put the rest in "Open questions", and move on. Do not guess and do not block.
- Depth bar: `scan/scan-options.md` is roughly 180 lines for a small screen. The workspace documents will be longer; cross-cutting documents may be shorter. Completeness matters more than length. Every state, every modifier, every cancel/interrupt row must be accounted for, even if the answer is "no effect".
- If you find that the README's structure is wrong for something you discover (a document that should be split, two that should merge), make the change, update the structure and coverage table, and note why in the commit message.

You are done when the coverage table has no `not started` rows, the consistency pass is complete, and everything is committed.
