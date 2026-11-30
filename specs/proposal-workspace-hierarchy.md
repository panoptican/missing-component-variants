# Proposal: workspace hierarchy and structure

Date: 2026-11-10
Status: built in place in `ui.html` on 2026-11-10. See "What was built differently" at the end, and `specs/verification.md` for how it was checked.
History: Jason accepted change 1 (drop the rail) and asked that the plugin adopt Figma's current UI, so the sizes, radii and control metrics below follow UI3. He then chose to build in place, not to move to create-figma-plugin.
Inputs: Jason's screenshot of the repair screen (Text blocks, 7 missing variants, light theme), a read of `ui.html`, and the three earlier critiques in `specs/`.

Skills behind it: `emil-design-foundations` and `emil-typography` were loaded and applied. `emil-color` and `emil-surfaces` can only be started by the user, so they were **not** loaded. The colour and surface choices below come from the colour, border and spacing rules inside `emil-design-foundations`, plus measured values of Figma's own tokens. Treat those two sections as provisional until the dedicated skills have been run over them.

## What is wrong, measured

The screen says the same thing several times and gives every statement the same weight.

- "Text blocks" appears 10 times in the left pane. The page and frame it sits in appear 8 times.
- The active occurrence is described in three places (the rail, the selected row, the right pane), but the right pane, where the decision is made, never names it.
- Two solid blue buttons are on screen at once: Rescan and Confirm swap. Mark done becomes a third when toggled (`ui.html:365`).
- The right pane shows 15 outlined boxes: 3 property cards and 12 variant rows, each with its own border and fill.
- 2 of the 3 property cards exist to say "Available", which means nothing is wrong with them.
- The second-best replacement (Paragraph / sm / Desktop, 2/3) is the ninth row. Candidates are listed in set order, not by match (`ui.html:2135`).
- Table columns do not line up. Each row is its own grid with `auto` first and last tracks (`ui.html:743`, `ui.html:2131`), so headers sit about 12px left of their values, and the row with the star shifts its Size and Breakpoint values by 5px and 11px.
- The three columns are equal fractions of a pane about 1,050px wide. Values in one row sit about 300px apart, and the "Missing value" pill is about 500px from the value it describes.
- In the light theme `--figma-color-bg-secondary` and `--figma-color-bg-hover` are both `#f5f5f5`. The top bar, group header, selected row, hovered row, property cards and variant rows all share one fill, so the fill carries no meaning.
- `--figma-color-text-secondary` is 50% black: 3.98:1 on white. The stylesheet uses it 26 times, including for the location line and the helper paragraph.
- Six font sizes are in use (10, 11, 12, 14, 15, 18) and three different uppercase label styles (`ui.html:338`, `ui.html:587`, `ui.html:751`). One of them uppercases the user's own property names.
- Vertical rhythm is uneven. The helper paragraph keeps the browser's default margins (`ui.html:2092`), so "Replacement" has about 25px above its first line and 30px below, while "Missing variant" has 12px.

## The workflow, and where each step lives

| Step | Today | Proposed |
| --- | --- | --- |
| 1. Orient: how much is left | Top bar, far right, secondary text | Top bar, left, the bar's label |
| 2. Locate: which instance, where | Left rail, truncated | Detail header, full path |
| 3. Understand: what was deleted | Right pane, three cards | Reference row of the table |
| 4. Choose a replacement | Right pane, 12+ boxed rows in set order | Same table, best matches first, the rest folded |
| 5. Apply | Right pane footer, full-width bar | Footer: the decision in words, then the button |
| 6. Move on | Left rail (Previous, Next, Mark done) | Detail header (previous, next) and footer (Mark done) |

After the change, steps 2 to 6 read top to bottom in one pane. The left pane does one job: the queue.

## Proposed changes

### 1. The right pane is the occurrence; the left pane is only the queue

Reorder and group. **Accepted by Jason, 2026-11-10.**

