# Missing Component Variants

## Tagline

Find instances left behind by a deleted variant and swap them to a replacement.

## Description

You deleted a variant last week. Today you found an instance that still looks exactly like it. How many more are in the file?

Missing Component Variants finds the instances that used a deleted variant and groups them by component set. Scan a selection, the current page, or the pages you choose. Pick a result to see it on the canvas, compare the old properties with the variants still in the set, and preview a replacement.

Swap one instance, or review how many lost the same variant and confirm the whole batch. Figma handles the swap the same way it does when you change a variant by hand. If the main component is gone, the plugin lists the instance separately so you can find it on the canvas.

Try it at the pickup counter in the playground. Sam’s oat cortado is ready, but order 408 still has a badge that says “Lost in transit.” Give it the Ready badge, then try fixing three specials buttons in one go.

The plugin is free and runs locally in Figma. [Report a bug or request a feature](https://github.com/panoptican/missing-component-variants/issues).

## Publishing files

- [128 × 128 icon](icon-128.png) and [1024 × 1024 master](icon-master.png)
- [Community thumbnail](01-cover.png)
- [Replacement preview](02-review.png)
- [Playground preview](03-playground.png)
- [Bulk-swap preview](04-bulk-swap.png)
- [Silent walkthrough](05-walkthrough.mp4)
- [Editable Figma playground](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=2-82) and [custom file thumbnail](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=11-1409)

## Production notes

The PNGs are 1920 × 1080 apart from the icons. The walkthrough uses the shipped panel and scan and repair code in the browser harness with the playground’s orders. The two views of Sam’s ticket come from Figma, before and after a native swap on a temporary copy. The first page of the playground still has the missing badge.

The cover typography and layout are editable on the Thumbnail page. Built-in ImageGen produced the espresso-machine image and printed icon. [Cover artwork in Figma](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=11-1387).

<details>
<summary>ImageGen prompt for the espresso machine</summary>

Use case: product-mockup. Create the photographic hero artwork for a design tool about replacing a missing variant, set in a late-night espresso bar. Square or slightly portrait composition, no typography or other graphics will be added over the photograph. Extremely art-directed macro still life of a vintage commercial espresso machine's sloping piano-key control panel, glamorous heavy oxblood / black cherry enamel body, aged brushed stainless-steel bezel, warm ivory square bakelite pushbuttons in a small orderly grid. One conspicuous empty dark square socket in the middle-right foreground, revealing a satisfying tiny metal switch stem; directly above that exact empty space a single saffron-yellow square bakelite keycap hovers completely separate about one key-height in the air, tilted enough to see its edge and a little of its underside. The yellow key has ONE clean black line pictogram of a coffee cup. The other cream keys have simple, understated black cup pictograms. Low three-quarter macro view. Make both the key and its matching opening unmistakable from a distance. Rich dark burgundy seamless studio backdrop; the control surface comes diagonally from bottom left and continues beyond crop at lower right. Top third mostly dark atmosphere around the floating key. Warm cinematic side light, deep occlusion shadows, authentic worn edges and satin steel, razor sharp details, editorial industrial product photography, analog coffee equipment catalog circa 1978. Sophisticated, purposeful and tactile. Fill composition with the object. No people, hands, text, numbers, labels, arrows, frames, logos, watermark, typography, schematic or infographic.

</details>

<details>
<summary>ImageGen prompt for the icon</summary>

Use case: logo-brand. Design a new square Figma plugin icon that belongs to the same family as the two supplied icons. Borrow only the visual construction: a very simple bold central symbol on solid black, screenprinted spot inks, subtly rough edges, multiply-overprinted intersections and fine paper grain. Create a new symbol for REPLACING A MISSING TILE: one thick rounded-square diamond RING in vivid warm violet, with a clearly open black diamond-shaped hole, and one solid matching small rounded diamond in bright golden apricot, displaced diagonally toward the upper right as if lifted out of the ring. The golden diamond crosses the upper right rim in just one place to make a rich red-orange overprint, leaving the majority of the hole clearly visible. Ring and tile should read instantly as two simple related silhouettes, one vacancy and one replacement. Center the compact glyph, occupying about 68% of the canvas, with generous uniform pure black padding. Large simple shapes that read at 32 pixels. Flat two-dimensional ink on black. No type, letters, arrows, outlines around the art, extra tiles, dotted lines, border, framing, highlights, gradients, 3D, shadows, or coffee cup. Square full bleed black canvas.

</details>
