// End-to-end tests: the real code.js and ui.html running together in headless
// Chrome against a fake Figma document (tests/harness). They check what a
// person sees and can do in the panel, not how the source is written.
//
// Run one test and keep a screenshot:  SCREENSHOTS=qa/e2e node --test tests/e2e.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { launchBrowser, sleep } = require("./support/browser.js");

const SCREENSHOT_DIR = process.env.SCREENSHOTS ? path.resolve(process.env.SCREENSHOTS) : null;
// A little longer than the panel waits after arming a swap before it will
// apply one. Tests that confirm and then apply pause this long in between.
const ARM_SETTLE_MS = 450;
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
  const topbarShown = () => page.ui(() => getComputedStyle(document.querySelector(".topbar")).display !== "none");
  assert.equal(await topbarShown(), false, "scan options has no top bar");
  await scan(page);
  assert.equal(await topbarShown(), true, "the workspace has a top bar");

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

// Starts a scan that pauses once `reads` instances have been inspected, and
// waits for the loading screen to report a finding.
async function startHeldScan(page, reads) {
  await page.host((count) => window.figma.__harness.holdInspectionsAfter(count), reads);
  await page.click("#start-scan");
  await page.waitFor(() => {
    const copy = document.querySelector(".loading-copy");
    return Boolean(copy) && /candidates? checked/.test(copy.textContent);
  }, { label: "scan progress on the loading screen" });
}

function releaseScan(page) {
  return page.host(() => window.figma.__harness.releaseInspections());
}

// #29
e2e("N, P, and Space do nothing while a scan is running", async () => {
  const page = await openPanel("basic");
  await startHeldScan(page, 2);

  await page.focusPanel();
  await page.key("n");
  await page.key("p");
  await page.key("Space");
  await sleep(100);

  assert.ok(await page.ui(() => Boolean(document.querySelector(".loading-screen"))), "the loading screen is still showing");
  assert.equal(await page.ui(() => Boolean(document.querySelector(".workspace"))), false, "the workspace is not drawn over it");
  assert.equal(await page.host(() => window.figma.__harness.log.filter((entry) => entry.type === "zoom").length), 0, "the canvas did not move");

  await releaseScan(page);
  await waitForWorkspace(page);
  assert.equal(await page.ui(() => document.querySelectorAll(".result-row.done").length), 0, "nothing was marked done");
});

// #29
e2e("a background check that answers after returning to scan options leaves scan options showing", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");

  // Fix CTA by hand so its check answers "healthy", then leave before it does.
  await page.host(() => {
    const harness = window.figma.__harness;
    harness.layer("CTA").__setMain(harness.componentSet("CTA").children[0]);
    harness.holdInspections();
  });
  await page.click("#rail-next");
  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  await releaseScan(page);
  await page.waitFor(() => window.figma.__harness.posted("check-result").length === 1, { inHost: true });
  await sleep(50);

  assert.ok(await page.ui(() => Boolean(document.getElementById("start-scan"))), "scan options is still showing");
  assert.equal(await page.ui(() => Boolean(document.querySelector(".workspace"))), false, "no workspace was drawn over it");
});

// #37
e2e("pressing Start scan twice runs one scan, and the loading screen appears at once", async () => {
  const page = await openPanel("basic");
  await page.host(() => window.figma.__harness.holdInspectionsAfter(0));

  const loadingAtOnce = await page.ui(() => {
    document.getElementById("start-scan").click();
    const loading = Boolean(document.querySelector(".loading-screen"));
    const secondPress = document.getElementById("start-scan");
    if (secondPress) {
      secondPress.click();
    }
    return loading;
  });
  assert.equal(loadingAtOnce, true, "the first press replaces scan options with the loading screen");

  await releaseScan(page);
  await waitForWorkspace(page);
  assert.equal(await page.host(() => window.figma.__harness.received("start-scan").length), 1);
  assert.equal((await rowNames(page)).length, 6);
});

// #37
e2e("the panel ignores a scan it did not ask for", async () => {
  const page = await openPanel("basic");
  // A scan started behind the panel's back, with an id the panel never issued.
  await page.host(() => {
    window.figma.ui.onmessage({ type: "start-scan", payload: { scanId: 901, scope: "current-page", pageIds: [] } });
  });
  await page.waitFor(() => window.figma.__harness.posted("scan-complete").length === 1, { inHost: true });
  await sleep(100);

  assert.ok(await page.ui(() => Boolean(document.getElementById("start-scan"))), "the panel stayed on scan options");
  assert.equal(await page.ui(() => Boolean(document.querySelector(".workspace"))), false, "and showed none of that scan's results");
});

// #24
e2e("Start scan is disabled with no pages ticked, and the footer says what to do", async () => {
  const page = await openPanel("basic");
  await chooseScope(page, "whole-file");
  await page.click("#deselect-all-pages");
  await page.waitFor(() => document.querySelectorAll("[data-page-id]:checked").length === 0);

  assert.equal(await page.ui(() => document.getElementById("start-scan").disabled), true);
  assert.equal(await page.text("#launch-summary"), "Choose at least one page to scan.");

  await page.click("#select-all-pages");
  await page.waitFor(() => !document.getElementById("start-scan").disabled);
  assert.equal(await page.text("#launch-summary"), "3 pages selected");
});

// #24
e2e("a scan that fails returns to scan options and shows the error there", async () => {
  const page = await openPanel("basic");
  await page.host(() => {
    window.figma.__harness.failNextFind = "Simulated Figma failure";
  });
  await page.click("#start-scan");
  await page.waitFor(() => Boolean(document.querySelector(".launch-notice")), { label: "an error notice on scan options" });

  assert.equal(await page.text(".launch-notice"), "Scan failed: Simulated Figma failure");
  assert.ok(await page.ui(() => document.querySelector(".launch-notice").offsetParent !== null), "the notice is visible");
  assert.ok(await page.ui(() => Boolean(document.getElementById("start-scan"))), "scan options is showing");
  await screenshot(page, "scan-error-on-scan-options");
});

