# Missing Component Variants product description

A written description of the user experience of the Missing Component Variants Figma plugin: what the user sees, what they can do, and exactly what happens when they do it.

## Purpose

Missing Component Variants is, from the user's point of view, a large state chart. The user moves through it with clicks on the plugin panel, the N, P, and Space shortcuts, two drag handles (the resize grip and the panel splitter), and whatever they do on the Figma canvas while the panel is open. Most of that behavior is defined implicitly, spread across the plugin's main thread (`code.js`), its panel (`ui.html`), and a set of tests that mostly assert on source text. There is no single place that says, in plain language, "when the user does X, this is what happens, and this is what happens if they do Y halfway through."

This project is that place. It describes the full experience a user has when they run the plugin from Figma Desktop on a design file, in the default configuration, with nothing customized.

The documents are for people who need to understand or change the plugin: designers, engineers, writers, testers, and anyone evaluating whether a behavior is intentional. They are written from the outside in. They describe the experience, not the implementation.

### What this is not

- Not API documentation. The Figma plugin API is documented by Figma; the messages between the plugin's two halves are an implementation detail and appear only in technical notes.
- Not organized by file. `code.js` and `ui.html` are not described separately. A single behavior is described once, wherever the user encounters it.
- Not a technical design document. Where a technical detail is critical to understanding the experience, it appears in a block quote labeled `Technical note:` and nowhere else.
- Not the product's requirements. `specs/requirements.md` in the source repo says what the plugin was meant to do; these documents say what it does, and note where the two differ.

## Conventions

- Describe the experience, not the code. "The list jumps back to the top when you click a row" rather than "`activate()` calls `renderWorkspace()` without `preserveResultsScroll`".
- Technical detail goes in block quotes, prefixed with `Technical note:`. Use it only when the mechanism changes what the user would expect.
- Use sentence case for headings.
- Name the vocabulary consistently. The [glossary](glossary.md) is the source of truth for terms like *missing variant occurrence*, *active occurrence*, *selected replacement*, *armed*, *done*, and *excluded instance*.
- Quote the plugin's own UI wording exactly, in quotation marks: "Confirm swap", "Scan options", "Mark done".
- Every document ends with the commit of the plugin repo it was verified against and a list of open questions.
- When a behavior is surprising, say so and say why it is that way if the reason is known. Do not smooth it over.

## The work to be done

Each document describes one feature. Features are large things (running a scan, applying a swap) or small things (the panel splitter, the excluded-instances footer), but each is described in full, including its edge cases and its interactions with other features.

### Document template

Every feature document follows the same skeleton so that documents are comparable and nothing is skipped.

1. **Summary.** One paragraph describing the feature abstractly. For example: "Scan options is the first screen of the plugin. It asks what to scan (the selection, the current page, or a set of pages) and starts the scan."
2. **The simple case.** The common path in prose.
3. **The interaction, event by event.** The five phases of an *operation*: **start**, **end at once**, **become pending**, **while pending**, **settle**. What starts it and what is captured, what happens if it ends at once, what is decided the moment it becomes pending, what updates while it is pending, and what is committed when it settles. Include a small state diagram (Mermaid `stateDiagram-v2`) of the states the user passes through. See [the operation model](foundations/operation-model.md).
4. **Modifiers.** A table with the same four rows in every document, each with what it changes when set at the start and when it changes while the operation is pending:
   - Scan scope (Selection, Current page, Whole file)
   - Occurrence state (unresolved, done, still detected)
   - Replacement selection (the suggested variant, another variant, none)
   - Keyboard focus (a button in the panel, a page checkbox, the Figma canvas)
5. **Cancel and interrupt.** The same eight rows, in this order, in every document:
   1. Cancel (a Cancel button in the panel; Escape)
   2. Another plugin action (clicking a row, Next or Previous, "Scan options", "Rescan")
   3. Undo or redo in Figma (Cmd+Z, Shift+Cmd+Z)
   4. A request fails (Figma reports an error)
   5. The plugin is closed or run again
   6. The target changes elsewhere (the instance or component set is deleted, swapped, renamed, or edited by a collaborator)
   7. The user works on the canvas (changes the selection or the current page)
   8. Keyboard focus leaves the panel
6. **Interactions with other systems.** One paragraph each, in this order: **Figma undo history.** **Pages and page loading.** **Containers and nested instances.** **Hidden and locked layers.** **Edit permissions.** **Multiplayer.** **Session persistence.** **Window size and layout.**
7. **Edge cases.** Anything a user could notice that is not covered above.
8. **Open questions and verification.** The plugin commit the document was verified against, and any behavior that could not be confirmed.