- Remove the "Selected item" rail from the results pane (`ui.html:1946`).
- Give the detail pane a header: layer name as the title, the location path below it, "1 of 7" with previous and next icon buttons on the right, and "Go to layer" beside the path.
- Clicking the title scrolls the queue to the active row. This replaces "Return to active".
- Drop the "Context" section at the bottom of the detail body. The header now carries the path. Keep the raw component name as the last, quiet disclosure.

The rail was added in the long-list pass so the active item stays visible while the list scrolls. The detail pane does not scroll with the list and already has a fixed footer (`ui.html:565`), so a header there does the same job. The styles for it are still in the file (`ui.html:806`).

Behind it:
- Foundations: one description per object; reading order follows the work; name things by the user's model ("Go to layer", not "Go to").
- Typography: the title is 11px/600, the same size as everything else, as in Figma's own panels. Its position, its weight and the hairline below set it apart. The path is in primary colour because it is a fact you read, not a label. It wraps to two lines before it truncates, and a truncated path keeps a `title`.
- Surface: header sits on the base surface with a hairline below. No fill.

### 2. One comparison table instead of two sections

Group and reduce.

- Merge "Missing variant" and "Replacement". The missing variant becomes the first row of the candidate table, under the same column headers: Type, Size, Breakpoint.
- Remove the three property cards, the "Available" pills and the per-property note. A value with no mark is fine. Mark only the value that is gone: a warning icon and a "Deleted" tag beside "Brand Heading".
- Fix the columns: a fixed 16px track for the radio or icon, content-sized tracks for values (`minmax(56px, max-content)`), a fixed track for the trailing tag. One grid definition shared by the header and every row.
- Cap the detail column at about 560px, left-aligned. Header, table and footer share that right edge.
- Show property names as the user wrote them. No uppercase transform on "Type", "Size", "Breakpoint".

Behind it:
- Foundations: hierarchy is subtraction; in data tables, fix alignment before adding decoration; cap content width.
- Typography: column headers and the two group captions ("Missing variant", "Replace with") are 11px secondary, sentence case. No uppercase means no tracking to manage and one label style instead of three.
- Colour: warning appears once, on the deleted value.
- Surface: the reference row gets a `bg-secondary` fill and 6px radius, which marks it as fixed, not a choice. Candidate rows have no border and no fill.

### 3. Order and tier the candidates

Reorder and reduce.

- Sort by match, then set order.
- Show the top tier: variants that keep every surviving property. Here that is 2 rows (Heading and Paragraph, both sm / Desktop).
- Fold the rest behind one line: "10 more that change Size or Breakpoint". Open it automatically if the chosen variant is inside.
- Replace "2/3 ★" with words: the tier does the scoring, and the preselected row gets a neutral "Suggested" tag. Keep the existing explanation as the tag's tooltip.
- Emphasis means change: a value that differs from the missing variant is 600 weight, a value that stays the same is regular. In the top tier only the Type column is bold, so reading down it gives the decision.
- The chosen row is shown by its radio and the selection tint. No outline box.

Behind it:
- Foundations: restraint; specific beats generic (a fraction is a code, "Suggested" is a word).
- Typography: two weights only. Emphasis by weight, not by fading the unchanged values, because Figma's secondary text is under 4.5:1.
- Colour: the star is warning orange today (`ui.html:795`), the same colour as the problem above it. A recommendation is not a warning.

### 4. The footer states the decision, then offers it

Re-emphasize.

- Left: the change in words, "Brand Heading → Heading", with a caption below: "Keeps overrides · this instance only". This replaces the helper paragraph that sits above the table today.
- Right: Mark done (quiet), then the primary button at content width.
- Reword the two steps. Today the first press is labelled "Confirm swap" and the second "Apply swap to …", which is backwards. Proposed: "Swap instance", then "Confirm swap" with Cancel.
- Show "Applied. Use Cmd+Z to undo." and repair failures in the footer's caption line. Today they appear in the top-right corner, the farthest point from the click.
- When bulk swap lands (`CONTEXT.md`): primary "Swap all 7", secondary "Swap this one", Mark done as a text button.

Behind it:
- Foundations: one primary, one secondary, one text action; label buttons with the outcome; keep the primary action anchored in view; errors next to their cause.
- Colour: the only solid brand fill on the screen.
- Surface: base surface, hairline above.