// #42
e2e("ticking a single page updates the counts at once and keeps focus on the checkbox", async () => {
  const page = await openPanel("basic");
  await chooseScope(page, "whole-file");
  assert.equal(await page.text(".page-list-count"), "3/3 pages selected");

  await page.click(".page-option:nth-of-type(1) input");
  assert.equal(await page.text(".page-list-count"), "2/3 pages selected");
  assert.equal(await page.text("#launch-summary"), "2 pages selected");
  assert.ok(await page.ui(() => document.activeElement === document.querySelector(".page-option:nth-of-type(1) input")), "focus stays on the checkbox");

  await page.click(".page-option:nth-of-type(2) input");
  await page.click(".page-option:nth-of-type(3) input");
  assert.equal(await page.text(".page-list-count"), "0/3 pages selected");
  assert.equal(await page.ui(() => document.getElementById("start-scan").disabled), true);
});

function cancelButtonShown(page) {
  return page.ui(() => {
    const button = document.getElementById("cancel");
    return Boolean(button) && button.offsetParent !== null;
  });
}

// #23
e2e("Cancel on the loading screen stops the scan and lists what was found so far, sorted", async () => {
  const page = await openPanel("basic");
  // Cell 1 to 3 and Badge are inspected; CTA is in flight when Cancel is pressed.
  await startHeldScan(page, 4);
  await page.waitFor(() => /4 candidates checked/.test(document.querySelector(".loading-copy").textContent));
  assert.equal(await cancelButtonShown(page), true, "the loading screen has a Cancel button");
  await screenshot(page, "loading-screen-with-cancel");

  await page.click("#cancel");
  await releaseScan(page);
  await waitForWorkspace(page);

  assert.deepEqual(await rowNames(page), ["Badge", "CTA", "Cell 1", "Cell 2", "Cell 3"]);
  assert.equal(await statusText(page), "Scan canceled. 5 missing variants found so far.");
  assert.ok(await page.ui(() => Boolean(document.getElementById("rescan"))), "Rescan is offered");
});

// #23
e2e("canceling before anything is found returns to scan options and says so", async () => {
  // "Contact form" is a healthy library instance, so nothing has been found
  // when the scan stops after it.
  const page = await openPanel("basic", { select: ["Contact form", "Card"] });
  await startHeldScan(page, 0);
  await page.click("#cancel");
  await releaseScan(page);
  await page.waitFor(() => Boolean(document.querySelector(".launch-notice")), { label: "a notice on scan options" });

  assert.equal(await page.text(".launch-notice"), "Scan canceled before any missing variants were found.");
});

// #23
e2e("the first loading screen, before scan options, has nothing to cancel", async () => {
  const page = await browser.open("/tests/harness/index.html?scenario=basic");
  // Scan options replaces the first loading screen almost at once; what
  // matters is that a scan's loading screen is the only one offering Cancel.
  await page.waitFor(() => Boolean(document.getElementById("start-scan")));
  assert.equal(await cancelButtonShown(page), false);
});

function scansCompleted(page) {
  return page.host(() => window.figma.__harness.posted("scan-complete").length);
}

// Presses Rescan and waits for the new scan's results.
async function rescan(page) {
  const before = await scansCompleted(page);
  await page.click("#rescan");
  await page.waitFor((count) => window.figma.__harness.posted("scan-complete").length > count, { inHost: true, args: [before], label: "the rescan to complete" });
  await waitForWorkspace(page);
}

async function waitForGoTo(page, name) {
  await page.waitFor((layerName) => window.figma.__harness.selectionNames().join() === layerName, { inHost: true, args: [name], label: `Go to to select "${name}"` });
}

// #25
e2e("Rescan after a Selection scan repeats the original selection, not the instance Go to selected", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  await scan(page);
  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);

  // Next runs Go to, which replaces the file's selection with one instance.
  await clickRow(page, "Badge");
  await page.click("#rail-next");
  await waitForGoTo(page, "CTA");

  await rescan(page);
  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);
  assert.equal(await statusText(page), "2 missing variants");
});

// #25
e2e("Scan options after a Selection scan puts the original selection back for the next scan", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  await scan(page);
  await clickRow(page, "CTA");
  await waitForGoTo(page, "CTA");

  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  await waitForGoTo(page, "Card");

  await page.click("#start-scan");
  await waitForWorkspace(page);
  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);
});

// #25
e2e("Scan options leaves a selection the user made themselves alone", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  await scan(page);
  await clickRow(page, "CTA");
  await waitForGoTo(page, "CTA");

  // The user selects another frame on the canvas.
  await page.host(() => {
    window.figma.currentPage.selection = [window.figma.__harness.layer("Table")];
  });
  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  await sleep(100);

  assert.deepEqual(await page.host(() => window.figma.__harness.selectionNames()), ["Table"]);
});

// #25, found in review: the selection can change while the plugin is still
// looking up the layers to put back.
e2e("Scan options does not overwrite a selection made while it was restoring the old one", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  await scan(page);
  await clickRow(page, "CTA");
  await waitForGoTo(page, "CTA");

  // While the main thread is looking up Card again, the user selects Table.
  await page.host(() => {
    const harness = window.figma.__harness;
    harness.beforeNextLookup = () => {
      window.figma.currentPage.selection = [harness.layer("Table")];
    };
  });
  await page.click("#back");
  await page.waitFor(() => window.figma.__harness.received("restore-scan-selection").length === 1, { inHost: true });
  await page.waitFor(() => window.figma.__harness.beforeNextLookup === null, { inHost: true, label: "the lookup to run" });
  await sleep(100);

  assert.deepEqual(await page.host(() => window.figma.__harness.selectionNames()), ["Table"]);
});

// #36
e2e("after a scan the first occurrence in the list is active, not the first one found", async () => {
  const page = await openPanel("basic");
  await scan(page);

  // The scan meets the Table frame first, but Badge sorts to the top.
  assert.equal(await activeRailName(page), "Badge");
  assert.ok(await page.ui(() => document.querySelector(".result-row").classList.contains("selected")), "the top row is the selected one");
});

// #36
e2e("a rescan keeps the occurrence the user was on", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");

  await rescan(page);
  assert.equal(await activeRailName(page), "CTA");
});

// #36
e2e("a new scan starts on the first occurrence that is not marked done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Badge");
  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));

  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  await page.click("#start-scan");
  await waitForWorkspace(page);

  assert.equal(await activeRailName(page), "Loose badge");
});