Item 5 matters most. Asking the same interrupt questions of every feature is how gaps and inconsistencies are found.

### Method

For each document:

1. Read the message handlers and the functions they call in `code.js` (scanning, classification, navigation, repair), and the matching state and render functions in the script at the bottom of `ui.html`.
2. Read the matching tests in `tests/core.test.js`. The tests of `parseOrphanVariantName`, `mapOrphanVariantParts`, `buildMissingVariantChips`, `scoreClosestVariant`, `sortOccurrences`, and `moveQueue` are close to executable specifications. Most of the UI tests check that certain source text exists rather than that behavior happens; treat them as statements of intent.
3. Read `specs/requirements.md` and `CONTEXT.md` for what the behavior was meant to be.
4. Draft the document.
5. Try anything ambiguous in Figma Desktop, with the plugin imported from `manifest.json`. Tests settle what the code does; the running plugin settles how it feels, what is visible while an operation is pending, and what the timing is like.
6. Record the commit verified against.

### Verification

Drafting reads the code; verification watches the product. The `verification/` directory holds one checklist per cluster of documents, each item a single observable claim with setup, steps, expected result, a priority, and the device it needs. A tester runs them in Figma Desktop, records `pass`, `fail`, or `blocked` in the Result column, and files every failure in `bug-triage.md` with the item's ID. A document moves from `drafted` to `verified` in the coverage table only when every P1 and P2 item for it has passed or been filed.

`bug-triage.md` is the other half: every behavior the documents flagged as a likely defect, deduplicated, with reproduction steps, the reason in the code, a severity, and the decision the product team needs to make. Entries confirmed in the running plugin, or against a real file through the plugin's own logic, carry a Status line.

### Order of work

1. **Pilot: [scan options](scan/scan-options.md).** Small and self-contained. Used to settle the template, tone, and depth.
2. **Foundations: [the operation model](foundations/operation-model.md), [the occurrence model](foundations/occurrence-model.md), [the plugin window](foundations/plugin-window.md).** Everything else refers to them.
3. **The workspace: the results list, the selected item, queue navigation, done state, the replacement picker, and confirm and apply.** The bulk of the experience and the hardest part, because the active occurrence, the selected replacement, and the armed swap hand off to each other.
4. **Everything else.** Once the template and the exemplars exist, the remaining documents can be drafted in parallel, followed by a consistency pass and a verification pass across the whole set.

