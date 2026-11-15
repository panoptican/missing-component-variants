// Captures the panel screenshot used in the Community thumbnail.
// Runs the real code.js and ui.html in headless Chrome against the test
// harness's fake document (synthetic content only, nothing private).
//
//   node community/capture-panel.js
//
// Writes community/source/panel.png at 2x.
const path = require("node:path");
const { launchBrowser, sleep } = require("../tests/support/browser.js");

async function main() {
  const browser = await launchBrowser();
  if (!browser) {
    throw new Error("Chrome not found. Set CHROME_PATH.");
  }
  try {
    const page = await browser.open("/tests/harness/index.html?scenario=bulkSets");
    await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
    await page.click("#start-scan");
    await page.waitFor(() => Boolean(document.querySelector(".workspace")), { label: "workspace" });

    // Open the first "Hero sm" occurrence: one of three that share a deleted variant.
    const rowId = await page.ui(() => {
      const row = Array.from(document.querySelectorAll(".result-row")).find((r) => r.dataset.layerName === "Hero sm 1");
      return row ? row.dataset.rowId : null;
    });
    await page.click(`[data-row-id="${rowId}"]`);
    await sleep(400);

    // Choose the suggested replacement so the preview and "Swap all 3" show.
    const variantId = await page.ui(() => {
      const rows = Array.from(document.querySelectorAll("[data-variant-id]"));
      const suggested = rows.find((r) => /Suggested/.test(r.textContent)) || rows[0];
      return suggested.dataset.variantId;
    });
    await page.click(`[data-variant-id="${variantId}"]`);
    await sleep(400);

    // The fake document renders previews as a flat block. Stand in a heading
    // sample, closer to what Figma renders for a real text component.
    await page.ui(() => {
      const img = document.querySelector(".variant-preview-image");
      if (img) {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="176" height="64" viewBox="0 0 176 64">'
          + '<text x="88" y="44" text-anchor="middle" font-family="Inter, -apple-system, Helvetica, Arial" font-size="34" font-weight="700" fill="#1d1d1f">Heading</text></svg>';
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      }
    });

    // Shrink the plugin window so the screenshot has no empty space below the content.
    await page.host(() => {
      const frame = document.getElementById("plugin-ui");
      frame.style.height = "560px";
    });
    await sleep(300);

    const out = path.join(__dirname, "source", "panel.png");
    await page.screenshot(out);
    console.log(out);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