async function toggleSubgroup(page, label) {
  const key = await page.ui((title) => {
    const header = Array.from(document.querySelectorAll(".subgroup-header")).find((candidate) => candidate.querySelector(".subgroup-title").textContent.trim() === title);
    return header ? header.dataset.subgroupKey : null;
  }, label);
  assert.ok(key, `subgroup "${label}" is listed`);
  await page.ui((subgroupKey) => {
    Array.from(document.querySelectorAll(".subgroup-header")).find((candidate) => candidate.dataset.subgroupKey === subgroupKey).click();
  }, key);
}

// #33
e2e("a subgroup opens on the first click and closes on the second", async () => {
  const page = await openPanel("large");
  await scan(page);
  assert.deepEqual(await rowNames(page), ["Badge"], "the Table cell subgroup starts collapsed");

  await toggleSubgroup(page, "Column");
  assert.equal((await rowNames(page)).length, 46, "one click opens it");

  await toggleSubgroup(page, "Column");
  assert.deepEqual(await rowNames(page), ["Badge"], "a second click closes it");
});

function resultsScrollTop(page) {
  return page.ui(() => Math.round(document.getElementById("results").scrollTop));
}

function focusedControl(page) {
  return page.ui(() => {
    const element = document.activeElement;
    if (!element || element === document.body) {
      return null;
    }
    return element.id || element.dataset.rowId || element.dataset.variantId || element.tagName;
  });
}

// True when the active row is drawn and fully in view below the sticky rail.
function activeRowInView(page) {
  return page.ui(() => {
    const results = document.getElementById("results");
    const row = results.querySelector(".result-row.selected");
    if (!row) {
      return false;
    }
    const rail = results.querySelector(".active-rail").getBoundingClientRect();
    const view = results.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    return rect.top >= rail.bottom - 1 && rect.bottom <= view.bottom + 1;
  });
}

// Opens the large list and scrolls it partway down.
async function openScrolledList(page) {
  await scan(page);
  await toggleSubgroup(page, "Column");
  await page.ui(() => {
    document.getElementById("results").scrollTop = 900;
  });
  return resultsScrollTop(page);
}

// #32
e2e("clicking a row, marking done, choosing a replacement, and arming keep the list's scroll position and keyboard focus", async () => {
  const page = await openPanel("large");
  const scrolledTo = await openScrolledList(page);
  assert.ok(scrolledTo > 500, "the list is scrolled down");

  // Click a row in the middle of what is showing.
  const rowId = await page.ui(() => {
    const view = document.getElementById("results").getBoundingClientRect();
    const middle = view.top + view.height * 0.6;
    return Array.from(document.querySelectorAll(".result-row")).find((row) => row.getBoundingClientRect().top > middle).dataset.rowId;
  });
  await page.click(`[data-row-id="${rowId}"]`);
  await page.waitFor((id) => document.querySelector(`[data-row-id="${id}"]`).classList.contains("selected"), { args: [rowId] });
  assert.equal(await resultsScrollTop(page), scrolledTo, "clicking a row does not scroll the list");
  assert.equal(await focusedControl(page), rowId, "the clicked row keeps focus");

  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));
  assert.equal(await resultsScrollTop(page), scrolledTo, "Mark done does not scroll the list");
  assert.equal(await focusedControl(page), "rail-toggle-done", "Mark done keeps focus");

  await page.click(".variant-table-row:not(.selected)");
  assert.equal(await resultsScrollTop(page), scrolledTo, "choosing a replacement does not scroll the list");
  assert.equal(await page.ui(() => document.activeElement.classList.contains("variant-table-row") && document.activeElement.classList.contains("selected")), true, "the chosen replacement keeps focus");

  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  assert.equal(await resultsScrollTop(page), scrolledTo, "arming does not scroll the list");
  assert.equal(await focusedControl(page), "repair", "the swap button keeps focus, so Enter can confirm");

  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));
  assert.equal(await resultsScrollTop(page), scrolledTo, "Cancel does not scroll the list");
  assert.equal(await focusedControl(page), "repair", "focus falls back to the swap button when Cancel goes away");
});

// #32
e2e("Next opens the collapsed group it lands in and scrolls the new active row into view", async () => {
  const page = await openPanel("large");
  await scan(page);
  assert.deepEqual(await rowNames(page), ["Badge"], "the Table cell subgroup starts collapsed");

  await page.click("#rail-next");
  await waitForActive(page, "Cell 1");
  assert.equal(await activeRowInView(page), true, "Cell 1's subgroup opened and its row is in view");

  for (let press = 0; press < 20; press += 1) {
    await page.click("#rail-next");
  }
  await waitForActive(page, "Cell 21");
  assert.equal(await activeRowInView(page), true, "the list followed the active row down");
  assert.equal(await focusedControl(page), "rail-next", "Next keeps focus, so it can be pressed again");
});

// #32
e2e("a rescan opens and scrolls to the occurrence the user was on", async () => {
  const page = await openPanel("large");
  await scan(page);
  await toggleSubgroup(page, "Column");
  await clickRow(page, "Cell 30");

  await rescan(page);
  assert.equal(await activeRailName(page), "Cell 30");
  assert.equal(await activeRowInView(page), true);
});

// #32
e2e("the raw orphan name stays open, and the details pane keeps its scroll, across redraws", async () => {
  const page = await openPanel("basic");
  await scan(page);
  // A short panel makes the details pane scroll.
  await page.host(() => window.figma.ui.resize(1040, 420));
  await page.click(".raw-orphan summary");
  await page.waitFor(() => document.querySelector(".raw-orphan").open);
  await page.ui(() => {
    document.querySelector(".details-body").scrollTop = 40;
  });
  const detailsScroll = await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop));
  assert.ok(detailsScroll > 0, "the details pane is scrolled");

  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));
  assert.equal(await page.ui(() => document.querySelector(".raw-orphan").open), true, "the disclosure is still open");
  assert.equal(await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop)), detailsScroll, "the details pane did not scroll");

  // A different occurrence shows different details, from the top.
  await page.click("#rail-next");
  await waitForActive(page, "Loose badge");
  assert.equal(await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop)), 0);
});