### 5. One solid blue control per view

Re-emphasize.

- Rescan becomes a neutral button. It is the primary action only when the queue is empty.
- Mark done's toggled state uses a check icon and the label "Done", not a blue fill.
- The active queue row and the chosen candidate use the selection tint, not a blue stripe or blue outline.

Behind it:
- Foundations: one primary action per view.
- Colour: solid brand means "act". Tint means "selected". They stop competing.

### 6. Queue rows show only what differs

Reduce.

- Whatever every row in a group shares (page, parent, missing value) moves up to one caption under the group header.
- Rows become one line: an index and the one thing that tells them apart (layer name if it differs from the component set, otherwise page and parent, otherwise the index alone).
- Row height goes from 53px to 24px, the UI3 layer-row height. Seven rows take 168px instead of 371px.
- Group header: no fill; 600 weight and a tabular "0/7" carry it.
- Done rows: a check in the index slot and secondary text, not `opacity: 0.62` (`ui.html:497`). "Still detected" keeps its warning tag.
- Default split 42% → 30%, minimum 220px (`ui.html:295`, `ui.html:1174`). With the detail cap from change 2, the default window could drop from 1040px to about 880px.

Behind it:
- Foundations: hierarchy is subtraction; asymmetric columns (narrow navigation, wide work area).
- Typography: `tabular-nums` on the index and counts; one line with ellipsis and a `title`.
- Surface: rows inset 6px from the pane edge so the 6px-radius hover and selected fills have room.

### 7. Top bar: count on the left, utilities on the right

Reorder.

- "7 missing variants" becomes the bar's left-aligned label at 11px/600, with "2 marked done" beside it when there are any.
- Scan options and Rescan move right as quiet buttons.
- Collapse all moves to the queue as an icon button, shown only with two or more groups.
- The bar takes the base surface with a hairline below.

### 8. Scan notes pinned to the foot of the queue

Group.

- "567 nested instances not scanned" and the excluded count sit in a footer fixed to the bottom of the left pane, in caption style. Today they follow the last row and read like an eighth result.
- Add one line saying why nested instances are skipped and what to do about them. Built on 2026-11-20 as plain text under the count, with the wording Jason chose on 2026-11-19 and revised on 2026-11-23: "These sit inside other instances, which the scan doesn't open. To check one, select it, then scan the selection from Scan options."

## System choices

### Type

- One size: 11px on a 16px line, which is UI3's base. The root moves from 12px to 11px. Retire 10, 12, 14 and 15 in the workspace. Hierarchy comes from weight, colour and position, not size.
- Weights: 400 and 600. 600 is used for the detail title, group names, the top-bar count and changed values.
- Line height, unitless: 1.45, which gives the 16px line. Most text has none set today.
- No uppercase. Labels are sentence case.
- `font-variant-numeric: tabular-nums` on every count and index.
- At the root: `font-synthesis: none`, `-webkit-font-smoothing: antialiased`, and a stack of `Inter, system-ui, -apple-system, "Segoe UI", sans-serif`. `ui.html` declares no `@font-face`, so Inter shows only where it is installed; `system-ui` is a closer fallback than Helvetica or Arial.
- Real punctuation: "→" in the swap summary, "…" for `Loading...` (`ui.html:953`), "Type: Brand Heading" instead of `Type=Brand Heading` in prose.
- Wrapping: `text-wrap: pretty` on notes and captions, `white-space: nowrap` on tags and buttons.
- Size floor: the typography skill's floor is 12px. 11px is used throughout because it is the host's size and Jason asked for the current Figma UI. Nothing goes below it.

### Colour (provisional)

All colour stays on `--figma-color-*` tokens. No new hex values. Token names checked against Figma's published list.

