# Missing Component Variants

## Tagline

Find instances left behind by a deleted variant and swap them to a replacement.

## Plugin description

You deleted a variant last week. Today you found an instance that still looks exactly like it. How many more are in the file?

Missing Component Variants finds the instances that used a deleted variant and groups them by component set. Scan a selection, the current page, or the pages you choose. Pick a result to see it on the canvas, compare the old properties with the variants still in the set, and preview a replacement.

Swap one instance, or review how many lost the same variant and confirm the whole batch. Figma handles the swap the same way it does when you change a variant by hand. If the main component is gone, the plugin lists the instance separately so you can find it on the canvas.

Try it at the pickup counter in the playground. Sam’s oat cortado is ready, but order 408 still has a badge that says “Lost in transit.” Give it the Ready badge, then try fixing three specials buttons in one go.

The plugin is free and runs locally in Figma. [Report a bug or request a feature](https://github.com/panoptican/missing-component-variants/issues).

## Playground file description

Sam’s oat cortado is ready, but the pickup board still says “Lost in transit.” The café deleted that variant from its Order Badge component set. Order 408 still uses it.

Duplicate this file and run Missing Component Variants on the Pickup counter page. Find order 408 and swap its badge to Ready · Small. Then open Menu specials to try a bulk repair. Three buttons share the same deleted style, so you can choose one replacement and swap all three together.

## Publishing files

- [128 × 128 icon](icon-128.png) and [1024 × 1024 master](icon-master.png)
- [Community thumbnail](01-cover.png)
- [Replacement preview](02-review.png)
- [Playground preview](03-playground.png)
- [Bulk-swap preview](04-bulk-swap.png)
- [Illustrated walkthrough](05-walkthrough.mp4)
- [Editable Figma playground](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=2-82) and [custom file thumbnail](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=11-1409)

## Production notes

The PNGs are 1920 × 1080 apart from the icons. The walkthrough shows illustrated controls as the shipped plugin scans and repairs order 408 in the browser harness. Its before-and-after order lists come from Figma, where the native swap ran on a temporary copy.

The cup carries the order number visitors repair on the first page. The missing-variant warning, replacement choices, swap button and pointing glove are editable Figma layers. The bulk-swap drawing shows three menu buttons changing to Primary · Medium. Built-in ImageGen produced the cup and plugin icon. [Community cover](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=11-1387) · [Carousel and walkthrough artwork](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=17-2491) · [Transparent mascot artwork](../source/order-408-cup.png).

<details>
<summary>ImageGen prompt for the order 408 mascot</summary>

Use case: illustration-story. Make ONE isolated, screenprint-ready, very flat vintage American diner mascot illustration for a fictional espresso counter, on a transparent background. Full body, complete silhouette with clear negative space, square image. A jaunty little ceramic demitasse cup full of coffee in mid-stride, running toward the right, with two bendy legs and huge simple comic shoes. The broad low cup is the character's head and torso, a single open C-shaped handle on the left, two expressive oval eyes and a broad sideways grin. A small gloved hand lifts a clearly recognizable wide cream paper order slip over its head on the upper right. On that slip, in big ultramarine block numerals, ONLY the exact text “408”. Other arm swings freely. One elegant curl of steam and a couple of brisk motion strokes. Authentic hand-inked 1940s menu matchbook illustration, witty confident silhouette, bold varied contour, slightly tilted action pose, legible at 90 pixels. Use exactly three solid spot inks: deep ultramarine blue outlines and shadows (#202C79), warm ivory cup and gloves (#FFF3D8), tomato red shoes and accent (#F45137). Use ivory opaque fills inside the silhouette. Zero gradients, shading, texture, halftone, 3-D bevel, glossy highlights or drop shadows. No surrounding poster, signage, backdrop, logo lettering, decorative badge, caption, additional words, or watermark. The whole character fits comfortably in the canvas.

</details>

<details>
<summary>ImageGen prompt for the icon</summary>

Use case: logo-brand. Design a new square Figma plugin icon that belongs to the same family as the two supplied icons. Borrow only the visual construction: a very simple bold central symbol on solid black, screenprinted spot inks, subtly rough edges, multiply-overprinted intersections and fine paper grain. Create a new symbol for REPLACING A MISSING TILE: one thick rounded-square diamond RING in vivid warm violet, with a clearly open black diamond-shaped hole, and one solid matching small rounded diamond in bright golden apricot, displaced diagonally toward the upper right as if lifted out of the ring. The golden diamond crosses the upper right rim in just one place to make a rich red-orange overprint, leaving the majority of the hole clearly visible. Ring and tile should read instantly as two simple related silhouettes, one vacancy and one replacement. Center the compact glyph, occupying about 68% of the canvas, with generous uniform pure black padding. Large simple shapes that read at 32 pixels. Flat two-dimensional ink on black. No type, letters, arrows, outlines around the art, extra tiles, dotted lines, border, framing, highlights, gradients, 3D, shadows, or coffee cup. Square full bleed black canvas.

</details>