// #32
e2e("a group that holds the active row can be collapsed and stays collapsed", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal(await activeRailName(page), "Badge");

  await page.click('[data-group-name="Badge"]');
  await page.waitFor(() => document.querySelector('[data-group-name="Badge"]').getAttribute("aria-expanded") === "false");
  assert.deepEqual(await rowNames(page), ["CTA", "Cell 1", "Cell 2", "Cell 3"]);

  // Another redraw does not force it open again.
  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));
  assert.deepEqual(await rowNames(page), ["CTA", "Cell 1", "Cell 2", "Cell 3"]);

  await page.click("#show-diagnostics");
  await page.waitFor(() => Boolean(document.getElementById("hide-diagnostics")));
  assert.equal(await focusedControl(page), "hide-diagnostics", "focus follows Show to Hide");
});

// #49
e2e("an instance placed directly on a page shows the page name once", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Loose badge");

  assert.equal(await page.text(".result-row.selected .row-meta"), "WIP");
  assert.equal(await page.text(".active-rail-summary"), "Missing variant · Badge / WIP");
  // An instance inside a frame still shows the frame.
  await clickRow(page, "Badge");
  assert.equal(await page.text(".result-row.selected .row-meta"), "WIP · Card");
});

// #49
e2e("subgroup headers word their progress like group headers", async () => {
  const page = await openPanel("large");
  await scan(page);

  assert.equal(await page.text(".subgroup-header .progress"), "0/45 done");
  assert.equal(await page.text('[data-group-name="Table cell"] .progress'), "0/45 done");
});

// #49
e2e("Still detected goes away when the occurrence is marked not done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.click("#rail-toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".result-row.done")));
  await rescan(page);
  assert.equal(await page.text(".result-row .badge.warning"), "Still detected");

  await page.click("#rail-toggle-done");
  await page.waitFor(() => !document.querySelector(".result-row.done"));
  assert.equal(await page.ui(() => document.querySelectorAll(".result-row .badge.warning").length), 0);
});

// #49
e2e("the match score leaves out deleted values that no current property can match", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");

  // CTA's deleted variant was "Ghost/Large", and the set now has one property.
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".missing-variant-row")).map((row) => `${row.children[0].textContent.trim()}=${row.children[1].textContent.trim()}`)),
    ["Style=Ghost", "Deleted variant=Large"]
  );
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".variant-table-row .variant-score")).map((score) => score.textContent.replace("★", "").trim())),
    ["0/1", "0/1"]
  );
});

// Some occurrences have no suggested replacement, because nothing in their
// set matches the deleted variant. Then nothing is chosen and the swap button
// waits. Tests that only need a swap to happen choose the first replacement.
async function chooseReplacementIfNone(page) {
  const chosen = await page.ui(() => Boolean(document.querySelector(".variant-table-row.selected")));
  if (!chosen) {
    await page.click(".variant-table-row");
    await page.waitFor(() => Boolean(document.querySelector(".variant-table-row.selected")), { label: "a replacement to be chosen" });
  }
}

// Arms and applies the swap for the active occurrence, and waits for the answer.
async function swapActive(page) {
  await chooseReplacementIfNone(page);
  const before = await page.host(() => window.figma.__harness.posted("repair-result").length);
  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")), { label: "the swap to be armed" });
  // Applying is a separate decision: the panel ignores a press that comes
  // straight after arming.
  await sleep(ARM_SETTLE_MS);
  await page.click("#repair");
  await page.waitFor((count) => window.figma.__harness.posted("repair-result").length > count, { inHost: true, args: [before], label: "the swap answer" });
}

// #27
e2e("each swap is committed to undo history as its own step", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await swapActive(page);
  await swapActive(page);

  const steps = await page.host(() => window.figma.__harness.log.filter((entry) => entry.type === "swap" || entry.type === "commit-undo").map((entry) => entry.type));
  assert.deepEqual(steps, ["swap", "commit-undo", "swap", "commit-undo"]);
});

// Found testing in a real file: 51 text cells whose set now holds only
// "File type icon" variants. The panel starred and preselected one of those.
e2e("when no variant matches the deleted one, nothing is suggested or preselected", async () => {
  const page = await openPanel("basic");
  await scan(page);
  // CTA's deleted variant was Style=Ghost; the set has only Primary and Secondary.
  await clickRow(page, "CTA");

  assert.equal(await page.ui(() => document.querySelectorAll(".variant-table-row .star").length), 0, "no variant is starred");
  assert.equal(await page.ui(() => document.querySelectorAll(".variant-table-row.selected").length), 0, "no variant is preselected");
  assert.equal(await page.ui(() => document.getElementById("repair").disabled), true, "Confirm swap waits for a choice");
  assert.equal(
    await page.text(".no-match-note"),
    "No variant in this set matches the deleted one, so none is suggested. Choose one only if it is a true replacement."
  );
  await screenshot(page, "no-matching-variant");

  // Choosing one by hand still works.
  await page.click(".variant-table-row");
  await page.waitFor(() => !document.getElementById("repair").disabled, { label: "Confirm swap to be enabled" });

  // An occurrence with a partial match is still starred and preselected.
  await clickRow(page, "Badge");
  assert.equal(await page.ui(() => document.querySelectorAll(".variant-table-row.selected .star").length), 1);
  assert.equal(await page.ui(() => Boolean(document.querySelector(".no-match-note"))), false);
});

// #34
e2e("the undo guidance stays on the status line after the plugin moves to the next occurrence", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  const goTosBefore = await page.host(() => window.figma.__harness.posted("go-to-result").length);
  await swapActive(page);

  // The swap moves on to the next occurrence by itself, which runs Go to.
  await waitForActive(page, "Cell 1");
  await page.waitFor((count) => window.figma.__harness.posted("go-to-result").length > count, { inHost: true, args: [goTosBefore], label: "the plugin's own Go to" });
  await waitForGoTo(page, "Cell 1");
  await sleep(50);
  assert.equal(await statusText(page), "Applied. Use Cmd+Z to undo.");
  await screenshot(page, "undo-guidance-after-swap");

  // A Go to the user asks for goes back to the count.
  await page.click("#rail-go-to");
  await page.waitFor(() => document.getElementById("status").textContent !== "Applied. Use Cmd+Z to undo.");
  assert.equal(await statusText(page), "5 missing variants");
});

// Presses Next and waits for the background check of the occurrence just left.
async function nextAndWaitForCheck(page) {
  const before = await page.host(() => window.figma.__harness.posted("check-result").length);
  await page.click("#rail-next");
  await page.waitFor((count) => window.figma.__harness.posted("check-result").length > count, { inHost: true, args: [before], label: "the background check answer" });
  await sleep(50);
}