- Solid brand (`bg-brand`, `bg-brand-hover`, `bg-brand-pressed`): the one primary button. Also the radio dot and focus ring.
- Selection (`bg-selected`, `#e5f4ff` in light): the active queue row and the chosen candidate.
- Hover and pressed (`bg-hover`, `bg-pressed`): rows and quiet buttons.
- Warning: `icon-warning` and a `bg-warning-tertiary` tag, on a deleted value or "Still detected" only. The word stays in primary text, because `text-warning` is 4.39:1 on white and 3.89:1 on the tint.
- Danger: a removed property and a failed repair, built the same way.
- Text: `text` for anything read to make the decision (names, values, location). `text-secondary` (3.98:1) for labels, column headers, counts and captions only. `text-disabled` (2.11:1) for disabled controls only.
- Disabled uses UI3's token pairs, not opacity (`ui.html:37`): `bg-disabled` with `text-ondisabled` on the primary button, `border-disabled` with `text-disabled` on the others. Done rows use `text-secondary`, not opacity (`ui.html:497`).
- `border-strong` is `#2c2c2c` in light. It is not a slightly stronger hairline; do not use it for dividers.
- White on `bg-brand` is 2.99:1. That is Figma's own primary button, so it stays.

### Surfaces (provisional)

- One base surface (`bg`) for the top bar, both panes, the detail header and the footer.
- Hairlines (`border`) at four seams: under the top bar, between the panes, under the detail header, above the footer.
- A fill means a state or a fixed reference, never structure: hover, selected, the reference row, tags.
- Do not tint a whole pane. `bg-secondary` is darker than `bg` in the light theme and lighter in the dark theme (see `qa/ui-clutter-hierarchy-pass-2`), so a pane fill would read as recessed in one and raised in the other. Small state fills read as "different from its neighbours" in both.
- No cards. Rows have no visible borders. Radii come from UI3's scale (2, 4, 6, 12): 6px on controls and row highlights, 4px on tags. Nothing nests, so no inner-radius problem remains.
- Splitter: a 1px line with an 8px hit area, brand colour on hover, drag and focus only. Today it is a 6px grey bar with two borders (`ui.html:310`).
- No shadows.

### Spacing

- UI3's steps: 4, 6, 8, 12, 16, 20, 24.
- Rows 24px, controls 24px, top bar 40px (a 24px control with 8px above and below).
- 12px pane padding; rows inset 4px with 8px inner padding, so row text lines up with header and footer text.
- `gap` on parents. Remove `.section { margin-top }` (`ui.html:581`) and the default paragraph margins.

## Summary

| Before | After | Why |
| --- | --- | --- |
| Active item described in the rail, the row and the right pane | Described once, in a detail header | One identity per object; the decision pane names its subject |
| Navigation on the left, decision on the right | Both in the detail pane, top to bottom | Reading order follows the work |
| Rescan and Confirm swap both solid blue | Only the swap button is solid blue | One primary action per view |
| Three property cards, two saying "Available" | One reference row; only the deleted value is marked | Hierarchy is subtraction |
| Missing variant and candidates in separate layouts | One table with shared columns | Comparison is a vertical scan |
| Row grids with `auto` tracks; columns drift 5 to 12px | One fixed grid for header and rows | Alignment before decoration |
| Columns spread across about 1,050px | Content-sized columns in a 560px cap | Related values stay within a short eye span |
| 12 candidates in set order, each boxed | Best matches first, the rest folded, no boxes | Fewer options at equal weight |
| "2/3 ★" in warning orange | Tier plus a neutral "Suggested" tag | Words over codes; a recommendation is not a warning |
| Helper paragraph above the table | Caption beside the action | Reassurance belongs where the risk is |
| "Confirm swap", then "Apply swap to …" | "Swap instance", then "Confirm swap" | Label the outcome; confirm second |
| Full-width blue bar | Decision in words, then a content-width button | The footer says what will happen |
| Seven identical two-line rows | Shared location once, seven one-line rows | Show only what differs |
| Group header, selected row and hover share `#f5f5f5` | Selection uses `bg-selected`; headers have no fill | A fill should mean one thing |
| Count in the top-right corner, secondary text | Count is the top bar's label | The headline number leads |
| Status messages in the top-right corner | In the footer, beside the action | Feedback appears where the click was |
| "567 nested instances not scanned" under the last row | Pinned to the foot of the queue, with a reason | It is a scan note, not a result |
| Six sizes, three uppercase label styles | 11px on a 16px line, two weights, no uppercase | UI3's base; hierarchy by weight and position |
| 30px buttons, 53px rows, radii of 3, 4, 6, 8 and 999 | 24px controls and rows, radii of 4 and 6 | UI3 metrics |
| `opacity` for disabled and done | Tokens | Predictable contrast on every surface |
| Decision text in `text-secondary` (3.98:1) | Secondary for labels only | Contrast floor |

