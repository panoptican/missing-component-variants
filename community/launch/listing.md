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