function isRowDone(page, name) {
  return page.ui((title) => {
    const row = Array.from(document.querySelectorAll(".result-row")).find((candidate) => candidate.querySelector(".row-title").textContent.trim() === title);
    return row.classList.contains("done");
  }, name);
}

// Repairs an instance on the canvas, as a designer would by hand.
function fixByHand(page, layerName, setName) {
  return page.host((layer, set) => {
    const harness = window.figma.__harness;
    harness.layer(layer).__setMain(harness.componentSet(set).children[0]);
  }, layerName, setName);
}

// #35
e2e("leaving an occurrence that was fixed by hand marks it done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await fixByHand(page, "CTA", "CTA");

  await nextAndWaitForCheck(page);
  assert.equal(await isRowDone(page, "CTA"), true);
});

// #35
e2e("an occurrence whose component set is gone is not marked done by the background check", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  // Renaming the set leaves the instance broken, but no longer a missing
  // variant of any set the plugin can find.
  await page.host(() => {
    window.figma.__harness.componentSet("CTA").name = "Call to action";
  });

  await nextAndWaitForCheck(page);
  assert.equal(await isRowDone(page, "CTA"), false, "still broken, so not done");
  assert.equal(await statusText(page), "CTA is still broken, but no longer reads as a missing variant. Rescan to see what changed.");
});

// #35
e2e("the background check does not overrule Mark not done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await fixByHand(page, "CTA", "CTA");
  // The user marks it done, then decides it is not.
  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));
  await page.click("#rail-toggle-done");
  await page.waitFor(() => !document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));

  await nextAndWaitForCheck(page);
  assert.equal(await isRowDone(page, "CTA"), false, "the user's Mark not done stands");
});

// #35
e2e("a background check that fails says so instead of staying silent", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  // Let the click's own Go to finish, so the failure lands on the check.
  await waitForGoTo(page, "CTA");
  await page.host(() => {
    window.figma.__harness.failLookupOf = "CTA";
  });

  await nextAndWaitForCheck(page);
  assert.equal(await isRowDone(page, "CTA"), false);
  assert.equal(await statusText(page), "Could not check CTA: Simulated lookup failure");
});

// #41
e2e("after a failed swap the button is still armed, and one press retries", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await page.host(() => {
    window.figma.__harness.failNextSwap = "Simulated swap failure";
  });
  await swapActive(page);
  await page.waitFor(() => document.getElementById("status").textContent.startsWith("Repair failed"));

  assert.equal(await statusText(page), "Repair failed: Simulated swap failure");
  assert.equal(await page.text("#repair"), "Apply swap to Style=Primary", "the label still says what one press will do");
  assert.equal(await activeRailName(page), "CTA", "the failed occurrence is still active");

  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the retry to swap" });
  assert.equal(await statusText(page), "Applied. Use Cmd+Z to undo.");
});

// Puts keyboard focus on a control, as tabbing to it would. The panel treats
// focus that arrived by keyboard differently from focus a click left behind,
// so a real Tab press comes first.
async function focusControl(page, selector) {
  await page.ui(() => {
    window.focus();
    return true;
  });
  await page.key("Tab");
  return page.ui((sel) => {
    document.querySelector(sel).focus();
    return document.activeElement === document.querySelector(sel);
  }, selector);
}

function announced(page) {
  return page.text("#announcer");
}

// #38
e2e("Space presses the focused button; with no control focused it marks the active occurrence done", async () => {
  const page = await openPanel("basic");
  await scan(page);

  assert.equal(await focusControl(page, "#topbar-collapse-all"), true);
  await page.key("Space");
  await page.waitFor(() => document.querySelectorAll(".result-row").length === 0, { label: "Collapse all to run" });
  assert.equal(await page.ui(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done")), false, "Space did not mark done");

  await focusControl(page, ".raw-orphan summary");
  await page.key("Space");
  await page.waitFor(() => document.querySelector(".raw-orphan").open, { label: "the disclosure to open" });

  await page.focusPanel();
  await page.key("Space");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"), { label: "Space to mark done" });
});

// #38
e2e("Space on a focused result row marks that row done, and Enter goes to it", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const ctaRow = await page.ui(() => Array.from(document.querySelectorAll(".result-row")).find((row) => row.textContent.includes("CTA")).dataset.rowId);

  await focusControl(page, `[data-row-id="${ctaRow}"]`);
  await page.key("Space");
  await page.waitFor((id) => document.querySelector(`[data-row-id="${id}"]`).classList.contains("done"), { args: [ctaRow] });
  assert.equal(await activeRailName(page), "Badge", "marking a row done does not move the active occurrence");

  await page.key("Enter");
  await waitForActive(page, "CTA");
});

// #38
e2e("N and P ignore Cmd, Ctrl, and Alt, so system shortcuts do not move the queue", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.focusPanel();

  await page.key("n", ["meta"]);
  await page.key("p", ["meta"]);
  await page.key("n", ["ctrl"]);
  await page.key("n", ["alt"]);
  await sleep(100);
  assert.equal(await activeRailName(page), "Badge");
  assert.equal(await page.host(() => window.figma.__harness.received("go-to-node").length), 0);

  await page.key("n");
  await waitForActive(page, "Loose badge");
});

// #38
e2e("the panel splitter and the resize grip move with the arrow keys", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const splitterValue = () => page.ui(() => Number(document.getElementById("panel-splitter").getAttribute("aria-valuenow")));

  assert.equal(await page.ui(() => document.getElementById("panel-splitter").getAttribute("role")), "separator");
  assert.equal(await splitterValue(), 42);
  await focusControl(page, "#panel-splitter");
  await page.key("ArrowLeft");
  assert.equal(await splitterValue(), 40);
  assert.equal(await page.ui(() => document.querySelector(".workspace").style.getPropertyValue("--results-width")), "40%");
  await page.key("ArrowRight");
  await page.key("ArrowRight");
  assert.equal(await splitterValue(), 44);

  const size = () => page.host(() => window.figma.__harness.uiSize);
  const before = await size();
  await focusControl(page, "#resize-grip");
  await page.key("ArrowRight");
  await page.key("ArrowDown");
  await page.waitFor((start) => window.figma.__harness.uiSize.height > start.height, { inHost: true, args: [before] });
  const after = await size();
  assert.ok(after.width > before.width && after.height > before.height, "the panel grew");
});

