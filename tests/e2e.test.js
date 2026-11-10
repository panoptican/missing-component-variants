// End-to-end tests: the real code.js and ui.html running together in headless
// Chrome against a fake Figma document (tests/harness). They check what a
// person sees and can do in the panel, not how the source is written.
//
// Run one test and keep a screenshot:  SCREENSHOTS=qa/e2e node --test tests/e2e.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { launchBrowser } = require("./support/browser.js");

const SCREENSHOT_DIR = process.env.SCREENSHOTS ? path.resolve(process.env.SCREENSHOTS) : null;
let browser = null;

test.before(async () => {
  browser = await launchBrowser();
});

test.after(async () => {
  if (browser) {
    await browser.close();
  }
});

function e2e(name, run) {
  test(name, async (t) => {
    if (!browser) {
      t.skip("Chrome not found. Set CHROME_PATH to run the end-to-end tests.");
      return;
    }
    await run(t);
  });
}

// Opens the panel on a scenario and waits for scan options.
async function openPanel(scenario, options) {
  const settings = options || {};
  const select = settings.select ? `&select=${encodeURIComponent(settings.select.join("|"))}` : "";
  const page = await browser.open(`/tests/harness/index.html?scenario=${scenario}${select}`);
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  return page;
}

async function chooseScope(page, scope) {
  await page.click(`[data-scope="${scope}"]`);
  await page.waitFor((expected) => document.querySelector(`[data-scope="${expected}"]`).classList.contains("selected"), { args: [scope] });
}

async function waitForWorkspace(page) {
  await page.waitFor(() => Boolean(document.querySelector(".workspace")), { label: "workspace" });
}

// Scans with the given scope and waits for the results.
async function scan(page, scope) {
  if (scope) {
    await chooseScope(page, scope);
  }
  await page.click("#start-scan");
  await waitForWorkspace(page);
}

// Clicks the result row with this title.
async function clickRow(page, name) {
  const id = await page.ui((title) => {
    const row = Array.from(document.querySelectorAll(".result-row")).find((candidate) => candidate.querySelector(".row-title").textContent.trim() === title);
    return row ? row.dataset.rowId : null;
  }, name);
  assert.ok(id, `row "${name}" is listed`);
  await page.click(`[data-row-id="${id}"]`);
  await waitForActive(page, name);
}

function waitForActive(page, name) {
  return page.waitFor((title) => {
    const rail = document.querySelector(".active-rail-title");
    return Boolean(rail) && rail.textContent.trim() === title;
  }, { args: [name], label: `"${name}" to become active` });
}

function rowNames(page) {
  return page.ui(() => Array.from(document.querySelectorAll(".result-row .row-title")).map((row) => row.textContent.trim()));
}

function activeRailName(page) {
  return page.text(".active-rail-title");
}

function statusText(page) {
  return page.text("#status");
}

async function screenshot(page, name) {
  if (SCREENSHOT_DIR) {
    await page.screenshot(path.join(SCREENSHOT_DIR, `${name}.png`));
  }
}

e2e("a current-page scan lists missing variant occurrences grouped by component set", async () => {
  const page = await openPanel("basic");
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Badge", "Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"]);
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".group-header")).map((header) => header.textContent.replace(/\s+/g, " ").trim())),
    ["Badge 0/2 done", "CTA 0/1 done", "Table cell 0/3 done"]
  );
  assert.equal(await statusText(page), "6 missing variants");
  await screenshot(page, "scan-results");
});

e2e("Next skips occurrences marked done and wraps around the list", async () => {
  const page = await openPanel("basic");
  await scan(page);

  await clickRow(page, "Badge");
  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));

  // From the last row, Next wraps past the done Badge to Loose badge.
  await clickRow(page, "Cell 3");
  await page.click("#rail-next");
  await waitForActive(page, "Loose badge");

  await page.click("#rail-previous");
  await waitForActive(page, "Cell 3");
});

