# Missing Component Variants

Deleting a variant in Figma can leave instances that still look right on the canvas. Missing Component Variants finds those instances and lets you reconnect them to a variant that still exists in the same component set. You can repair one instance or confirm a swap for every instance in the scan that lost the same variant.

[Try the playground](https://www.figma.com/design/k6OSQHlvKTOO9vgdu1mVlc/Missing-Component-Variants-Playground?node-id=2-82) · [Report a bug or request a feature](https://github.com/panoptican/missing-component-variants/issues/new/choose)

![Illustration of a repair. The Order Badge lost its “Lost in transit” variant, and the selected replacement is “Ready” in the same size.](community/launch/02-review.png)

## Try a repair

To run the plugin from this repo, download or clone it. In Figma Desktop, choose **Plugins → Development → Import plugin from manifest**, select `manifest.json`, and open **Missing Component Variants** from the Development menu. The plugin runs directly from these files.

1. Duplicate the playground and open the **Pickup counter** page. Sam’s oat cortado is ready, but order 408 still says **Lost in transit**.
2. In the plugin, choose **Current page** and click **Start scan**. Select **Order 408 Status Badge** in the results to find it on the canvas.
3. Choose **Ready · Small**, check the preview, and click **Swap instance**. Order 408 now has the Ready badge. You can undo the swap in Figma.
4. Open the **Menu specials** page to try a batch. Three buttons share a deleted style. Choose **Primary · Medium**, click **Swap all 3**, then **Confirm swap of 3**.

## Using it in your own file

Choose **Selection** to check a few layers, **Current page** to check the page you’re on, or **Whole file** to pick the pages to include. Results are grouped by component set. Skip any instance you want to leave for later. A bulk swap covers only the remaining instances of that same missing variant in your scan.

The plugin looks for the original component set in the file you scan. Swaps use Figma’s native instance swap, so check text, visibility, and other overrides as you would after a manual swap. Scanning and previewing leave your layers alone. The plugin makes no network requests.

## Troubleshooting and support

- **An instance is listed under Excluded.** Open its row to read the reason. If its main component is missing or the plugin can’t identify a replacement set, use **Reveal in Figma** to inspect the layer.
- **A nested instance was skipped.** A page scan skips instances inside other instances. Select the nested instance itself, open **Scan options**, and run a **Selection** scan.
- **The report looks wrong.** Include the scan scope, what you expected, and what the plugin showed. If you can reproduce it in the playground, the page and layer name are enough to identify the example. Use sample content for screenshots or files you share in a public issue.

[Search existing issues](https://github.com/panoptican/missing-component-variants/issues) · [Open a bug report or feature request](https://github.com/panoptican/missing-component-variants/issues/new/choose)

## Development

`code.js` handles the Figma document. `ui.html` contains the panel. There is no build step or package installation. To run the checks, use the Node version in [.nvmrc](.nvmrc) and Google Chrome or Chromium. Set `CHROME_PATH` if the browser is installed outside a standard location.

```sh
npm test
node --check code.js
git diff --check
```

The browser tests run the plugin against a simulated Figma document. They skip if Chrome is unavailable. To click through the same fixtures, run `python3 -m http.server 8123 --bind 127.0.0.1` from the repo root and open `http://127.0.0.1:8123/tests/harness/index.html?scenario=basic`. For a bulk swap or excluded instance, change the scenario to `bulkSets` or `excluded`. To save screenshots from the tests, run `SCREENSHOTS=qa/e2e node --test tests/e2e.test.js`.

Use Figma Desktop to check native undo, canvas navigation, and override behavior. The [verification notes](specs/verification.md) record those checks. The [Community submission packet](community/launch/listing.md) contains the listing copy and artwork.