// #38
e2e("the replacement variants are a radio group that the arrow keys move through", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const radios = () => page.ui(() => Array.from(document.querySelectorAll('[role="radiogroup"] [role="radio"]')).map((radio) => ({
    checked: radio.getAttribute("aria-checked"),
    tabindex: radio.getAttribute("tabindex"),
    label: radio.getAttribute("aria-label"),
    focused: radio === document.activeElement
  })));

  const initial = await radios();
  assert.equal(initial.length, 3);
  assert.deepEqual(initial.map((radio) => radio.checked), ["false", "true", "false"], "the suggested variant is checked");
  assert.deepEqual(initial.map((radio) => radio.tabindex), ["-1", "0", "-1"], "Tab stops on the checked one only");
  assert.equal(initial[1].label, "Size md, Type Pill. 1 of 2 properties match. Suggested.");

  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await focusControl(page, '[role="radio"][aria-checked="true"]');
  await page.key("ArrowDown");
  const moved = await radios();
  assert.deepEqual(moved.map((radio) => radio.checked), ["false", "false", "true"]);
  assert.deepEqual(moved.map((radio) => radio.focused), [false, false, true], "focus moves with the selection");
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false, "choosing another variant disarms the swap");

  await page.key("ArrowDown");
  assert.deepEqual((await radios()).map((radio) => radio.checked), ["true", "false", "false"], "the arrows wrap around");
  await page.key("ArrowUp");
  assert.deepEqual((await radios()).map((radio) => radio.checked), ["false", "false", "true"]);
});

// #38
e2e("scan progress and queue changes are announced to screen readers", async () => {
  const page = await openPanel("basic");
  await startHeldScan(page, 2);
  assert.equal(await announced(page), "Scanning.");
  assert.equal(await page.ui(() => document.querySelector(".loading-screen").hasAttribute("aria-busy")), false, "no live region is left busy");
  assert.equal(await page.ui(() => document.querySelector(".loading-screen").hasAttribute("aria-live")), false, "progress text is not read out on every update");
  assert.equal(await page.ui(() => document.getElementById("status").hasAttribute("aria-live")), false, "nor is the status line, which repeats it");

  await releaseScan(page);
  await waitForWorkspace(page);
  assert.equal(await announced(page), "Scan complete. 6 missing variants.");

  await page.click("#rail-next");
  await waitForActive(page, "Loose badge");
  assert.equal(await announced(page), "Loose badge, 2 of 6.");

  await page.click("#rail-toggle-done");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));
  assert.equal(await announced(page), "Loose badge marked done.");
});

function chosenVariantLabel(page) {
  return page.ui(() => {
    const checked = document.querySelector('[role="radio"][aria-checked="true"]');
    return checked ? checked.getAttribute("title") : null;
  });
}

// #44
e2e("Go to and re-clicking the active row keep the chosen replacement and the armed swap", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal(await chosenVariantLabel(page), "Size=md, Type=Pill", "the suggestion is chosen to begin with");

  await page.click('[role="radio"][title="Size=sm, Type=Badge"]');
  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));

  await page.click("#rail-go-to");
  await waitForGoTo(page, "Badge");
  assert.equal(await chosenVariantLabel(page), "Size=sm, Type=Badge", "Go to keeps the choice");
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "and the swap stays armed");

  await page.click(".result-row.selected");
  await sleep(50);
  assert.equal(await chosenVariantLabel(page), "Size=sm, Type=Badge", "re-clicking the active row keeps the choice");
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))));

  // A different occurrence starts from its own suggestion, not armed.
  await clickRow(page, "Loose badge");
  assert.equal(await chosenVariantLabel(page), "Size=md, Type=Pill");
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false);
});

function panelSize(page) {
  return page.host(() => window.figma.__harness.uiSize);
}

async function resizeWithKeys(page, keys) {
  await focusControl(page, "#resize-grip");
  for (const key of keys) {
    await page.key(key);
  }
  await sleep(50);
  return panelSize(page);
}

// #46
e2e("until the user resizes the panel, the plugin sizes it for each screen", async () => {
  const page = await openPanel("basic");
  assert.deepEqual(await panelSize(page), { width: 560, height: 440 });

  await chooseScope(page, "whole-file");
  await page.waitFor(() => window.figma.__harness.uiSize.height === 760, { inHost: true });
  assert.deepEqual(await panelSize(page), { width: 560, height: 760 }, "room for the page list");

  await chooseScope(page, "current-page");
  await page.waitFor(() => window.figma.__harness.uiSize.height === 440, { inHost: true });

  await scan(page);
  assert.deepEqual(await panelSize(page), { width: 1040, height: 760 }, "the workspace opens at its default size");
});

// #46
e2e("Rescan keeps a panel size the user chose", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const chosen = await resizeWithKeys(page, ["ArrowRight", "ArrowRight", "ArrowDown"]);
  assert.deepEqual(chosen, { width: 1088, height: 784 });

  await rescan(page);
  assert.deepEqual(await panelSize(page), chosen);
});

// #46
e2e("scope changes and Start scan keep a panel size the user chose on scan options", async () => {
  const page = await openPanel("basic");
  const chosen = await resizeWithKeys(page, ["ArrowRight", "ArrowDown", "ArrowDown"]);
  assert.deepEqual(chosen, { width: 584, height: 488 });

  await chooseScope(page, "whole-file");
  await sleep(50);
  assert.deepEqual(await panelSize(page), chosen, "choosing Whole file does not resize it");

  await chooseScope(page, "current-page");
  await scan(page);
  assert.deepEqual(await panelSize(page), chosen, "starting a scan does not resize it");
});

function selectionCard(page) {
  return page.ui(() => {
    const card = document.querySelector('[data-scope="selection"]');
    return {
      disabled: card.disabled,
      text: card.querySelector(".muted").textContent.trim(),
      chosen: card.classList.contains("selected")
    };
  });
}

function selectOnCanvas(page, names) {
  return page.host((layerNames) => {
    const harness = window.figma.__harness;
    window.figma.currentPage.selection = layerNames.map((name) => harness.layer(name));
  }, names);
}