e2e("an occurrence marked done stays done after a rescan and is flagged still detected", async () => {
  const page = await openPanel("basic");
  await scan(page);

  await page.click("#rail-toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".result-row.done")));
  const doneName = await page.text(".result-row.done .row-title");

  await page.click("#rescan");
  await page.waitFor(() => Boolean(document.querySelector(".result-row .badge.warning")), { label: "still detected badge" });

  assert.equal(await page.text(".result-row.done .row-title"), doneName);
  assert.equal(await page.text(".result-row.done .badge.warning"), "Still detected");
});

// #28
e2e("a selection that includes text and shape layers scans the rest and skips them", async () => {
  const page = await openPanel("basic", { select: ["Card", "Label", "Divider"] });
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);
  assert.equal(await statusText(page), "2 missing variants");
  assert.ok(await page.ui(() => Boolean(document.getElementById("rescan"))), "the scan completed, so Rescan is offered");
});

// #45
e2e("a frame and an instance inside it, both selected, list the instance once", async () => {
  const page = await openPanel("basic", { select: ["Card", "Badge"] });
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);
  assert.equal(await statusText(page), "2 missing variants");
});

// #45, found in review: skipping an instance as nested must not stop it
// being scanned when the user also selected it directly.
e2e("a nested instance the user selected directly is scanned, whichever order the selection is in", async () => {
  let page = await openPanel("nested", { select: ["Panel"] });
  await scan(page);
  assert.deepEqual(await rowNames(page), [], "inside Outer it is nested, and not scanned");
  assert.equal(await page.text(".diagnostics-note"), "1 nested instance not scanned");

  page = await openPanel("nested", { select: ["Panel", "Inner"] });
  await scan(page);
  assert.deepEqual(await rowNames(page), ["Inner"], "selected after the frame that holds it");
  assert.equal(await page.ui(() => Boolean(document.querySelector(".diagnostics-note"))), false, "and no longer counted as skipped");

  page = await openPanel("nested", { select: ["Inner", "Panel"] });
  await scan(page);
  assert.deepEqual(await rowNames(page), ["Inner"], "selected before the frame that holds it");
  assert.equal(await page.ui(() => Boolean(document.querySelector(".diagnostics-note"))), false);
});

// #30
e2e("the excluded footer leaves out healthy instances and counts nested instances on their own", async () => {
  const page = await openPanel("basic");
  await scan(page);

  // "Lost icon" has no main component. Healthy instances are not counted.
  assert.equal(await page.text(".diagnostics-header span"), "1 excluded or unknown instance");
  // One nested instance inside Badge, two inside Healthy badge; their text
  // layers are not instances and are not counted.
  assert.equal(await page.text(".diagnostics-note"), "3 nested instances not scanned");

  await page.click("#show-diagnostics");
  await page.waitFor(() => Boolean(document.querySelector(".diagnostics-table")));
  const rows = await page.ui(() => Array.from(document.querySelectorAll(".diagnostics-row")).map((row) => Array.from(row.children).map((cell) => cell.textContent.trim())));
  assert.deepEqual(rows, [["Main component is missing. Only missing variants can be repaired here.", "1"]]);
  await screenshot(page, "excluded-footer");
});

// #31
e2e("a healthy library instance with a slash in its name is not reported as unknown", async () => {
  const page = await openPanel("basic");
  await scan(page);

  // Only "Lost icon" is left: "Contact form" comes from a library and is healthy.
  assert.equal(await page.text(".diagnostics-header span"), "1 excluded or unknown instance");
  await page.click("#show-diagnostics");
  await page.waitFor(() => Boolean(document.querySelector(".diagnostics-table")));
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".diagnostics-row span:first-child")).map((cell) => cell.textContent.trim())),
    ["Main component is missing. Only missing variants can be repaired here."]
  );
});

// #31, from review: when two sets could explain an orphan name, the one whose
// property count fits the values is chosen.
e2e("an orphan name two sets could explain goes to the set its values fit", async () => {
  const page = await openPanel("slashAmbiguous");
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Close"]);
  assert.equal(await page.text(".group-header span:nth-child(2)"), "Button");
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".missing-variant-row")).map((row) => [row.children[0].textContent.trim(), row.children[1].textContent.trim()])),
    [["Type", "Icon"], ["Size", "XL"]]
  );
});

// #31
e2e("a missing variant of a component set named with a slash is found under that set", async () => {
  const page = await openPanel("slash");
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Save"]);
  assert.equal(await page.text(".group-header span:nth-child(2)"), "Buttons/Button");
  // The deleted variant's values line up with the set's own properties.
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".missing-variant-row")).map((row) => [row.children[0].textContent.trim(), row.children[1].textContent.trim()])),
    [["Kind", "Secondary"], ["Size", "Large"]]
  );
});