## What stays

- The two-pane workbench, the draggable split and the window resize grip.
- One occurrence repaired at a time, with a two-step confirmation.
- Grouping by component set, and sub-grouping for groups over 40 (`ui.html:1911`).
- Figma's theme tokens, and all keyboard and screen-reader behaviour.
- The domain language in `CONTEXT.md`.

## States the structure has to hold

- A property removed from the set: an extra column in the reference row, "—" in candidate rows, a danger tag "Property removed".
- No candidate matches: no tiers, nothing preselected, the existing note above the list, the primary button disabled and the footer line reading "Choose a replacement".
- No sibling variants: the table is replaced by one line and the footer offers Mark done only.
- Five or more properties: cells truncate with a tooltip, as they do today (`ui.html:799`).
- Long layer and page names: the header path wraps to two lines, then truncates with a `title`.
- Armed, applying and failed swaps: all shown in the footer.
- The active item is already done: a "Done" tag in the header and "Mark not done" in the footer.
- Window under 540px: panes stack as they do today; the detail header stays with the detail pane.
- Dark theme: check the selection tint and the warning tag.

## Adopting Figma's current UI (UI3)

Reference: `@create-figma-plugin/ui` v4. Its 4.0.0 release notes say it "Updated the visual design of all components to follow Figma's latest UI3 design." Its stylesheets are the closest thing to a published UI3 spec, so the values below were read from them (`base.css`, the button and the layer row).

| Part | Today | UI3 |
| --- | --- | --- |
| Base text | 12px, no line height set | 11px on a 16px line |
| Weights | 400, 600, and 700 on section heads | 400 and 600 |
| Button height | about 30px (7px padding) | 24px, padding `0 8px` |
| Secondary button | 1px `border`, `bg` fill | 1px `border`, transparent |
| Primary button | `bg-brand`, `text-onbrand` | same |
| Pressed | none | `bg-brand-pressed`, `bg-pressed` |
| Disabled | `opacity: 0.45` | `bg-disabled` and `text-ondisabled`; `border-disabled` and `text-disabled` |
| List row | 53px, two lines, edge to edge, square | 24px: 16px line, 3px padding, 1px transparent border, 6px radius, inset from the pane edge |
| Row hover | none | `bg-hover` |
| Row selected | `bg-secondary` and a 2px brand stripe | `bg-selected` |
| Row description | `text-secondary` | same |
| Radii | 3, 4, 6, 8, 999 | 2, 4, 6, 12 |
| Spacing | 3, 4, 5, 6, 7, 8, 9, 10, 12, 14 | 4, 6, 8, 12, 16, 20, 24 |
| Icons | 14px and 12px, 1.25 to 1.5 stroke | 16px grid; UI3 icons exist only at 16 and 24 |
| Keyboard focus | 2px brand outline, 2px offset | 1px `border-selected` |

How to apply it:

- Declare these as custom properties at the top of the stylesheet, using the library's own names (`--font-size-11`, `--line-height-16`, `--font-weight-bold`, `--space-8`, `--border-radius-6`), and route every size, space and radius through them. With the same names, a later move to the library is a swap, not a second redesign.
- Redraw the five inline icons (target, check, two arrows, chevron) on a 16px grid at one stroke weight.
- Keep the existing 2px focus outline. UI3's 1px focus border is weaker, and the outline was verified in the keyboard pass. This is the one deliberate departure.
- Apply the same tokens to the launch and loading screens (buttons, page checklist, spinner). Their layout does not change. A plugin that is half converted would look worse than either state.

Everything in "Proposed changes" already agrees with UI3: flat panels on one surface, hairlines at seams, inset rounded rows with `bg-selected`, one filled blue button.