// #43
e2e("the Selection card follows the canvas selection while scan options is open", async () => {
  const page = await openPanel("basic");
  assert.deepEqual(await selectionCard(page), { disabled: true, text: "0 selected", chosen: false });

  await selectOnCanvas(page, ["Card", "Table"]);
  await page.waitFor(() => !document.querySelector('[data-scope="selection"]').disabled, { label: "the Selection card to be enabled" });
  assert.deepEqual(await selectionCard(page), { disabled: false, text: "2 selected", chosen: false }, "enabled, but the user's scope choice is left alone");

  await chooseScope(page, "selection");
  await selectOnCanvas(page, ["Card"]);
  await page.waitFor(() => document.getElementById("launch-summary").textContent === "1 selected node");
  await page.click("#start-scan");
  await waitForWorkspace(page);
  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);
});

// #43
e2e("clearing the canvas selection while Selection is chosen falls back to Current page", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  assert.deepEqual(await selectionCard(page), { disabled: false, text: "1 selected", chosen: true });

  await selectOnCanvas(page, []);
  await page.waitFor(() => document.querySelector('[data-scope="selection"]').disabled, { label: "the Selection card to be disabled" });
  assert.deepEqual(await selectionCard(page), { disabled: true, text: "0 selected", chosen: false });
  assert.ok(await page.ui(() => document.querySelector('[data-scope="current-page"]').classList.contains("selected")));
  assert.equal(await page.text("#launch-summary"), "Ready to scan the current page");
});

// From review: Rescan repeats the page that was scanned, as it repeats a
// selection.
e2e("Rescan after a Current page scan repeats that page, not the page switched to", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal((await rowNames(page)).length, 6);

  // The user moves to another page on the canvas.
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
  });
  await rescan(page);
  assert.deepEqual(await rowNames(page), ["Badge", "Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"]);
});

// #25 with #43
e2e("Rescan still repeats a Selection scan after the canvas selection is cleared", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  await scan(page);
  await selectOnCanvas(page, []);
  await sleep(50);

  await rescan(page);
  assert.deepEqual(await rowNames(page), ["Badge", "CTA"], "the scan's scope did not change under the results");

  // Back on scan options there is nothing selected, so Selection is off.
  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  assert.deepEqual(await selectionCard(page), { disabled: true, text: "0 selected", chosen: false });
  assert.equal(await page.ui(() => document.getElementById("start-scan").disabled), false, "Current page can be scanned");
});

// From review: once the swap is applied, failing to re-check it is not a
// failed swap.
e2e("a swap that is applied but cannot be re-checked is not reported as failed", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await chooseReplacementIfNone(page);
  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")), { label: "the swap to be armed" });
  await sleep(ARM_SETTLE_MS);
  // The swap goes through, but reading the file again afterwards fails.
  await page.host(() => {
    window.figma.__harness.failNextFind = "Simulated Figma failure";
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(50);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 1, "the swap was applied");
  assert.equal(await statusText(page), "Swap applied, but it could not be re-checked. Rescan to confirm.");
  assert.equal(await page.text("#repair"), "Confirm swap", "the swap is not left armed for a retry");
  assert.equal(await activeRailName(page), "CTA", "the occurrence stays listed for the user to judge");
});

// #38, from review: the status line is not a live region, so what it says has
// to reach screen readers through the announcer.
e2e("status messages that matter are spoken through the announcer, once", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal(await page.ui(() => document.querySelectorAll("[aria-live]").length), 1, "one live region: the announcer");
  assert.equal(await announced(page), "Scan complete. 6 missing variants.");

  await clickRow(page, "CTA");
  await page.host(() => {
    window.figma.__harness.failNextSwap = "Simulated swap failure";
  });
  await swapActive(page);
  await page.waitFor(() => document.getElementById("status").textContent.startsWith("Repair failed"));
  assert.equal(await announced(page), "Repair failed: Simulated swap failure");

  await sleep(ARM_SETTLE_MS);
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the retry to swap" });
  await page.waitFor(() => document.getElementById("status").textContent === "Applied. Use Cmd+Z to undo.");
  assert.equal(await announced(page), "Applied. Use Cmd+Z to undo.");
});

// Found in review, and the same on main. "Apply swap to ..." is drawn where
// the left part of "Confirm swap" was, so the second click of a double-click
// lands on it.
e2e("a double-click on Confirm swap arms it and does not apply the swap", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.ui(() => {
    window.clicksOnSwapButton = [];
    document.addEventListener("click", (event) => {
      if (event.target.closest("#repair")) {
        window.clicksOnSwapButton.push(event.detail);
      }
    }, true);
    return true;
  });

  await page.doubleClick("#repair", { fromLeft: 40 });
  await sleep(150);
  assert.deepEqual(await page.ui(() => window.clicksOnSwapButton), [1, 2], "both clicks of the gesture reached the swap button");
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "a double-click is one gesture, not a confirmation");
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "the swap is armed");

  // A separate click, a moment later, applies it.
  await sleep(ARM_SETTLE_MS);
  await page.click("#repair", { fromLeft: 40 });
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the separate click to swap" });
});

e2e("a second press straight after arming is ignored, by mouse or keyboard", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const swaps = () => page.host(() => window.figma.__harness.swaps().length);

  // Two single clicks faster than anyone could read the armed button.
  await page.click("#repair", { fromLeft: 40 });
  await page.click("#repair", { fromLeft: 40 });
  await sleep(150);
  assert.equal(await swaps(), 0);
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "still armed");

  // The same with two quick Enter presses.
  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));
  await page.ui(() => {
    window.focus();
    document.getElementById("repair").focus();
    return true;
  });
  await page.key("Enter");
  await page.key("Enter");
  await sleep(150);
  assert.equal(await swaps(), 0);
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "armed by the first press");

  await sleep(ARM_SETTLE_MS);
  await page.key("Enter");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "a later press to swap" });
});

// Found in review of #32: focus now survives a redraw, so key repeat reaches
// the rebuilt button.
e2e("holding Enter on Confirm swap arms it and does nothing more", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.ui(() => {
    window.focus();
    document.getElementById("repair").focus();
  });

  await page.holdKey("Enter", 25);
  await sleep(150);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "a held key never applies a swap");
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "the first press armed the swap");
  assert.equal(await activeRailName(page), "Badge");

  // A second, separate press applies it: two presses, as with two clicks.
  await page.key("Enter");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the second press to swap" });
});