Progress is tracked in the [coverage table](#coverage) below.

### Scope decisions

- **Product and surface.** The Missing Component Variants plugin (`manifest.json` id `missing-component-variants`), run from Figma Desktop through `Plugins > Development` on a Figma design file, in the default configuration. One plugin session at a time, one user, unless a document says otherwise.
- **Source of truth.** The plugin repo at `/Users/jason/Projects/figma-plugins/missing-component-variants`, branch `main`, commit `96a9abc`. It is read-only reference material.
- **Where to run it.** Figma Desktop, `Plugins > Development > Import plugin from manifest...` with the repo's `manifest.json`, then `Plugins > Development > Missing Component Variants`. The reference file for the first verification pass is a duplicate of "❖ Design System Next", page "↳ WIP", which holds 55 missing variant occurrences across four component sets.
- **Bulk swap is out of scope.** It exists only on the unmerged `feat/bulk-instance-swap` branch (commit `37300a5`). `CONTEXT.md` on `main` already describes it; these documents do not, and say so where it matters. Add documents for it once it is merged.
- **Browse excluded instances is out of scope.** `specs/plan-browse-excluded-instances.md` is a plan with no code on `main`. The [excluded instances](results/excluded-instances.md) document describes the footer as it is.
- **Figma's own behavior is described only where the plugin depends on it.** Undo, page switching, and `swapComponent` override preservation belong to Figma. The documents say what the plugin asks Figma to do and what the user sees, not how Figma does it.
- **Keyboard behavior is described inside each document and summarized once.** Each document says what N, P, and Space do on its screen; [keyboard and focus](cross-cutting/keyboard-and-focus.md) collects the rules so that they can be compared.
- **Interaction shape.** The unit of interaction is an *operation* and its phases are start, end at once, become pending, while pending, and settle. The interrupt list and the order of cross-cutting concerns are fixed as written in the document template above.
- **Numbered rules.** These are prose documents, not numbered specifications. Stable heading anchors are enough for cross-references.

## Structure

```
README.md                        this file
goal.md                          the standing instructions for whoever drafts
AGENTS.md, CLAUDE.md             entry points for agents: read README.md, then goal.md
glossary.md                      shared vocabulary
bug-triage.md                    suspected defects collected from every document, with repro steps and decisions needed

verification/
  README.md                      how to run a verification pass and record results
  foundations-and-scan.md        checklists for foundations/ and scan/
  workspace.md                   checklists for results/ and repair/
  cross-cutting.md               checklists for cross-cutting/

foundations/
  operation-model.md             the unit of interaction, its phases, the interrupt words,
                                 the status line, and what lasts for a plugin session
  occurrence-model.md            what counts as a missing variant occurrence, how its
                                 missing properties are reconstructed, how a replacement is suggested
  plugin-window.md               the three screens, window sizes, the top bar, the resize grip,
                                 and the panel splitter

scan/
  scan-options.md                the launch screen: choosing a scope and pages, starting a scan
  running-a-scan.md              what is scanned, the loading screen, cancel, completion, failure
  rescan.md                      scanning again from results, and what carries over

results/
  results-list.md                groups, subgroups, rows, chips, collapsing, the empty state
  selected-item.md               the selected-item rail and the details pane around the active occurrence
  queue-navigation.md            Next, Previous, Go to, clicking a row, the background check
  done-state.md                  marking done and not done, "Still detected"
  excluded-instances.md          the excluded-or-unknown footer and its reason table

repair/
  replacement-picker.md          the variant table, match scores, and the suggested replacement
  confirm-and-apply.md           arming, applying, the result, and advancing to the next occurrence

cross-cutting/
  undo-and-history.md            what Cmd+Z does to a swap, and what the plugin does and does not notice
  file-changes-during-a-session.md
                                 edits on the canvas or by collaborators while the plugin is open
  keyboard-and-focus.md          N, P, Space, Tab, Enter, and where focus goes
```

## Coverage

Status is one of `not started`, `drafted`, or `verified`.

| Document | Status |
| --- | --- |
| glossary.md | drafted |
| bug-triage.md | drafted |
| verification/ (3 checklists) | drafted |
| foundations/operation-model.md | drafted |
| foundations/occurrence-model.md | drafted |
| foundations/plugin-window.md | drafted |
| scan/scan-options.md | drafted |
| scan/running-a-scan.md | drafted |
| scan/rescan.md | drafted |
| results/results-list.md | drafted |
| results/selected-item.md | drafted |
| results/queue-navigation.md | drafted |
| results/done-state.md | drafted |
| results/excluded-instances.md | drafted |
| repair/replacement-picker.md | drafted |
| repair/confirm-and-apply.md | drafted |
| cross-cutting/undo-and-history.md | drafted |
| cross-cutting/file-changes-during-a-session.md | drafted |
| cross-cutting/keyboard-and-focus.md | drafted |

## Reference

The source of truth is the Missing Component Variants plugin repo at `/Users/jason/Projects/figma-plugins/missing-component-variants` (GitHub: `panoptican/missing-component-variants`). The relevant locations are:

- `manifest.json`: the plugin's identity, its editor type (Figma design only), dynamic page loading, and no network access.
- `code.js`: the main thread. The message handler near the top; `runScan`, `getScanRoots`, and `getScanCandidates` (what is scanned); `classifyInstance` and its helpers (what counts as a missing variant); `scoreClosestVariant` (the suggestion); `goToNode`, `checkOccurrence`, and `repairOccurrence` (navigation, the background check, and the swap).
- `ui.html`: the panel. The `state` object and `window.onmessage` (every state change from the main thread); `render`, `renderLaunch`, `renderWorkspace`, and their helpers (what is shown); the keydown listener (N, P, Space); `startScan`, `activate`, `move`, `nextItem`, `toggleDone`, `repairActive`, and `handleRepairResult` (what each control does); `setupWindowControls` and `setupPanelSplitter` (the two drag handles).
- `tests/core.test.js`: behavioral tests of the pure functions, and source-text assertions about the UI.
- `specs/requirements.md`, `specs/prd-missing-component-variants-v1.md`, `CONTEXT.md`: intended behavior and vocabulary.
- `specs/verification.md`: the project's own manual QA notes, useful for setup ideas.