## create-figma-plugin: considered

Where the plugin is: not on it. There are no dependencies and no build step. `manifest.json` points at hand-written `code.js` and `ui.html`, and `package.json` holds one test script. Its current version is 4.0.3.

What it would give:

- UI3 components kept current by the library: Button, IconButton, Layer (queue rows), Disclosure (group headers, "10 more"), Banner (the no-match note, scan errors), Checkbox (page checklist), LoadingIndicator, Divider, Text.
- A component model instead of string templates. `renderWorkspace` rebuilds both panes on every change and then restores scroll and focus by hand (`ui.html:1804`, `ui.html:1502`). Preact removes that class of code.
- Typed message helpers between the main thread and the panel.

What it would cost:

- The project's first dependencies and first build step: Preact, the UI and build packages, TypeScript, and Node 22 or later.
- `manifest.json` becomes generated, and `code.js` and `ui.html` become build output from `src/`. The launch packet lists "ships as `code.js` plus `ui.html`" as a readiness point (`specs/community-launch.md`).
- Three test files read or run the shipped files directly: `tests/panel-logic.test.js:12`, `tests/core.test.js:18` and the end-to-end harness. They would need re-pointing at source modules or build output.
- The three parts that make this screen are not in the library: the two-pane frame with its splitter, the grouped queue, and the comparison table. They stay hand-built either way.
- Keyboard and screen-reader behaviour would need re-checking on the library's components.

Recommendation: do not migrate as part of this redesign. Apply UI3 by hand now, with the library's token names, and decide on the migration afterwards as its own piece of work. The library would supply about nine small components while the hard parts stay custom, and doing a toolchain move and a redesign together makes regressions hard to tell from intended changes. The real case for migrating is the component model, not the look.

If Jason prefers to migrate: do it in the same pass as the redesign so the new panel is written once. Keep `PanelLogic` and the scan code as they are, and re-point the tests before touching the UI.

## Decisions

1. Move the selected-item block into the detail pane and remove the rail. **Accepted.**
2. Fold lower-tier candidates behind "N more". **Taken as accepted** under "do as you suggest"; say so if not.
3. Button wording "Swap instance" then "Confirm swap". **Taken as accepted** on the same basis.
4. Adopt UI3. **Accepted.** Route: by hand in `ui.html`. **Decided: build in place.**
5. What should the nested-instances note say? **Decided 2026-11-19, second sentence revised 2026-11-23:** "These sit inside other instances, which the scan doesn't open. To check one, select it, then scan the selection from Scan options." The first wording ended "select it and rescan", which Rescan does not do.
6. Run `/emil-color` and `/emil-surfaces` so the two provisional sections get their proper pass. **Dropped 2026-11-19.**

## What was built differently

- The tags on the missing variant keep the existing words, "Missing value" and "Missing property", not "Deleted" and "Property removed". A value that is gone may have been renamed, not deleted, and the existing words were already in use.
- The footer caption reads "This instance only. Overrides kept where Figma can." The draft's "Keeps overrides" promised more than the README does.
- A set with six variants or fewer shows every candidate, with the lower tier under "Other variants". Folding two or three rows behind a disclosure would hide more than it saves.
- Row chips and variant names keep Figma's own `Property=Value` form.
- Group headers keep the word "done" ("0/7 done"). A bare "0/7" does not say what is being counted.
- A row's number is its place in the whole queue, the same number the details header shows.
- The message about the last action is its own strip above the decision, not a replacement for the caption. It is about the occurrence just handled, and the caption is about the one on screen.
- While a swap is armed, Mark done steps aside and the footer offers only Cancel and Confirm swap.
- "N component sets" and the collapse-all button appear only when there are two or more groups.
- The launch screen's title dropped to 13px. At 18px it was out of scale with an 11px base.
- Warning icons use `text-warning`, not `icon-warning`. Figma's `icon-warning` is a bright yellow meant for filled icons, and these are outlines.
- Not built at the time: bulk swap (separate plan, since built), and the explanation for skipped nested instances (built 2026-11-20, see decision 5).