// Waits until every Go to the panel has asked for has been answered.
function waitForGoToIdle(page) {
  return page.waitFor(() => {
    const harness = window.figma.__harness;
    return harness.received("go-to-node").length === harness.posted("go-to-result").length;
  }, { inHost: true, label: "pending Go to answers" });
}

// Found in review: a swap's answer must not move a user who has moved on.
e2e("a swap answer that arrives after the user moved on leaves them where they are", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal(await activeRailName(page), "Badge");
  await waitForGoToIdle(page);
  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  // The main thread is slow to reach Badge, so the swap and its answer come late.
  await page.host(() => window.figma.__harness.holdLookupsOf("Badge"));
  await sleep(ARM_SETTLE_MS);
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.received("repair-occurrence").length === 1, { inHost: true });

  await clickRow(page, "Cell 2");
  await waitForGoTo(page, "Cell 2");
  await page.click(".variant-table-row:not(.selected)");
  const chosen = await page.ui(() => document.querySelector(".variant-table-row.selected").dataset.variantId);

  await page.host(() => window.figma.__harness.releaseLookups());
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(100);

  assert.equal(await activeRailName(page), "Cell 2", "the user's occurrence is still active");
  assert.equal(await page.ui(() => document.querySelector(".variant-table-row.selected").dataset.variantId), chosen, "and so is their replacement choice");
  assert.deepEqual(await page.host(() => window.figma.__harness.selectionNames()), ["Cell 2"], "the canvas did not move");
  assert.deepEqual(await rowNames(page), ["Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"], "the repaired occurrence left the list");
});

// Found in review: the check's message must outlive a Go to already under way.
e2e("a Go to that answers late does not overwrite the background check's message", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await waitForGoTo(page, "CTA");
  await page.host(() => {
    const harness = window.figma.__harness;
    harness.componentSet("CTA").name = "Call to action";
    harness.holdPageSwitches();
  });

  // Next sends a Go to (held) and the check, which answers first.
  await page.click("#rail-next");
  await page.waitFor(() => window.figma.__harness.posted("check-result").length === 1, { inHost: true });
  const message = "CTA is still broken, but no longer reads as a missing variant. Rescan to see what changed.";
  await page.waitFor((text) => document.getElementById("status").textContent === text, { args: [message] });

  const goTosBefore = await page.host(() => window.figma.__harness.posted("go-to-result").length);
  await page.host(() => window.figma.__harness.releasePageSwitches());
  await page.waitFor((count) => window.figma.__harness.posted("go-to-result").length > count, { inHost: true, args: [goTosBefore] });
  await sleep(50);
  assert.equal(await statusText(page), message);

  // The next Go to the user asks for shows the count again.
  await page.click("#rail-go-to");
  await page.waitFor((text) => document.getElementById("status").textContent !== text, { args: [message] });
  assert.equal(await statusText(page), "6 missing variants");
});

// Found in review of #32 with #38: a click leaves focus on the button it
// pressed, and that focus now survives redraws.
e2e("after a mouse click, Space still marks the active occurrence done instead of pressing the button again", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const isActiveDone = () => page.ui(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));

  // Click "Confirm swap" to arm it, then press Space meaning "mark done".
  await page.click("#repair");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await page.key("Space");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"), { label: "Space to mark Badge done" });
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "Space did not apply the armed swap");
  await page.key("Space");
  await page.waitFor(() => !document.querySelector(".active-rail-eyebrow").textContent.includes("Done"));

  // Click a row, move on with N, then Space: the active occurrence is marked,
  // not the row that was clicked.
  await clickRow(page, "Loose badge");
  await page.key("n");
  await waitForActive(page, "CTA");
  await page.key("Space");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"), { label: "Space to mark CTA done" });
  assert.equal(await isRowDone(page, "CTA"), true);
  assert.equal(await isRowDone(page, "Loose badge"), false);

  // Click "Next", then Space: marks done and stays put.
  await page.click("#rail-next");
  await waitForActive(page, "Cell 1");
  await page.key("Space");
  await page.waitFor(() => document.querySelector(".active-rail-eyebrow").textContent.includes("Done"), { label: "Space to mark Cell 1 done" });
  assert.equal(await activeRailName(page), "Cell 1", "Space did not press Next again");
  assert.equal(await isActiveDone(), true);
});

// Found in review: #25 by another route. Leaving a Selection rescan through
// Cancel or a failure must put the selection back too.
e2e("canceling a Selection rescan before it finds anything puts the original selection back", async () => {
  // "Contact form" is healthy, so a rescan held on it has found nothing yet.
  const page = await openPanel("basic", { select: ["Contact form", "Card"] });
  await scan(page);
  await clickRow(page, "CTA");
  await waitForGoTo(page, "CTA");

  await page.host(() => window.figma.__harness.holdInspectionsAfter(0));
  await page.click("#rescan");
  await page.waitFor(() => {
    const copy = document.querySelector(".loading-copy");
    return Boolean(copy) && /candidates? checked/.test(copy.textContent);
  }, { label: "the rescan to start" });
  await page.click("#cancel");
  await releaseScan(page);
  await page.waitFor(() => Boolean(document.querySelector(".launch-notice")), { label: "scan options after the cancel" });

  await page.waitFor(() => window.figma.__harness.selectionNames().join() === "Contact form,Card", { inHost: true, label: "the original selection to return" });
  await page.waitFor(() => document.querySelector('[data-scope="selection"] .muted').textContent.trim() === "2 selected");
  assert.deepEqual(await selectionCard(page), { disabled: false, text: "2 selected", chosen: true });
});

e2e("a Selection rescan that fails with nothing selected falls back to Current page on scan options", async () => {
  const page = await openPanel("basic", { select: ["Card"] });
  await scan(page);
  await selectOnCanvas(page, []);
  await sleep(50);
  await page.host(() => {
    window.figma.__harness.failNextFind = "Simulated Figma failure";
  });
  await page.click("#rescan");
  await page.waitFor(() => Boolean(document.querySelector(".launch-notice")), { label: "scan options after the failure" });

  assert.equal(await page.text(".launch-notice"), "Scan failed: Simulated Figma failure");
  assert.deepEqual(await selectionCard(page), { disabled: true, text: "0 selected", chosen: false });
  assert.equal(await page.ui(() => document.getElementById("start-scan").disabled), false, "Current page can be scanned");
});
