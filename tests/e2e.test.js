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
  const asked = await page.host(() => window.figma.__harness.received("check-occurrences").length);
  await page.click(`[data-row-id="${id}"]`);
  await waitForActive(page, name);
  // Going to a row re-checks it. Wait for that answer, so whatever the test
  // changes next is not racing it.
  await page.waitFor((count) => {
    const harness = window.figma.__harness;
    return harness.received("check-occurrences").length > count && harness.checksPending() === 0;
  }, { inHost: true, args: [asked], label: `the re-check of "${name}"` });
}

// The details header names the active occurrence.
function waitForActive(page, name) {
  return page.waitFor((title) => {
    const heading = document.querySelector(".details-title");
    return Boolean(heading) && heading.textContent.trim() === title;
  }, { args: [name], label: `"${name}" to become active` });
}

function rowNames(page) {
  return page.ui(() => Array.from(document.querySelectorAll(".result-row .row-title")).map((row) => row.textContent.trim()));
}

function activeName(page) {
  return page.text(".details-title");
}

// The top bar's label: how many missing variants are left.
function statusText(page) {
  return page.text("#status");
}

// The message about the last swap, check, or Go to, in the details footer.
// Empty when there is none.
function noticeText(page) {
  return page.ui(() => {
    const notice = document.getElementById("notice");
    return notice ? notice.textContent.trim() : "";
  });
}

// The missing variant's row of the comparison, as [property, value] pairs.
function missingVariantValues(page) {
  return page.ui(() => Array.from(document.querySelectorAll(".reference-row [data-property]")).map((cell) => [cell.dataset.property, cell.querySelector(".cell-value").textContent.trim()]));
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
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));

  // From the last row, Next wraps past the done Badge to Loose badge.
  await clickRow(page, "Cell 3");
  await page.click("#nav-next");
  await waitForActive(page, "Loose badge");

  await page.click("#nav-previous");
  await waitForActive(page, "Cell 3");
});

e2e("an occurrence marked done stays done after a rescan and is flagged still detected", async () => {
  const page = await openPanel("basic");
  await scan(page);

  await page.click("#toggle-done");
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
  assert.deepEqual(await missingVariantValues(page), [["Type", "Icon"], ["Size", "XL"]]);
});

// #31
e2e("a missing variant of a component set named with a slash is found under that set", async () => {
  const page = await openPanel("slash");
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Save"]);
  assert.equal(await page.text(".group-header span:nth-child(2)"), "Buttons/Button");
  // The deleted variant's values line up with the set's own properties.
  assert.deepEqual(await missingVariantValues(page), [["Kind", "Secondary"], ["Size", "Large"]]);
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
  await page.click("#nav-next");
  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  await releaseScan(page);
  await waitForChecks(page);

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
  assert.equal(await page.text("#launch-summary"), "Ready to scan 3 pages");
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
  assert.equal(await page.text("#launch-summary"), "Ready to scan 2 pages");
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

  // Draw that first loading screen again, as it is before the file's pages
  // arrive, and look at it directly: the button is there but not shown.
  const shownWhileLoadingFile = await page.ui(() => {
    const launch = state.launch;
    state.launch = null;
    render();
    const button = document.getElementById("cancel");
    const shown = Boolean(button) && button.offsetParent !== null;
    state.launch = launch;
    render();
    return shown;
  });
  assert.equal(shownWhileLoadingFile, false);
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
  await page.click("#nav-next");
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
  assert.equal(await activeName(page), "Badge");
  assert.ok(await page.ui(() => document.querySelector(".result-row").classList.contains("selected")), "the top row is the selected one");
});

// #36
e2e("a rescan keeps the occurrence the user was on", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");

  await rescan(page);
  assert.equal(await activeName(page), "CTA");
});

// #36
e2e("a new scan starts on the first occurrence that is not marked done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Badge");
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));

  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "scan options" });
  await page.click("#start-scan");
  await waitForWorkspace(page);

  assert.equal(await activeName(page), "Loose badge");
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

// True when the active row is drawn and fully in view in the list.
function activeRowInView(page) {
  return page.ui(() => {
    const results = document.getElementById("results");
    const row = results.querySelector(".result-row.selected");
    if (!row) {
      return false;
    }
    const view = results.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    return rect.top >= view.top - 1 && rect.bottom <= view.bottom + 1;
  });
}

// Opens the large list and scrolls it partway down.
async function openScrolledList(page) {
  await scan(page);
  await toggleSubgroup(page, "Column");
  await page.ui(() => {
    document.getElementById("results").scrollTop = 300;
  });
  return resultsScrollTop(page);
}

// #32
e2e("clicking a row, marking done, choosing a replacement, and arming keep the list's scroll position and keyboard focus", async () => {
  const page = await openPanel("large");
  const scrolledTo = await openScrolledList(page);
  assert.ok(scrolledTo > 200, "the list is scrolled down");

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

  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  assert.equal(await resultsScrollTop(page), scrolledTo, "Mark done does not scroll the list");
  assert.equal(await focusedControl(page), "toggle-done", "Mark done keeps focus");

  await page.click(".variant-table-row:not(.selected)");
  assert.equal(await resultsScrollTop(page), scrolledTo, "choosing a replacement does not scroll the list");
  assert.equal(await page.ui(() => document.activeElement.classList.contains("variant-table-row") && document.activeElement.classList.contains("selected")), true, "the chosen replacement keeps focus");

  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  assert.equal(await resultsScrollTop(page), scrolledTo, "arming bulk swap does not scroll the list");
  assert.equal(await focusedControl(page), "repair-bulk", "the bulk swap button keeps focus, so Enter can confirm");

  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));
  assert.equal(await resultsScrollTop(page), scrolledTo, "Cancel does not scroll the list");
  assert.equal(await focusedControl(page), "repair-bulk", "focus falls back to the bulk swap button when Cancel goes away");
});

// #32
e2e("Next opens the collapsed group it lands in and scrolls the new active row into view", async () => {
  const page = await openPanel("large");
  await scan(page);
  assert.deepEqual(await rowNames(page), ["Badge"], "the Table cell subgroup starts collapsed");

  await page.click("#nav-next");
  await waitForActive(page, "Cell 1");
  assert.equal(await activeRowInView(page), true, "Cell 1's subgroup opened and its row is in view");

  for (let press = 0; press < 20; press += 1) {
    await page.click("#nav-next");
  }
  await waitForActive(page, "Cell 21");
  assert.equal(await activeRowInView(page), true, "the list followed the active row down");
  assert.equal(await focusedControl(page), "nav-next", "Next keeps focus, so it can be pressed again");
});

// #32
e2e("a rescan opens and scrolls to the occurrence the user was on", async () => {
  const page = await openPanel("large");
  await scan(page);
  await toggleSubgroup(page, "Column");
  await clickRow(page, "Cell 30");

  await rescan(page);
  assert.equal(await activeName(page), "Cell 30");
  assert.equal(await activeRowInView(page), true);
});

// #32
e2e("the raw orphan name stays open, and the details pane keeps its scroll, across redraws", async () => {
  const page = await openPanel("basic");
  await scan(page);
  // A short panel makes the details pane scroll.
  await page.host(() => window.figma.ui.resize(880, 300));
  await page.click(".raw-orphan summary");
  await page.waitFor(() => document.querySelector(".raw-orphan").open);
  await page.ui(() => {
    document.querySelector(".details-body").scrollTop = 40;
  });
  const detailsScroll = await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop));
  assert.ok(detailsScroll > 0, "the details pane is scrolled");

  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  assert.equal(await page.ui(() => document.querySelector(".raw-orphan").open), true, "the disclosure is still open");
  assert.equal(await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop)), detailsScroll, "the details pane did not scroll");

  // A different occurrence shows different details, from the top.
  await page.click("#nav-next");
  await waitForActive(page, "Loose badge");
  assert.equal(await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop)), 0);
});

// #32
e2e("a group that holds the active row can be collapsed and stays collapsed", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal(await activeName(page), "Badge");

  await page.click('[data-group-name="Badge"]');
  await page.waitFor(() => document.querySelector('[data-group-name="Badge"]').getAttribute("aria-expanded") === "false");
  assert.deepEqual(await rowNames(page), ["CTA", "Cell 1", "Cell 2", "Cell 3"]);

  // Another redraw does not force it open again.
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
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
  // Renamed layers say which set they are an instance of, then where they are.
  assert.equal(await page.text(".details-path"), "Instance of Badge · WIP");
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
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".result-row.done")));
  await rescan(page);
  assert.equal(await page.text(".result-row .badge.warning"), "Still detected");

  await page.click("#toggle-done");
  await page.waitFor(() => !document.querySelector(".result-row.done"));
  assert.equal(await page.ui(() => document.querySelectorAll(".result-row .badge.warning").length), 0);
});

function missingVariantRows(page) {
  return page.ui(() => Array.from(document.querySelectorAll(".reference-row [data-property]")).map((cell) => [
    cell.dataset.property,
    cell.querySelector(".cell-value").textContent.trim(),
    cell.querySelector(".tag") ? cell.querySelector(".tag").textContent.trim() : "Available"
  ]));
}

function candidateSummaries(page) {
  return page.ui(() => Array.from(document.querySelectorAll(".variant-table-row")).map((row) => ({
    title: row.getAttribute("title"),
    suggested: Boolean(row.querySelector(".suggested-tag")),
    selected: row.classList.contains("selected")
  })));
}

// #49, #26
e2e("values that no current property has are shown unplaced and left out of the match score", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");

  // CTA's deleted variant was "Ghost/Large", and the set now has one property
  // with neither value: two values, one property, so nothing can be placed.
  assert.deepEqual(await missingVariantRows(page), [
    ["Deleted value", "Ghost", "Not in this set"],
    ["Deleted value", "Large", "Not in this set"]
  ]);
  // The score is spoken, not drawn: with both values unplaced nothing is matched.
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".variant-table-row")).map((row) => row.getAttribute("aria-label"))),
    ["Style Primary.", "Style Secondary."]
  );
});

// #26
e2e("a deleted variant's values are paired by value, and the closest variant is only a hint when some are gone", async () => {
  const page = await openPanel("reference");
  await scan(page);
  await clickRow(page, "Cell");

  // "Table cell/Text/md/Default": only "Default" still exists, under State.
  // Both unplaced values must keep their own Deleted value columns.
  assert.deepEqual(await missingVariantRows(page), [
    ["State", "Default", "Available"],
    ["Deleted value", "Text", "Not in this set"],
    ["Deleted value", "md", "Not in this set"]
  ]);
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".compare-head span")).map((span) => span.textContent.trim())),
    ["", "Type", "State", "Deleted value", "Deleted value", ""]
  );
  // The closest variant leads the table with a Suggested tag, without preselecting it.
  assert.deepEqual(await candidateSummaries(page), [
    { title: "Type=File type icon, State=Default", suggested: true, selected: false },
    { title: "Type=File type icon, State=Hover/selected", suggested: false, selected: false }
  ]);
  assert.equal(await page.ui(() => document.getElementById("repair").disabled), true, "Swap instance waits for a choice");
  assert.equal(await page.text(".suggestion-note"), '"Text" and "md" are no longer in this set. The suggested variant is the closest that is left.');
  await screenshot(page, "values-gone-suggested-without-preselect");

  await page.click(".variant-table-row .suggested-tag");
  await page.waitFor(() => !document.getElementById("repair").disabled, { label: "Swap instance to be enabled" });
});

// #26, found in review: matching by value alone moved "True" to Has icon and
// preselected the opposite variant at a full score.
e2e("a value deleted from its own property is shown as missing there, and nothing is preselected", async () => {
  const page = await openPanel("reference");
  await scan(page);
  await clickRow(page, "Switch");

  // "Toggle/False/True" is Has icon=False, Disabled=True. No Disabled=True
  // variant is left, though "True" still exists under Has icon.
  assert.deepEqual(await missingVariantRows(page), [
    ["Has icon", "False", "Available"],
    ["Disabled", "True", "Missing value"]
  ]);
  assert.deepEqual(await candidateSummaries(page), [
    { title: "Has icon=False, Disabled=False", suggested: true, selected: false },
    { title: "Has icon=True, Disabled=False", suggested: false, selected: false }
  ]);
  assert.equal(await page.ui(() => document.getElementById("repair").disabled), true, "Swap instance waits for a choice");
  assert.equal(await page.text(".suggestion-note"), "No current variant has Disabled=True. The suggested variant is the closest that is left.");
});

// #26
e2e("values paired against their position in the name are labelled a best guess and not preselected", async () => {
  const page = await openPanel("reference");
  await scan(page);
  await clickRow(page, "Tag");

  // "Chip/Outline/sm": Size has no "Outline" and Kind has no "sm", so each
  // value is paired with the other property.
  assert.deepEqual(await missingVariantRows(page), [
    ["Size", "sm", "Best guess"],
    ["Kind", "Outline", "Best guess"]
  ]);
  assert.deepEqual(await candidateSummaries(page), [
    { title: "Size=sm, Kind=Solid", suggested: true, selected: false },
    { title: "Size=md, Kind=Outline", suggested: false, selected: false },
    { title: "Size=md, Kind=Solid", suggested: false, selected: false }
  ]);
  assert.equal(await page.ui(() => document.getElementById("repair").disabled), true, "Swap instance waits for a choice");
  assert.equal(
    await page.text(".suggestion-note"),
    "Some values fit a different property than their position in the name suggests, so the pairing above is a best guess. The suggested variant is the closest that is left."
  );
});

// #26
e2e("position places values two properties share when the counts agree, and the suggestion is preselected", async () => {
  const page = await openPanel("reference");
  await scan(page);
  await clickRow(page, "Header");

  // "Table header cell/False/True": both properties have False and True.
  assert.deepEqual(await missingVariantRows(page), [
    ["Text", "False", "Available"],
    ["Checkbox", "True", "Available"]
  ]);
  assert.deepEqual(await candidateSummaries(page), [
    { title: "Text=False, Checkbox=False", suggested: true, selected: true },
    { title: "Text=True, Checkbox=True", suggested: false, selected: false },
    { title: "Text=True, Checkbox=False", suggested: false, selected: false }
  ]);
  assert.equal(await page.ui(() => Boolean(document.querySelector(".suggestion-note"))), false, "nothing to warn about");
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

// Applies the swap for the active occurrence in one click, and waits for the answer.
async function swapActive(page) {
  await chooseReplacementIfNone(page);
  const before = await page.host(() => window.figma.__harness.posted("repair-result").length);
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

  assert.equal(await page.ui(() => document.querySelectorAll(".variant-table-row .suggested-tag").length), 0, "no variant is marked as suggested");
  assert.equal(await page.ui(() => document.querySelectorAll(".variant-table-row.selected").length), 0, "no variant is preselected");
  assert.equal(await page.ui(() => document.getElementById("repair").disabled), true, "Swap instance waits for a choice");
  assert.equal(await page.text("#decision-summary"), "Choose a replacement");
  assert.equal(
    await page.text(".suggestion-note"),
    '"Ghost" and "Large" are no longer in this set. No variant is suggested. Choose one only if it is a true replacement.'
  );
  await screenshot(page, "no-matching-variant");

  // Choosing one by hand still works.
  await page.click(".variant-table-row");
  await page.waitFor(() => !document.getElementById("repair").disabled, { label: "Swap instance to be enabled" });
  assert.equal(await page.text("#decision-summary"), "Style=Primary", "the footer says what was chosen");

  // An occurrence with a partial match is still suggested and preselected.
  await clickRow(page, "Badge");
  assert.equal(await page.ui(() => document.querySelectorAll(".variant-table-row.selected .suggested-tag").length), 1);
  assert.equal(await page.ui(() => Boolean(document.querySelector(".suggestion-note"))), false);
});

// #34
e2e("the undo guidance stays in the footer after the plugin moves to the next occurrence", async () => {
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
  assert.equal(await noticeText(page), "Applied. Use Cmd+Z to undo.");
  assert.equal(await statusText(page), "1 of 6 missing variants repaired", "the top bar counts the repair");
  await screenshot(page, "undo-guidance-after-swap");

  // A Go to the user asks for clears it.
  await page.click("#go-to");
  await page.waitFor(() => !document.getElementById("notice"));
  assert.equal(await statusText(page), "1 of 6 missing variants repaired");
});

// Waits until every re-check the panel has asked for has been answered. Next
// re-checks the occurrence it leaves and the one it arrives at; going to a row
// re-checks that row.
async function waitForChecks(page) {
  await page.waitFor(() => {
    const harness = window.figma.__harness;
    return harness.received("check-occurrences").length > 0 && harness.checksPending() === 0;
  }, { inHost: true, label: "the re-checks to be answered" });
  await sleep(50);
}

// Presses Next and waits for the re-checks it sets off.
async function nextAndWaitForCheck(page) {
  const before = await page.host(() => window.figma.__harness.received("check-occurrences").length);
  await page.click("#nav-next");
  await page.waitFor((count) => window.figma.__harness.received("check-occurrences").length > count, { inHost: true, args: [before], label: "Next to ask for a re-check" });
  await waitForChecks(page);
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
  assert.equal(await noticeText(page), "CTA is still broken, but no longer reads as a missing variant. Rescan to see what changed.");
});

// #35
e2e("the background check does not overrule Mark not done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await fixByHand(page, "CTA", "CTA");
  // The user marks it done, then decides it is not.
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  await page.click("#toggle-done");
  await page.waitFor(() => !Boolean(document.querySelector(".details-header .done-tag")));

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
  assert.equal(await noticeText(page), "Could not check CTA: Simulated lookup failure");
});

// #41, #68
e2e("after a failed single swap the button stays ready, and one press retries", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await page.host(() => {
    window.figma.__harness.failNextSwap = "Simulated swap failure";
  });
  await swapActive(page);
  await page.waitFor(() => Boolean(document.getElementById("notice")) && document.getElementById("notice").textContent.trim().startsWith("Repair failed"));

  assert.equal(await noticeText(page), "Repair failed: Simulated swap failure");
  assert.equal(await page.text("#repair"), "Swap instance", "the label still says what one press will do");
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false, "single swap never enters an armed state");
  assert.equal(await activeName(page), "CTA", "the failed occurrence is still active");

  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the retry to swap" });
  await page.waitFor(() => Boolean(document.getElementById("notice")) && document.getElementById("notice").textContent.trim() === "Applied. Use Cmd+Z to undo.");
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

  assert.equal(await focusControl(page, "#collapse-all"), true);
  await page.key("Space");
  await page.waitFor(() => document.querySelectorAll(".result-row").length === 0, { label: "Collapse all to run" });
  assert.equal(await page.ui(() => Boolean(document.querySelector(".details-header .done-tag"))), false, "Space did not mark done");

  await focusControl(page, ".raw-orphan summary");
  await page.key("Space");
  await page.waitFor(() => document.querySelector(".raw-orphan").open, { label: "the disclosure to open" });

  await page.focusPanel();
  await page.key("Space");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")), { label: "Space to mark done" });
});

// #38
e2e("Space on a focused result row marks that row done, and Enter goes to it", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const ctaRow = await page.ui(() => Array.from(document.querySelectorAll(".result-row")).find((row) => row.textContent.includes("CTA")).dataset.rowId);

  await focusControl(page, `[data-row-id="${ctaRow}"]`);
  await page.key("Space");
  await page.waitFor((id) => document.querySelector(`[data-row-id="${id}"]`).classList.contains("done"), { args: [ctaRow] });
  assert.equal(await activeName(page), "Badge", "marking a row done does not move the active occurrence");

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
  assert.equal(await activeName(page), "Badge");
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
  assert.equal(await splitterValue(), 30);
  await focusControl(page, "#panel-splitter");
  await page.key("ArrowLeft");
  assert.equal(await splitterValue(), 28);
  assert.equal(await page.ui(() => document.querySelector(".workspace").style.getPropertyValue("--results-width")), "28%");
  await page.key("ArrowRight");
  await page.key("ArrowRight");
  assert.equal(await splitterValue(), 32);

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

  // Best matches first: the suggested variant leads the list.
  const initial = await radios();
  assert.equal(initial.length, 3);
  assert.deepEqual(initial.map((radio) => radio.checked), ["true", "false", "false"], "the suggested variant is checked");
  assert.deepEqual(initial.map((radio) => radio.tabindex), ["0", "-1", "-1"], "Tab stops on the checked one only");
  assert.equal(initial[0].label, "Size md, Type Pill. 1 of 2 properties match. Suggested.");
  assert.equal(initial[2].label, "Size md, Type Badge. 0 of 2 properties match.", "the weakest match is last");

  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await focusControl(page, '[role="radio"][aria-checked="true"]');
  await page.key("ArrowDown");
  const moved = await radios();
  assert.deepEqual(moved.map((radio) => radio.checked), ["false", "true", "false"]);
  assert.deepEqual(moved.map((radio) => radio.focused), [false, true, false], "focus moves with the selection");
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false, "choosing another variant disarms the swap");

  await page.key("ArrowDown");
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
  assert.equal(await page.ui(() => document.getElementById("status").hasAttribute("aria-live")), false, "nor is the top bar's count");

  await releaseScan(page);
  await waitForWorkspace(page);
  assert.equal(await announced(page), "Scan complete. 6 missing variants.");

  await page.click("#nav-next");
  await waitForActive(page, "Loose badge");
  assert.equal(await announced(page), "Loose badge, 2 of 6.");

  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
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
  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));

  await page.click("#go-to");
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

// #46, #65
e2e("Scan options starts compact at 800x480 and the swap workspace opens twice as tall at 800x960 until resized", async () => {
  const page = await openPanel("basic");
  assert.deepEqual(await panelSize(page), { width: 800, height: 480 });

  await chooseScope(page, "whole-file");
  await sleep(50);
  assert.deepEqual(await panelSize(page), { width: 800, height: 480 }, "the page list stays compact on Scan options");

  await chooseScope(page, "current-page");
  await startHeldScan(page, 2);
  assert.deepEqual(await panelSize(page), { width: 800, height: 480 }, "scanning keeps the compact window until the swap interface loads");

  await releaseScan(page);
  await waitForWorkspace(page);
  await page.waitFor(() => window.figma.__harness.uiSize.height === 960, { inHost: true, label: "the swap workspace to open twice as tall" });
  assert.deepEqual(await panelSize(page), { width: 800, height: 960 });

  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")));
  await page.waitFor(() => window.figma.__harness.uiSize.height === 480, { inHost: true, label: "returning to Scan options to restore the compact height" });
  assert.deepEqual(await panelSize(page), { width: 800, height: 480 });
});

// #46
e2e("Rescan keeps a panel size the user chose", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const chosen = await resizeWithKeys(page, ["ArrowRight", "ArrowRight", "ArrowDown"]);
  assert.deepEqual(chosen, { width: 848, height: 984 });

  await rescan(page);
  assert.deepEqual(await panelSize(page), chosen);
});

// #46
e2e("scope changes and Start scan keep a panel size the user chose on scan options", async () => {
  const page = await openPanel("basic");
  const chosen = await resizeWithKeys(page, ["ArrowRight", "ArrowDown", "ArrowDown"]);
  assert.deepEqual(chosen, { width: 824, height: 528 });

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

// #64: Switching pages during a Current page workspace automatically scans the
// newly active page, and Rescan repeats that newly active page.
e2e("Switching pages after a Current page scan automatically scans the newly active page, and Rescan repeats it", async () => {
  const page = await openPanel("basic");
  await scan(page);
  assert.equal((await rowNames(page)).length, 6);

  // Mark one occurrence done on WIP so switching away and back proves user
  // done marks survive automatic page-switch scans.
  await clickRow(page, "Badge");
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));

  const switchPageAndWait = async (pageName) => {
    const before = await scansCompleted(page);
    await page.host((targetName) => {
      window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === targetName);
    }, pageName);
    await page.waitFor((count) => window.figma.__harness.posted("scan-complete").length > count, {
      inHost: true,
      args: [before],
      label: `automatic scan of "${pageName}" to complete`
    });
    await waitForWorkspace(page);
  };

  await switchPageAndWait("Archive");
  assert.deepEqual(await rowNames(page), ["Archived badge"]);
  assert.equal(await statusText(page), "1 missing variant");

  await rescan(page);
  assert.deepEqual(await rowNames(page), ["Archived badge"]);

  // Switching to a page with 0 findings shows the empty workspace, and
  // switching onward from that empty workspace scans the next page too.
  await switchPageAndWait("Components");
  assert.deepEqual(await rowNames(page), []);
  assert.equal(await statusText(page), "0 missing variants");

  await switchPageAndWait("WIP");
  assert.deepEqual(await rowNames(page), ["Badge", "Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"]);
  assert.equal(await isRowDone(page, "Badge"), true);
  assert.deepEqual(await rowBadges(page, "Badge"), ["Still detected"]);
});

// #64
e2e("Selection scans, Whole file scans, Scan options, and same-page Go to do not trigger an automatic page-switch rescan", async () => {
  const page = await openPanel("basic");

  // Switching pages while still on Scan options updates the page reference
  // without starting a scan.
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "WIP");
  });
  await sleep(60);
  assert.equal(await scansCompleted(page), 0);
  assert.equal(await page.ui(() => Boolean(document.getElementById("start-scan"))), true);

  // Same-page navigation (clicking a row and Go to layer) calls
  // setCurrentPageAsync on the current page and must not rescan.
  await scan(page);
  const afterInitialScan = await scansCompleted(page);
  await clickRow(page, "CTA");
  await page.click("#go-to");
  await waitForGoTo(page, "CTA");
  await sleep(60);
  assert.equal(await scansCompleted(page), afterInitialScan);

  // Selection scope stays pinned to its scanned layers when switching pages.
  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")));
  await selectOnCanvas(page, ["Card"]);
  await scan(page, "selection");
  const afterSelectionScan = await scansCompleted(page);
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
  });
  await sleep(80);
  assert.equal(await scansCompleted(page), afterSelectionScan);
  assert.deepEqual(await rowNames(page), ["Badge", "CTA"]);

  // Whole file scope stays pinned to its chosen pages when switching pages.
  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")));
  await scan(page, "whole-file");
  assert.equal((await rowNames(page)).length, 7);
  const afterWholeFileScan = await scansCompleted(page);
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Components");
  });
  await sleep(80);
  assert.equal(await scansCompleted(page), afterWholeFileScan);
  assert.equal((await rowNames(page)).length, 7);
});

// #64
e2e("switching pages mid-scan supersedes the old Current page scan, and switching mid-swap waits until the swap settles", async () => {
  const page = await openPanel("basic");

  await page.host(() => {
    window.figma.__harness.holdInspections();
    return true;
  });
  await page.click("#start-scan");
  await page.waitFor(() => window.figma.__harness.posted("scan-started").length === 1, { inHost: true });

  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
    window.figma.__harness.releaseInspections();
    return true;
  });
  await waitForWorkspace(page);
  assert.equal(await page.host(() => window.figma.__harness.received("cancel-scan").length), 1);
  assert.deepEqual(await rowNames(page), ["Archived badge"]);

  // Switch back to WIP, start a single swap, and switch to Archive while that
  // swap is still running on the main thread.
  const beforeWip = await scansCompleted(page);
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "WIP");
  });
  await page.waitFor((count) => window.figma.__harness.posted("scan-complete").length > count, { inHost: true, args: [beforeWip] });
  await waitForWorkspace(page);

  await clickRow(page, "Badge");
  await chooseReplacementIfNone(page);
  await page.host(() => {
    window.figma.__harness.holdLookupsOf("Badge");
    return true;
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.received("repair-occurrence").length === 1, { inHost: true });

  const scansBeforeSwapSettles = await scansCompleted(page);
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
  });
  await sleep(60);
  assert.equal(await scansCompleted(page), scansBeforeSwapSettles, "waits for in-flight swap before rescanning");

  await page.host(() => {
    window.figma.__harness.releaseLookups();
    return true;
  });
  await page.waitFor((count) => window.figma.__harness.posted("scan-complete").length > count, {
    inHost: true,
    args: [scansBeforeSwapSettles],
    label: "deferred Archive scan after swap settles"
  });
  await waitForWorkspace(page);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 1, "the swap finished cleanly");
  assert.equal(await page.host(() => window.figma.currentPage.name), "Archive", "canvas stays on the page the user switched to");
  assert.deepEqual(await rowNames(page), ["Archived badge"]);
  assert.equal(await noticeText(page), 'Applied on "WIP". Use Cmd+Z to undo.', "the swap's result is shown with the new page's results");
});

// #64, from review: the scan a page switch starts once a swap settles replaces
// the list the swap was about. What the swap came to must still be said.
e2e("a single swap that fails after the user switched pages still reports the failure on the new page", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Badge");
  await chooseReplacementIfNone(page);
  await page.host(() => {
    window.figma.__harness.holdLookupsOf("Badge");
    window.figma.__harness.failNextSwap = "Simulated swap failure";
    return true;
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.received("repair-occurrence").length === 1, { inHost: true });

  // The page change has to reach the panel while the swap is still running,
  // so the swap is released only after it has.
  const scansBefore = await scansCompleted(page);
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
    return true;
  });
  await sleep(60);
  assert.equal(await scansCompleted(page), scansBefore, "waits for the in-flight swap before rescanning");

  await page.host(() => {
    window.figma.__harness.releaseLookups();
    return true;
  });
  await page.waitFor((count) => window.figma.__harness.posted("scan-complete").length > count, {
    inHost: true,
    args: [scansBefore],
    label: "deferred Archive scan after the failed swap"
  });
  await waitForWorkspace(page);

  assert.deepEqual(await rowNames(page), ["Archived badge"]);
  assert.equal(await page.host(() => window.figma.currentPage.name), "Archive", "canvas stays on the page the user switched to");
  assert.equal(await noticeText(page), 'Repair failed on "WIP": Simulated swap failure');
  assert.equal(await page.ui(() => document.getElementById("notice").classList.contains("danger")), true);
  assert.equal(await announced(page), 'Scan complete. 1 missing variant. Repair failed on "WIP": Simulated swap failure');

  // The message is about the page that was left. Going to an occurrence on
  // this page is moving on, and clears it like any other notice.
  await clickRow(page, "Archived badge");
  await waitForGoTo(page, "Archived badge");
  await page.waitFor(() => !document.getElementById("notice"), { label: "the carried notice to clear" });
});

// #64, from review
e2e("a bulk swap that partly fails after the user switched pages reports its counts on the new page", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Cell 1");
  await chooseReplacementIfNone(page);
  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")), { label: "the bulk swap to be armed" });
  await sleep(ARM_SETTLE_MS);

  // Cell 1's swap fails; the run then waits on Cell 2 while the page changes.
  await page.host(() => {
    window.figma.__harness.holdLookupsOf("Cell 2");
    window.figma.__harness.failNextSwap = "Simulated swap failure";
    return true;
  });
  await page.click("#repair-bulk");
  await page.waitFor(() => {
    const button = document.getElementById("repair-bulk");
    return Boolean(button) && button.textContent.trim() === "Applying 2 of 3…";
  }, { label: "the run to reach Cell 2" });

  const scansBefore = await scansCompleted(page);
  await page.host(() => {
    window.figma.currentPage = window.figma.root.children.find((candidate) => candidate.name === "Archive");
    return true;
  });
  await sleep(60);
  assert.equal(await scansCompleted(page), scansBefore, "waits for the bulk swap run before rescanning");

  await page.host(() => {
    window.figma.__harness.releaseLookups();
    return true;
  });
  await page.waitFor((count) => window.figma.__harness.posted("scan-complete").length > count, {
    inHost: true,
    args: [scansBefore],
    label: "deferred Archive scan after the bulk swap run"
  });
  await waitForWorkspace(page);

  assert.deepEqual(await rowNames(page), ["Archived badge"]);
  assert.equal(await page.host(() => window.figma.currentPage.name), "Archive", "canvas stays on the page the user switched to");
  assert.equal(await noticeText(page), 'On "WIP": 2 swapped, 1 failed. Go back to that page to check.');
  assert.equal(await page.ui(() => document.getElementById("notice").classList.contains("danger")), true);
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
  // The swap goes through, but reading the instance again afterwards fails.
  await page.host(() => {
    window.figma.__harness.failReadAfterNextSwap = "Simulated Figma failure";
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(50);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 1, "the swap was applied");
  assert.equal(await noticeText(page), "Swap applied, but it could not be re-checked. Rescan to confirm.");
  assert.equal(await page.text("#repair"), "Swap instance", "the swap button stays ready without entering an armed state");
  assert.equal(await activeName(page), "CTA", "the occurrence stays listed for the user to judge");
});

// #38, from review: neither the top bar's count nor the footer's notice is a
// live region, so what they say has to reach screen readers through the
// announcer.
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
  await page.waitFor(() => Boolean(document.getElementById("notice")) && document.getElementById("notice").textContent.trim().startsWith("Repair failed"));
  assert.equal(await announced(page), "Repair failed: Simulated swap failure");

  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the retry to swap" });
  await page.waitFor(() => Boolean(document.getElementById("notice")) && document.getElementById("notice").textContent.trim() === "Applied. Use Cmd+Z to undo.");
  assert.equal(await announced(page), "Applied. Use Cmd+Z to undo.");
});

// #68: A double-click on a single-occurrence swap swaps only the active
// instance (ignoring the trailing click so the newly active row is untouched),
// whereas a double-click on Swap all N only arms confirmation without swapping.
e2e("double-clicking single swap swaps once without spillover, while double-clicking Swap all arms without applying", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await chooseReplacementIfNone(page);
  await page.ui(() => {
    window.clicksOnBulkButton = [];
    window.clicksOnSingleButton = [];
    document.addEventListener("click", (event) => {
      if (event.target.closest("#repair-bulk")) {
        window.clicksOnBulkButton.push(event.detail);
      }
      if (event.target.closest("#repair")) {
        window.clicksOnSingleButton.push(event.detail);
      }
    }, true);
    return true;
  });

  await page.doubleClick("#repair-bulk", { fromLeft: 24 });
  await sleep(150);
  assert.deepEqual(await page.ui(() => window.clicksOnBulkButton), [1, 2], "both clicks of the gesture reached Swap all");
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "a double-click on Swap all is one gesture, not a confirmation");
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "Swap all is armed");

  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));

  // Fast double-click on "Swap this one" swaps Badge on click 1 and ignores
  // click 2 without swapping or marking Loose badge done.
  await page.doubleClick("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "the single click to swap Badge" });
  await sleep(100);
  assert.deepEqual(await page.ui(() => window.clicksOnSingleButton), [1, 2], "both clicks of the fast gesture reached #repair");
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 1, "trailing double-click did not swap Loose badge");
  assert.equal(await activeName(page), "Loose badge");
  assert.equal(await isRowDone(page, "Loose badge"), false, "Loose badge was not marked done by trailing click");
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false, "single swap never arms confirmation");

  // Human-tempo double-click on Cell 1 (where Cell 2 keeps #repair in the exact
  // same spot after repair-result arrives): click 2 arrives after Cell 1's swap
  // has already settled, and is still ignored because event.detail === 2.
  await clickRow(page, "Cell 1");
  await chooseReplacementIfNone(page);
  const cellRepairPoint = await page.pointOn("#repair");
  await page.pressAt(cellRepairPoint, 1);
  await page.waitFor(() => window.figma.__harness.swaps().length === 2, { inHost: true, label: "Cell 1 swap to finish" });
  await waitForActive(page, "Cell 2");
  await page.pressAt(cellRepairPoint, 2);
  await sleep(100);
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 2, "human-tempo double-click did not swap Cell 2");
  assert.equal(await activeName(page), "Cell 2");
});

// #68, from review: the second click of a slow double-click is still part of
// the gesture that swapped, however long after the swap it lands.
e2e("a slow double-click on Swap this one does not mark the next occurrence done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Badge");
  await chooseReplacementIfNone(page);

  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "Badge to be swapped" });
  await waitForActive(page, "Loose badge");

  // Badge and Loose badge were a bulk swap set of two. With one left the
  // footer has one swap button and its controls have moved. Whether "Mark
  // done" ends up under the pointer depends on the panel's width, so the
  // second click is put on it here, flagged as the operating system flags
  // the second click of a gesture, and well past the moment after the swap.
  await sleep(ARM_SETTLE_MS + 200);
  await page.pressAt(await page.pointOn("#toggle-done"), 2);
  await sleep(100);
  assert.equal(await isRowDone(page, "Loose badge"), false, "the trailing click did not mark Loose badge done");
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 1, "and did not swap it");

  // A fresh click is a new gesture, and Mark done works as usual.
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")), { label: "a fresh click to mark Loose badge done" });
});

// #68, from review: a scan does not cancel a single swap the main thread is
// still applying, so the swap's lock has to outlive the scan.
e2e("Rescan during a single swap keeps the swap lock until that swap answers", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Badge");
  await chooseReplacementIfNone(page);
  await page.host(() => {
    window.figma.__harness.holdLookupsOf("Badge");
    return true;
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.received("repair-occurrence").length === 1, { inHost: true });

  // The scan finishes while Badge's swap is still waiting on the main thread.
  await rescan(page);
  assert.equal(await activeName(page), "Badge");
  assert.equal(await page.text("#repair"), "Applying…", "Badge still shows its swap in flight");

  // Another occurrence cannot be swapped until Badge's swap has answered.
  await clickRow(page, "CTA");
  await chooseReplacementIfNone(page);
  await page.click("#repair");
  await sleep(100);
  assert.equal(await page.host(() => window.figma.__harness.received("repair-occurrence").length), 1, "no second swap while the first is outstanding");

  await page.host(() => {
    window.figma.__harness.releaseLookups();
    return true;
  });
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true, label: "Badge's swap to answer" });
  await page.waitFor(() => Boolean(document.querySelector(".result-row .badge")), { label: "Badge to be listed as repaired" });
  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"]);
  assert.equal(await activeName(page), "CTA", "the late answer did not move the user");

  // Its own answer released the lock, so CTA can be swapped now.
  await swapActive(page);
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 2);
});

e2e("a second press straight after arming Swap all is ignored, by mouse or keyboard", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const swaps = () => page.host(() => window.figma.__harness.swaps().length);

  // Two single clicks faster than anyone could read the armed button.
  await page.click("#repair-bulk", { fromLeft: 24 });
  await page.click("#repair-bulk", { fromLeft: 24 });
  await sleep(150);
  assert.equal(await swaps(), 0);
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "still armed");

  // The same with two quick Enter presses.
  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));
  await page.ui(() => {
    window.focus();
    document.getElementById("repair-bulk").focus();
    return true;
  });
  await page.key("Enter");
  await page.key("Enter");
  await sleep(150);
  assert.equal(await swaps(), 0);
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "armed by the first press");

  await sleep(ARM_SETTLE_MS);
  await page.key("Enter");
  await page.waitFor(() => window.figma.__harness.swaps().length === 2, { inHost: true, label: "a later press to confirm Swap all 2" });
});

// Found in review of #32: focus survives a redraw, so key repeat reaches the
// rebuilt button unless suppressed.
e2e("holding Enter swaps at most one single occurrence and only arms Swap all", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.ui(() => {
    window.focus();
    document.getElementById("repair-bulk").focus();
  });

  await page.holdKey("Enter", 25);
  await sleep(150);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "a held key never confirms Swap all");
  assert.ok(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), "the first press armed Swap all");
  assert.equal(await activeName(page), "Badge");

  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));

  // Holding Enter on single swap (#repair) swaps Badge once and stops without
  // carrying on to swap Loose badge.
  await page.ui(() => {
    window.focus();
    document.getElementById("repair").focus();
  });
  await page.holdKey("Enter", 25);
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true, label: "held Enter to swap Badge once" });
  await sleep(150);
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 1, "held Enter did not carry on to Loose badge");
  assert.equal(await activeName(page), "Loose badge");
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
  assert.equal(await activeName(page), "Badge");
  await waitForGoToIdle(page);
  // The main thread is slow to reach Badge, so the swap and its answer come late.
  await page.host(() => window.figma.__harness.holdLookupsOf("Badge"));
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.received("repair-occurrence").length === 1, { inHost: true });

  await clickRow(page, "Cell 2");
  await waitForGoTo(page, "Cell 2");
  await page.click(".variant-table-row:not(.selected)");
  const chosen = await page.ui(() => document.querySelector(".variant-table-row.selected").dataset.variantId);

  await page.host(() => window.figma.__harness.releaseLookups());
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(100);

  assert.equal(await activeName(page), "Cell 2", "the user's occurrence is still active");
  assert.equal(await page.ui(() => document.querySelector(".variant-table-row.selected").dataset.variantId), chosen, "and so is their replacement choice");
  assert.deepEqual(await page.host(() => window.figma.__harness.selectionNames()), ["Cell 2"], "the canvas did not move");
  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"], "the answer still marked the occurrence repaired");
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
  await page.click("#nav-next");
  const message = "CTA is still broken, but no longer reads as a missing variant. Rescan to see what changed.";
  await page.waitFor((text) => Boolean(document.getElementById("notice")) && document.getElementById("notice").textContent.trim() === text, { args: [message] });

  const goTosBefore = await page.host(() => window.figma.__harness.posted("go-to-result").length);
  await page.host(() => window.figma.__harness.releasePageSwitches());
  await page.waitFor((count) => window.figma.__harness.posted("go-to-result").length > count, { inHost: true, args: [goTosBefore] });
  await sleep(50);
  assert.equal(await noticeText(page), message);

  // The next Go to the user asks for clears it.
  await page.click("#go-to");
  await page.waitFor(() => !document.getElementById("notice"));
  assert.equal(await statusText(page), "6 missing variants");
});

// Found in review of #32 with #38: a click leaves focus on the button it
// pressed, and that focus now survives redraws.
e2e("after a mouse click, Space still marks the active occurrence done instead of pressing the button again", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const isActiveDone = () => page.ui(() => Boolean(document.querySelector(".details-header .done-tag")));

  // Click "Swap all 2" to arm it, then press Space meaning "mark done".
  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await page.key("Space");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")), { label: "Space to mark Badge done" });
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "Space did not apply the armed swap");
  await page.key("Space");
  await page.waitFor(() => !Boolean(document.querySelector(".details-header .done-tag")));

  // Click a row, move on with N, then Space: the active occurrence is marked,
  // not the row that was clicked.
  await clickRow(page, "Loose badge");
  await page.key("n");
  await waitForActive(page, "CTA");
  await page.key("Space");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")), { label: "Space to mark CTA done" });
  assert.equal(await isRowDone(page, "CTA"), true);
  assert.equal(await isRowDone(page, "Loose badge"), false);

  // Click "Next", then Space: marks done and stays put.
  await page.click("#nav-next");
  await waitForActive(page, "Cell 1");
  await page.key("Space");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")), { label: "Space to mark Cell 1 done" });
  assert.equal(await activeName(page), "Cell 1", "Space did not press Next again");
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

// The workspace redesign: specs/proposal-workspace-hierarchy.md.

e2e("the details header names the active occurrence, its place in the queue, and where it is", async () => {
  const page = await openPanel("basic");
  await scan(page);

  assert.equal(await activeName(page), "Badge");
  assert.equal(await page.text(".details-position"), "1 of 6");
  assert.equal(await page.text(".details-path"), "WIP / Card", "a layer still named after its set does not repeat the set");
  assert.equal(await page.ui(() => Boolean(document.querySelector(".queue .details-title"))), false, "the queue does not describe the active occurrence a second time");

  await page.click("#nav-next");
  await waitForActive(page, "Loose badge");
  assert.equal(await page.text(".details-position"), "2 of 6");

  // Marked done: the header, the row, and the top bar all say so.
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  assert.equal(await page.text("#toggle-done"), "Mark not done");
  assert.equal(await page.text("#done-count"), "1 marked done");
  assert.equal(await isRowDone(page, "Loose badge"), true);
});

e2e("the details header's name brings the active row back into view", async () => {
  const page = await openPanel("large");
  await scan(page);
  await toggleSubgroup(page, "Column");
  await clickRow(page, "Cell 40");
  await page.ui(() => {
    document.getElementById("results").scrollTop = 0;
  });
  assert.equal(await activeRowInView(page), false, "the list is scrolled away from the active row");

  await page.click("#reveal-active");
  assert.equal(await activeRowInView(page), true);
  assert.equal(await activeName(page), "Cell 40", "the active occurrence did not change");
});

e2e("rows that are all in one place say so once, above the list", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const group = (name) => page.ui((groupName) => {
    const section = Array.from(document.querySelectorAll(".group")).find((candidate) => candidate.querySelector(".group-name").textContent.trim() === groupName);
    const context = section.querySelector(".group-context");
    return {
      context: context ? context.textContent.trim() : null,
      rowPlaces: Array.from(section.querySelectorAll(".result-row")).map((row) => (row.querySelector(".row-meta") ? row.querySelector(".row-meta").textContent.trim() : null))
    };
  }, name);

  // Cell 1 to 3 all sit in WIP / Table.
  assert.deepEqual(await group("Table cell"), { context: "WIP · Table", rowPlaces: [null, null, null] });
  // Badge and Loose badge do not share a place, so each row keeps its own.
  assert.deepEqual(await group("Badge"), { context: null, rowPlaces: ["WIP · Card", "WIP"] });
});

e2e("identical occurrences are told apart by their place in the queue", async () => {
  const page = await openPanel("manyVariants");
  await scan(page);

  assert.deepEqual(await rowNames(page), ["Text blocks", "Text blocks", "Text blocks", "Text blocks", "Text blocks", "Text blocks", "Text blocks"]);
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".result-row .row-index")).map((index) => index.textContent.trim())),
    ["1", "2", "3", "4", "5", "6", "7"]
  );
  assert.equal(await page.text(".group-context"), "Home · Body");
  assert.equal(await page.ui(() => Boolean(document.getElementById("collapse-all"))), false, "one group leaves nothing to collapse to");

  await page.click("#nav-next");
  await page.waitFor(() => document.querySelector(".details-position").textContent.trim() === "2 of 7");
  assert.equal(await page.text(".result-row.selected .row-index"), "2", "the row and the header show the same number");
});

e2e("a long list of replacements shows the best matches and folds the rest", async () => {
  const page = await openPanel("manyVariants");
  await scan(page);
  const candidates = () => page.ui(() => Array.from(document.querySelectorAll(".variant-table-row")).map((row) => row.getAttribute("title")));

  assert.deepEqual(await missingVariantValues(page), [["Type", "Brand Heading"], ["Size", "sm"], ["Breakpoint", "Desktop"]]);
  assert.equal(await page.text(".reference-row .tag"), "Missing value", "only the value that is gone is marked");
  assert.equal(await page.ui(() => document.querySelectorAll(".reference-row .tag").length), 1);

  // The two variants that keep the surviving Size and Breakpoint come first.
  // Because Type=Brand Heading is missing, the closest match is hinted rather than preselected.
  assert.deepEqual(await candidates(), ["Type=Heading, Size=sm, Breakpoint=Desktop", "Type=Paragraph, Size=sm, Breakpoint=Desktop"]);
  assert.equal(await page.text(".variant-table-row .suggested-tag"), "Suggested");
  assert.equal(await page.text("#more-variants"), "14 more that change Size or Breakpoint");
  assert.equal(await page.text("#decision-summary"), "Choose a replacement");
  await page.click(".variant-table-row");
  await page.waitFor(() => Boolean(document.querySelector(".variant-table-row.selected")));
  assert.equal(await page.text("#decision-summary"), "Brand Heading → Heading");
  await screenshot(page, "many-variants-folded");

  // A value the swap would change is bold; one it keeps is not.
  assert.deepEqual(
    await page.ui(() => Array.from(document.querySelectorAll(".variant-table-row.selected .compare-cell")).map((cell) => cell.classList.contains("changed"))),
    [true, false, false]
  );

  await page.click("#more-variants");
  await page.waitFor(() => document.querySelectorAll(".variant-table-row").length === 16, { label: "the folded candidates to appear" });
  assert.equal(await page.ui(() => document.getElementById("more-variants").getAttribute("aria-expanded")), "true");
  assert.equal(await focusedControl(page), "more-variants", "the disclosure keeps focus");
  await screenshot(page, "many-variants-unfolded");

  await page.click('[role="radio"][title="Type=Paragraph, Size=md, Breakpoint=Mobile"]');
  assert.equal(await page.text("#decision-summary"), "Type: Brand Heading → Paragraph · Size: sm → md · Breakpoint: Desktop → Mobile");

  // Another occurrence starts folded again.
  await page.click("#nav-next");
  await page.waitFor(() => document.querySelector(".details-position").textContent.trim() === "2 of 7");
  assert.equal((await candidates()).length, 2);
});

e2e("the missing variant and its replacements line up under one set of columns", async () => {
  const page = await openPanel("manyVariants");
  await scan(page);
  await page.click("#more-variants");
  await page.waitFor(() => document.querySelectorAll(".variant-table-row").length === 16);

  // The left edge of each column, row by row: the header, the missing
  // variant, then every candidate.
  const edges = await page.ui(() => {
    const left = (element) => Math.round(element.getBoundingClientRect().left);
    const rows = [Array.from(document.querySelectorAll(".compare-head span")).slice(1, 4)];
    for (const row of document.querySelectorAll(".reference-row, .variant-table-row")) {
      rows.push(Array.from(row.querySelectorAll(".compare-cell")));
    }
    return rows.map((cells) => cells.map(left));
  });
  assert.equal(edges.length, 18);
  for (const row of edges) {
    assert.deepEqual(row, edges[0], "every row starts its columns where the header does");
  }
  assert.ok(edges[0][0] < edges[0][1] && edges[0][1] < edges[0][2], "three columns, left to right");
});

e2e("one button is filled at a time: the swap while there is work, Rescan once the queue is empty", async () => {
  const page = await openPanel("slash");
  await scan(page);
  const filled = () => page.ui(() => Array.from(document.querySelectorAll("button.primary")).filter((button) => button.offsetParent !== null).map((button) => button.id));

  assert.deepEqual(await filled(), ["repair"]);

  await swapActive(page);
  await page.waitFor(() => Boolean(document.querySelector(".repaired-summary")), { label: "the repaired summary to appear" });
  assert.deepEqual(await filled(), ["rescan"]);
  assert.equal(await statusText(page), "1 of 1 missing variant repaired");
  assert.equal(await page.text(".repaired-summary"), "Swapped to Kind=Primary, Size=Large.");
  assert.equal(await noticeText(page), "Applied. Use Cmd+Z to undo.", "the undo guidance is still on screen");
  await screenshot(page, "queue-empty-after-swap");
});

e2e("while a bulk swap is armed the footer offers only Confirm and Cancel", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await chooseReplacementIfNone(page);
  const footerButtons = () => page.ui(() => Array.from(document.querySelectorAll(".decision-actions button")).map((button) => button.textContent.trim()));
  const bulkBounds = () => page.ui(() => {
    const rect = document.getElementById("repair-bulk").getBoundingClientRect();
    return { left: Math.round(rect.left), right: Math.round(rect.right) };
  });

  assert.deepEqual(await footerButtons(), ["Mark done", "Swap this one", "Swap all 2"]);
  const before = await bulkBounds();

  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  assert.deepEqual(await footerButtons(), ["Cancel", "Confirm swap of 2"]);
  const after = await bulkBounds();
  assert.equal(after.right, before.right, "the right edge of the bulk button stays pinned");
  assert.ok(after.left <= before.left, "the armed button covers the horizontal span of Swap all N so the pointer stays over it");

  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));
  assert.deepEqual(await footerButtons(), ["Mark done", "Swap this one", "Swap all 2"]);
});

e2e("at its smallest size the panel stacks its panes and never scrolls as a whole", async () => {
  const page = await openPanel("manyVariants");
  await scan(page);
  await page.host(() => window.figma.ui.resize(520, 360));
  await page.waitFor(() => window.innerWidth === 520, { label: "the panel to resize" });
  await sleep(100);

  const overflow = await page.ui(() => {
    const root = document.documentElement;
    return { sideways: root.scrollWidth - root.clientWidth, down: root.scrollHeight - root.clientHeight };
  });
  assert.deepEqual(overflow, { sideways: 0, down: 0 });
  assert.ok(await page.ui(() => document.getElementById("repair").getBoundingClientRect().bottom <= window.innerHeight), "the swap button is on screen");
  await screenshot(page, "smallest-panel");
});

// Scan options, after testing in Figma.

// The page list's rows in order: a page's name, or "divider".
function pageListRows(page) {
  return page.ui(() => Array.from(document.querySelector(".page-list").children).map((row) => (row.classList.contains("page-divider") ? "divider" : row.textContent.trim())));
}

e2e("pages that Figma draws as dividers are dividers in the page list, not pages to tick", async () => {
  const page = await openPanel("manyPages");
  await chooseScope(page, "whole-file");

  // "***" carries Figma's divider flag. The first "---" is an empty page
  // with a divider name. The last "---" has a frame on it, so it is a page.
  assert.deepEqual(await pageListRows(page), [
    "Index", "divider", "Templates", "Home", "Pricing", "Work in progress", "divider",
    "Tokens", "Brand assets", "Icons", "---", "Components"
  ]);
  assert.equal(await page.ui(() => document.querySelectorAll('.page-list [role="separator"]').length), 2);
  assert.equal(await page.ui(() => document.querySelectorAll(".page-divider input").length), 0, "a divider cannot be ticked");
  assert.equal(await page.text(".page-list-count"), "10/10 pages selected", "dividers are not counted");

  await page.click("#deselect-all-pages");
  await page.waitFor(() => document.querySelectorAll("[data-page-id]:checked").length === 0);
  assert.equal(await page.text(".page-list-count"), "0/10 pages selected");
  await page.click("#select-all-pages");
  await page.waitFor(() => document.querySelectorAll("[data-page-id]:checked").length === 10);
  await screenshot(page, "scan-options-whole-file");

  await page.click("#start-scan");
  await waitForWorkspace(page);
  assert.equal(await page.host(() => window.figma.__harness.received("start-scan")[0].payload.pageIds.length), 10, "the scan is asked for the ten pages only");
  assert.deepEqual(await rowNames(page), ["Badge"]);
});

e2e("scan options puts the page buttons above the list, the count below it, and the reason beside Start scan", async () => {
  const page = await openPanel("manyPages");
  await chooseScope(page, "whole-file");
  await page.click("#deselect-all-pages");
  await page.waitFor(() => document.getElementById("start-scan").disabled);

  const layout = await page.ui(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const list = box(".page-list");
    const selectAll = box("#select-all-pages");
    const count = box(".page-list-count");
    const summary = box("#launch-summary");
    const start = box("#start-scan");
    return {
      // Above the list, starting at its left edge.
      buttonsAboveList: selectAll.bottom <= list.top && Math.abs(selectAll.left - list.left) <= 8,
      // Below the list, on the left.
      countBelowList: count.top >= list.bottom && Math.abs(count.left - list.left) <= 1,
      // On the button's row, ending just before it.
      reasonBesideButton: summary.right <= start.left && start.left - summary.right <= 16 && Math.abs((summary.top + summary.bottom) / 2 - (start.top + start.bottom) / 2) <= 2,
      countAndButtonShareARow: Math.abs((count.top + count.bottom) / 2 - (start.top + start.bottom) / 2) <= 2
    };
  });
  assert.deepEqual(layout, { buttonsAboveList: true, countBelowList: true, reasonBesideButton: true, countAndButtonShareARow: true });
  assert.equal(await page.text(".page-list-count"), "0/10 pages selected");
  assert.equal(await page.text("#launch-summary"), "Choose at least one page to scan.");
  await screenshot(page, "scan-options-no-pages");
});

e2e("the page list takes the height the panel has left and scrolls inside it", async () => {
  const page = await openPanel("manyPages");
  await chooseScope(page, "whole-file");
  await sleep(50);

  const fit = await page.ui(() => {
    const root = document.documentElement;
    const list = document.querySelector(".page-list");
    return {
      pageOverflow: [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight],
      startScanOnScreen: document.getElementById("start-scan").getBoundingClientRect().bottom <= window.innerHeight,
      listScrolls: list.scrollHeight > list.clientHeight
    };
  });
  assert.deepEqual(fit, { pageOverflow: [0, 0], startScanOnScreen: true, listScrolls: true });
});

e2e("the resize grip is an arc that runs parallel to the panel's rounded corner", async () => {
  const page = await openPanel("basic");
  const grip = await page.ui(() => {
    const svg = document.querySelector("#resize-grip svg");
    const drawing = svg.getBoundingClientRect();
    const arc = svg.querySelector("path").getBBox();
    return {
      // The drawing fills the corner: its top left is the corner's center.
      size: [drawing.width, drawing.height],
      fromCorner: [window.innerWidth - drawing.right, window.innerHeight - drawing.bottom],
      // A quarter circle about that center.
      arcStartsAtCenter: arc.x === 0 && arc.y === 0,
      arcRadius: [arc.width, arc.height]
    };
  });
  // Figma rounds the panel by 13px. The arc sits 4px inside that curve.
  assert.deepEqual(grip, { size: [13, 13], fromCorner: [0, 0], arcStartsAtCenter: true, arcRadius: [9, 9] });
});

// Found scanning a large file in Figma: a long page or layer name wrapped the
// progress text, which pushed the Cancel button down and back many times a
// second.
e2e("the Cancel button stays put on the loading screen whatever the progress text says", async () => {
  const page = await openPanel("basic");
  await startHeldScan(page, 2);
  const cancelBox = () => page.ui(() => {
    const box = document.getElementById("cancel").getBoundingClientRect();
    return [box.left, box.top, box.width, box.height].map(Math.round);
  });
  // A progress report as the main thread sends it, for the scan under way.
  const report = (rootName, nodeName, scanned) => page.ui((root, node, count) => {
    window.postMessage({ pluginMessage: { type: "scan-progress", payload: { scanId: state.scanId, findings: [], skippedNestedInstances: 0, rootIndex: 4, rootCount: 66, currentRootName: root, currentNodeName: node, scannedCount: count } } }, "*");
    return true;
  }, rootName, nodeName, scanned);
  const whereText = () => page.text(".loading-where");

  await report("Home", "", 5);
  await page.waitFor(() => document.querySelector(".loading-where").textContent === "Home");
  const withShortName = await cancelBox();

  const long = "A page with a very long name that would never fit on one line of the loading screen";
  await report(long, long, 1234567);
  await page.waitFor((text) => document.querySelector(".loading-where").textContent.startsWith(text), { args: [long] });
  assert.equal(await whereText(), `${long} / ${long}`);
  assert.deepEqual(await cancelBox(), withShortName, "a long name does not move the button");
  assert.equal(await page.text(".loading-copy"), "Scanning 4/66 · 1,234,567 candidates checked", "the counts are on their own line");

  const lines = await page.ui(() => {
    const where = document.querySelector(".loading-where");
    const panel = document.querySelector(".loading-panel").getBoundingClientRect();
    return {
      placeIsOneLine: where.getBoundingClientRect().height <= 17,
      placeIsCutShort: where.scrollWidth > where.clientWidth,
      blockIsCentered: Math.abs((panel.top + panel.bottom) / 2 - window.innerHeight / 2) <= 1
    };
  });
  assert.deepEqual(lines, { placeIsOneLine: true, placeIsCutShort: true, blockIsCentered: true });
  await screenshot(page, "loading-screen-long-name");
  await releaseScan(page);
});

function rowBadges(page, name) {
  return page.ui((title) => {
    const row = Array.from(document.querySelectorAll(".result-row")).find((candidate) => candidate.querySelector(".row-title").textContent.trim() === title);
    return row ? Array.from(row.querySelectorAll(".badge")).map((badge) => badge.textContent.trim()) : null;
  }, name);
}

function groupProgress(page, groupName) {
  return page.ui((name) => {
    const header = Array.from(document.querySelectorAll(".group-header")).find((candidate) => candidate.dataset.groupName === name);
    return header ? header.querySelector(".progress").textContent.trim() : null;
  }, groupName);
}

// Puts an instance back on the deleted variant it pointed at, as Cmd+Z would.
function undoSwapOnCanvas(page, layerName, orphanName) {
  return page.host((layer, orphan) => {
    const harness = window.figma.__harness;
    harness.layer(layer).__setMain(harness.find(orphan));
  }, layerName, orphanName);
}

// #39
e2e("a repaired occurrence stays in the list as Repaired and counts toward its group's progress", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await swapActive(page);
  await waitForActive(page, "Loose badge");

  assert.deepEqual(await rowNames(page), ["Badge", "Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"], "the repaired row is still listed");
  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"]);
  assert.equal(await isRowDone(page, "Badge"), true, "and dimmed like a done row");
  assert.equal(await groupProgress(page, "Badge"), "1/2 done");
  await screenshot(page, "repaired-row-kept");

  // Previous from the second row wraps to the last one: the repaired row is skipped.
  await page.click("#nav-previous");
  await waitForActive(page, "Cell 3");
  await page.click("#go-to");
  await page.waitFor(() => !document.getElementById("notice"), { label: "the undo notice to clear" });
  assert.equal(await statusText(page), "1 of 6 missing variants repaired");

  // The repaired row can still be opened. It shows what it was swapped to,
  // and offers neither another swap nor a done toggle.
  await clickRow(page, "Badge");
  assert.equal(await page.text(".details-header .done-tag"), "Repaired");
  assert.equal(await page.text(".repaired-summary"), "Swapped to Size=md, Type=Pill.");
  assert.equal(await page.ui(() => Boolean(document.getElementById("repair"))), false, "no swap button");
  assert.equal(await page.ui(() => Boolean(document.getElementById("toggle-done"))), false, "no done toggle");
  await page.focusPanel();
  await page.key("Space");
  await sleep(50);
  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"], "Space does not un-mark a repaired row");
  await screenshot(page, "repaired-row-details");
});

// #39
e2e("when every occurrence is repaired the list keeps them, instead of reading as a scan that found nothing", async () => {
  const page = await openPanel("basic", { select: ["Loose badge"] });
  await scan(page);
  assert.equal(await statusText(page), "1 missing variant");
  await swapActive(page);

  assert.deepEqual(await rowNames(page), ["Loose badge"]);
  assert.equal(await page.ui(() => Boolean(document.querySelector(".details-empty"))), false, "no \"Nothing left to repair\" message");
  assert.equal(await groupProgress(page, "Badge"), "1/1 done");
  assert.equal(await activeName(page), "Loose badge", "with nothing left to move to, the repaired row stays selected");
  assert.equal(await page.text(".repaired-summary"), "Swapped to Size=md, Type=Pill.");
  assert.equal(await noticeText(page), "Applied. Use Cmd+Z to undo.");

  await page.click("#go-to");
  await page.waitFor(() => !document.getElementById("notice"), { label: "the Go to answer" });
  assert.equal(await statusText(page), "1 of 1 missing variant repaired");
});

// #39
e2e("a rescan lists only what is still missing, and an undone repair comes back as an open row", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await swapActive(page);
  await waitForActive(page, "Loose badge");

  await rescan(page);
  assert.deepEqual(await rowNames(page), ["Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"], "the repaired occurrence is healthy, so it is not found");
  assert.equal(await statusText(page), "5 missing variants");

  await undoSwapOnCanvas(page, "Badge", "Badge/sm/Pill");
  await rescan(page);
  assert.deepEqual(await rowNames(page), ["Badge", "Loose badge", "CTA", "Cell 1", "Cell 2", "Cell 3"]);
  assert.deepEqual(await rowBadges(page, "Badge"), [], "found again, so neither Repaired nor Done");
  assert.equal(await groupProgress(page, "Badge"), "0/2 done");
});

// #40
e2e("going to an occurrence that was fixed by hand marks it done", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await fixByHand(page, "CTA", "CTA");

  await clickRow(page, "CTA");
  await waitForChecks(page);
  assert.equal(await isRowDone(page, "CTA"), true);
  assert.equal(await groupProgress(page, "CTA"), "1/1 done");
});

// #40
e2e("a repair undone on the canvas reopens when you go back to its row", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await swapActive(page);
  await waitForActive(page, "Loose badge");
  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"]);

  await undoSwapOnCanvas(page, "Badge", "Badge/sm/Pill");
  await clickRow(page, "Badge");
  await page.waitFor(() => Boolean(document.getElementById("repair")), { label: "the row to reopen" });

  assert.deepEqual(await rowBadges(page, "Badge"), [], "no longer Repaired or Done");
  assert.equal(await isRowDone(page, "Badge"), false);
  assert.equal(await page.ui(() => Boolean(document.querySelector(".details-header .done-tag"))), false);
  assert.equal(await groupProgress(page, "Badge"), "0/2 done");
  assert.equal(await noticeText(page), "Badge is a missing variant again. Its swap was undone.");
  assert.equal(await chosenReplacement(page), "Size=md, Type=Pill", "its suggestion is chosen again, ready to confirm");
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false, "and nothing is armed");
});

// #40
e2e("a swap is refused when the occurrence was already fixed by hand", async () => {
  const page = await openPanel("basic");
  await scan(page);
  // The designer fixes Badge on the canvas, choosing a different variant.
  await page.host(() => {
    const harness = window.figma.__harness;
    harness.layer("Badge").__setMain(harness.componentSet("Badge").children[2]);
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(50);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0, "the hand fix was not overwritten");
  assert.equal(await noticeText(page), "Badge is no longer a missing variant, so it was not swapped.");
  assert.equal(await isRowDone(page, "Badge"), true);
  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false);
});

// #40
e2e("a swap is refused, and nothing is marked done, when the occurrence broke in another way", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.host(() => {
    window.figma.__harness.componentSet("Badge").name = "Label";
  });
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(50);

  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0);
  assert.equal(await noticeText(page), "Badge no longer reads as a missing variant, so it was not swapped. Rescan to see what changed.");
  assert.equal(await isRowDone(page, "Badge"), false);
});

// #40
e2e("the results list says it reflects the last scan", async () => {
  const page = await openPanel("basic");
  await scan(page);

  assert.equal(await page.text(".scan-note"), "This list is from the last scan. Each occurrence is re-checked when you go to it. After other canvas changes, press Rescan.");
});

function chosenReplacement(page) {
  return page.ui(() => {
    const chosen = document.querySelector(".variant-table-row.selected");
    return chosen ? chosen.getAttribute("title") : null;
  });
}

// #40, found in review
e2e("a done mark set by a re-check is withdrawn when the occurrence is a missing variant again", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await fixByHand(page, "CTA", "CTA");
  await clickRow(page, "CTA");
  assert.equal(await isRowDone(page, "CTA"), true, "the re-check ticked it off");

  // The designer undoes the hand fix, then comes back to the row.
  await undoSwapOnCanvas(page, "CTA", "CTA/Ghost/Large");
  await clickRow(page, "Cell 1");
  await clickRow(page, "CTA");
  assert.equal(await isRowDone(page, "CTA"), false, "the plugin's own mark is gone");
  assert.equal(await noticeText(page), "CTA is a missing variant again.");

  // A mark the user made is theirs, and a re-check leaves it alone.
  await clickRow(page, "Cell 1");
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  await clickRow(page, "Cell 2");
  await clickRow(page, "Cell 1");
  assert.equal(await isRowDone(page, "Cell 1"), true);
});

// #40, found in review
e2e("a rescan does not bring back a done mark the plugin set itself", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await fixByHand(page, "CTA", "CTA");
  await clickRow(page, "CTA");
  assert.equal(await isRowDone(page, "CTA"), true);

  await undoSwapOnCanvas(page, "CTA", "CTA/Ghost/Large");
  await rescan(page);
  assert.equal(await isRowDone(page, "CTA"), false, "found again, so it is open, not Done and Still detected");
  assert.deepEqual(await rowBadges(page, "CTA"), []);
});

// #40, found in review
e2e("Still detected goes away when a re-check finds the occurrence healthy", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  await rescan(page);
  assert.equal(await isRowDone(page, "CTA"), true);
  assert.deepEqual(await rowBadges(page, "CTA"), ["Still detected"]);

  await fixByHand(page, "CTA", "CTA");
  await clickRow(page, "CTA");
  assert.equal(await isRowDone(page, "CTA"), true);
  assert.deepEqual(await rowBadges(page, "CTA"), []);
});

// #40, found in review
e2e("an answer to a re-check sent before a swap does not reopen the repaired row", async () => {
  const page = await openPanel("basic");
  await scan(page);
  // A re-check of Badge is in flight: its lookup has not come back.
  await page.host(() => window.figma.__harness.holdLookupsOf("Badge"));
  await page.click("#go-to");
  await page.waitFor(() => window.figma.__harness.checksPending() === 1, { inHost: true, label: "a re-check to be in flight" });
  const pendingId = await page.host(() => {
    const sent = window.figma.__harness.received("check-occurrences");
    return sent[sent.length - 1].checks[0].requestId;
  });

  // The swap's answer arrives first, then the old check's, describing Badge as it was.
  await page.host((requestId) => {
    const harness = window.figma.__harness;
    const badge = harness.layer("Badge");
    const replacement = harness.componentSet("Badge").children[1];
    window.figma.ui.postMessage({ type: "repair-result", payload: { requestId: "swap", nodeId: badge.id, componentId: replacement.id, ok: true, stillMissingVariant: false, unverified: false } });
    window.figma.ui.postMessage({ type: "check-result", payload: { requestId, nodeId: badge.id, ok: true, present: true, stillMissingVariant: true, classification: "missing-variant" } });
  }, pendingId);
  await sleep(100);

  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"]);
  await page.host(() => window.figma.__harness.releaseLookups());
});

// #40, found in review
e2e("re-checking a healthy instance does not index the file's component sets", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await fixByHand(page, "CTA", "CTA");
  const before = await page.host(() => window.figma.__harness.log.filter((entry) => entry.type === "find" && entry.types.includes("COMPONENT_SET")).length);

  await clickRow(page, "CTA");
  assert.equal(await isRowDone(page, "CTA"), true);
  const after = await page.host(() => window.figma.__harness.log.filter((entry) => entry.type === "find" && entry.types.includes("COMPONENT_SET")).length);
  assert.equal(after - before, 0);
});

// #40, regression from PR #59 review (checkDoneById vs repairedById order)
e2e("a repaired row that was earlier resolved by a check still reopens when its swap is undone", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");
  await fixByHand(page, "CTA", "CTA");
  await clickRow(page, "CTA");
  assert.equal(await isRowDone(page, "CTA"), true);

  // Undo back to missing variant, visit again so it reopens, then repair it.
  await undoSwapOnCanvas(page, "CTA", "CTA/Ghost/Large");
  await clickRow(page, "Cell 1");
  await clickRow(page, "CTA");
  await swapActive(page);
  await waitForActive(page, "Cell 1");
  assert.deepEqual(await rowBadges(page, "CTA"), ["Repaired"]);

  // Undo the swap and return: it should say the swap was undone, not just the earlier check mark.
  await undoSwapOnCanvas(page, "CTA", "CTA/Ghost/Large");
  await clickRow(page, "CTA");
  await page.waitFor(() => Boolean(document.getElementById("repair")), { label: "the repaired row to reopen" });
  assert.deepEqual(await rowBadges(page, "CTA"), []);
  assert.equal(await noticeText(page), "CTA is a missing variant again. Its swap was undone.");
});

// #40, regression from PR #59 review (Still detected cleared on resolved swap refusal)
e2e("Still detected clears when a swap is refused because the instance was fixed by hand", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  await rescan(page);
  assert.deepEqual(await rowBadges(page, "Badge"), ["Still detected"]);

  await fixByHand(page, "Badge", "Badge");
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await sleep(50);

  assert.equal(await isRowDone(page, "Badge"), true);
  assert.deepEqual(await rowBadges(page, "Badge"), [], "Still detected cleared on refused healthy swap");
});

// #61
e2e("bulk footer appears only for 2+ unresolved occurrences and keeps bulk as the single primary button", async () => {
  const page = await openPanel("bulkSets");
  await scan(page);
  await clickRow(page, "Hero sm 1");

  const footerButtons = () => page.ui(() => Array.from(document.querySelectorAll(".decision-actions button")).map((b) => ({
    id: b.id,
    text: b.textContent.trim(),
    primary: b.classList.contains("primary")
  })));

  assert.deepEqual(await footerButtons(), [
    { id: "toggle-done", text: "Mark done", primary: false },
    { id: "repair", text: "Swap this one", primary: false },
    { id: "repair-bulk", text: "Swap all 3", primary: true }
  ]);

  await clickRow(page, "Footer badge");
  assert.deepEqual(await footerButtons(), [
    { id: "toggle-done", text: "Mark done", primary: false },
    { id: "repair", text: "Swap instance", primary: true }
  ]);
});

// #61
e2e("queue rows show differing property chips with neutral dots across distinct bulk swap sets", async () => {
  const page = await openPanel("bulkSets");
  await scan(page);

  const chips = await page.ui(() => {
    return Array.from(document.querySelectorAll(".result-row")).map((row) => ({
      title: row.querySelector(".row-title").textContent.trim(),
      chips: Array.from(row.querySelectorAll(".row-chip")).map((chip) => ({
        text: chip.textContent.trim(),
        warning: chip.classList.contains("warning"),
        danger: chip.classList.contains("danger")
      }))
    }));
  });

  assert.deepEqual(chips, [
    { title: "Footer badge", chips: [] },
    { title: "Hero sm 1", chips: [{ text: "Size=sm", warning: false, danger: false }] },
    { title: "Hero sm 2", chips: [{ text: "Size=sm", warning: false, danger: false }] },
    { title: "Hero sm 3", chips: [{ text: "Size=sm", warning: false, danger: false }] },
    { title: "Hero md 1", chips: [{ text: "Size=md", warning: false, danger: false }] },
    { title: "Hero md 2", chips: [{ text: "Size=md", warning: false, danger: false }] }
  ]);
});

// #61
e2e("marking occurrences done updates the bulk count and skips done rows during bulk swap", async () => {
  const page = await openPanel("bulkSets");
  await scan(page);

  await clickRow(page, "Hero sm 2");
  await page.click("#toggle-done");
  await page.waitFor(() => Boolean(document.querySelector(".details-header .done-tag")));
  assert.equal(await page.text("#repair-bulk"), "Swap all 2");

  // Marking the active occurrence done reduces remaining count from 2 to 1 (singleton).
  await clickRow(page, "Hero sm 1");
  await page.click("#toggle-done");
  await page.waitFor(() => document.getElementById("repair").textContent.trim() === "Swap instance");

  // Unmark Hero sm 1 so 2 unresolved occurrences remain (Hero sm 1 and Hero sm 3),
  // while Hero sm 2 stays done and untouched by the bulk swap.
  await page.click("#toggle-done");
  await page.waitFor(() => document.getElementById("repair-bulk").textContent.trim() === "Swap all 2");

  await chooseReplacementIfNone(page);
  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await sleep(ARM_SETTLE_MS);
  await page.click("#repair-bulk");
  await page.waitFor(() => window.figma.__harness.swaps().length === 2, { inHost: true });

  const swappedNames = await page.host(() => window.figma.__harness.swaps().map((s) => s.nodeName));
  assert.deepEqual(swappedNames, ["Hero sm 1", "Hero sm 3"]);
  assert.deepEqual(await rowBadges(page, "Hero sm 1"), ["Repaired"]);
  assert.deepEqual(await rowBadges(page, "Hero sm 2"), []);
  assert.deepEqual(await rowBadges(page, "Hero sm 3"), ["Repaired"]);
});

// #61, #68
e2e("Swap this one swaps immediately on one click while Swap all N requires confirmation with double-click protection", async () => {
  const page = await openPanel("basic");
  await scan(page);
  const footerTexts = () => page.ui(() => Array.from(document.querySelectorAll(".decision-actions button")).map((b) => b.textContent.trim()));

  assert.deepEqual(await footerTexts(), ["Mark done", "Swap this one", "Swap all 2"]);

  await page.doubleClick("#repair-bulk", { fromLeft: 20 });
  await sleep(150);
  assert.deepEqual(await footerTexts(), ["Cancel", "Confirm swap of 2"]);
  assert.equal(await page.host(() => window.figma.__harness.swaps().length), 0);

  // Cancel bulk confirmation, then click "Swap this one" once: swaps only Badge immediately.
  await page.click("#cancel-swap");
  await page.waitFor(() => !document.getElementById("cancel-swap"));
  assert.deepEqual(await footerTexts(), ["Mark done", "Swap this one", "Swap all 2"]);

  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.swaps().length === 1, { inHost: true });
  await waitForActive(page, "Loose badge");

  assert.equal(await page.ui(() => Boolean(document.getElementById("cancel-swap"))), false);
  assert.deepEqual(await footerTexts(), ["Mark done", "Swap instance"]);
  assert.deepEqual(await rowBadges(page, "Badge"), ["Repaired"]);
  assert.deepEqual(await rowBadges(page, "Loose badge"), []);
});

// #61
e2e("bulk swap repairs every unresolved match in one undo batch and advances to the next set", async () => {
  const page = await openPanel("bulkSets");
  await scan(page);
  await clickRow(page, "Hero sm 1");
  await chooseReplacementIfNone(page);

  await page.click("#repair-bulk");
  await page.waitFor(() => document.getElementById("repair-bulk").textContent.trim() === "Confirm swap of 3");
  await sleep(ARM_SETTLE_MS);
  await page.click("#repair-bulk");

  await waitForActive(page, "Hero md 1");
  assert.equal(await page.text("#repair-bulk"), "Swap all 2");
  assert.equal(await groupProgress(page, "Text blocks"), "3/5 done");
  assert.equal(await noticeText(page), "Swapped 3 occurrences. Use Cmd+Z to undo.");

  const undoAndSwapSequence = await page.host(() => {
    return window.figma.__harness.log
      .filter((entry) => entry.type === "commit-undo" || entry.type === "swap")
      .map((entry) => entry.type);
  });
  assert.deepEqual(undoAndSwapSequence, ["commit-undo", "swap", "swap", "swap", "commit-undo"]);
});

// #61
e2e("bulk swap continues past hand-fixed refusals and missing nodes, leaving failures focused for review", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "Cell 1");
  await chooseReplacementIfNone(page);

  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));

  await fixByHand(page, "Cell 1", "Table cell");
  await page.host(() => {
    window.figma.__harness.failNextSwap = "Simulated swap failure";
    return true;
  });

  await sleep(ARM_SETTLE_MS);
  await page.click("#repair-bulk");
  await waitForActive(page, "Cell 2");

  assert.equal(await noticeText(page), "1 swapped, 1 already healthy (skipped), 1 failed. Check the highlighted occurrence.");
  assert.equal(await isRowDone(page, "Cell 1"), true);
  assert.deepEqual(await rowBadges(page, "Cell 1"), []);
  assert.equal(await isRowDone(page, "Cell 2"), false);
  assert.deepEqual(await rowBadges(page, "Cell 3"), ["Repaired"]);
});

// #61
e2e("bulk swap freezes controls with live progress and ignores a late answer after leaving the workspace", async () => {
  const page = await openPanel("bulkSets");
  await scan(page);
  await clickRow(page, "Hero sm 1");
  await chooseReplacementIfNone(page);

  await page.host(() => {
    window.figma.__harness.holdLookupsOf("Hero sm 2");
    return true;
  });

  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await sleep(ARM_SETTLE_MS);
  await page.click("#repair-bulk");

  await page.waitFor(() => {
    const button = document.getElementById("repair-bulk");
    return Boolean(button) && button.textContent.trim() === "Applying 2 of 3…";
  }, { label: "progress label Applying 2 of 3…" });

  const disabledStates = await page.ui(() => ({
    rescan: document.getElementById("rescan").disabled,
    navPrev: document.getElementById("nav-previous").disabled,
    navNext: document.getElementById("nav-next").disabled,
    goTo: document.getElementById("go-to").disabled,
    toggleDoneAbsent: !document.getElementById("toggle-done"),
    firstRow: document.querySelector("[data-row-id]").disabled,
    firstVariant: document.querySelector("[data-variant-id]").disabled
  }));
  assert.deepEqual(disabledStates, {
    rescan: true,
    navPrev: true,
    navNext: true,
    goTo: true,
    toggleDoneAbsent: true,
    firstRow: true,
    firstVariant: true
  });

  await page.click("#back");
  await page.waitFor(() => Boolean(document.getElementById("start-scan")), { label: "Scan options" });

  await page.host(() => {
    window.figma.__harness.releaseLookups();
    return true;
  });
  await page.waitFor(() => window.figma.__harness.posted("repair-occurrences-result").length === 1, { inHost: true });
  await sleep(100);

  assert.equal(await page.ui(() => Boolean(document.getElementById("start-scan")) && !document.querySelector(".workspace")), true);
});

// #61
e2e("the bulk swap footer fits at the minimum 520x360 panel size without overflow", async () => {
  const page = await openPanel("bulkSets");
  await scan(page);
  await clickRow(page, "Hero sm 1");
  await page.host(() => window.figma.ui.resize(520, 360));
  await page.waitFor(() => window.innerWidth === 520, { label: "panel to resize to 520" });
  await sleep(100);

  const overflow = await page.ui(() => {
    const root = document.documentElement;
    return {
      sideways: root.scrollWidth - root.clientWidth,
      down: root.scrollHeight - root.clientHeight,
      bulkVisible: Boolean(document.getElementById("repair-bulk"))
    };
  });
  assert.deepEqual(overflow, { sideways: 0, down: 0, bulkVisible: true });
});

// #65
e2e("selected replacement variant renders a decoded preview image with dimensions and caches per componentId", async () => {
  const page = await openPanel("basic");
  await scan(page);

  await page.waitFor(() => {
    const img = document.querySelector("#variant-preview-slot .variant-preview-image");
    return Boolean(img) && img.complete && img.naturalWidth > 0;
  }, { label: "initial preselected variant preview image to decode" });

  const initialPreview = await page.ui(() => {
    const img = document.querySelector("#variant-preview-slot .variant-preview-image");
    const meta = document.querySelector("#variant-preview-slot .variant-preview-meta");
    return {
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      alt: img.alt,
      meta: meta ? meta.textContent.trim() : "",
      styleWidth: img.style.getPropertyValue("--preview-width")
    };
  });
  assert.equal(initialPreview.naturalWidth, 24);
  assert.equal(initialPreview.naturalHeight, 12);
  assert.match(initialPreview.alt, /^Preview of /);
  assert.equal(initialPreview.meta, "88 × 32");
  assert.equal(initialPreview.styleWidth, "88px");

  const firstExports = await page.host(() => window.figma.__harness.exports());
  assert.equal(firstExports.length, 1);
  assert.deepEqual(firstExports[0].settings, {
    format: "PNG",
    constraint: { type: "SCALE", value: 2 }
  });

  // Switch to another variant in Badge: exports once more, then switching back
  // reuses the cached blob URL without calling exportAsync again.
  const variantIds = await page.ui(() => Array.from(document.querySelectorAll("[data-variant-id]")).map((el) => el.dataset.variantId));
  const initialSelectedId = await page.ui(() => document.querySelector('[data-variant-id][aria-checked="true"]').dataset.variantId);
  const secondId = variantIds.find((id) => id !== initialSelectedId);
  assert.ok(secondId);

  await page.click(`[data-variant-id="${secondId}"]`);
  await page.waitFor(() => window.figma.__harness.exports().length === 2, { inHost: true });
  await page.waitFor(() => {
    const img = document.querySelector("#variant-preview-slot .variant-preview-image");
    return Boolean(img) && img.complete && img.naturalWidth > 0;
  });

  await page.click(`[data-variant-id="${initialSelectedId}"]`);
  await sleep(60);
  assert.equal(await page.host(() => window.figma.__harness.exports().length), 2, "cached preview reused on re-select");

  // Moving to Loose badge (same component set and same preselected variant)
  // also reuses the cached preview without exporting again.
  await clickRow(page, "Loose badge");
  await sleep(60);
  assert.equal(await page.host(() => window.figma.__harness.exports().length), 2, "cached preview reused across occurrences");
});

// #65
e2e("unpreselected rows prompt to choose a variant, repaired rows omit preview, and oversize variants clamp export to 800px", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await clickRow(page, "CTA");

  assert.equal(
    await page.text("#variant-preview-slot .variant-preview-empty"),
    "Choose a replacement variant above to preview it."
  );
  assert.equal(await page.ui(() => Boolean(document.querySelector("#variant-preview-slot .variant-preview-image"))), false);

  await page.host(() => {
    const ctaSet = window.figma.__harness.componentSet("CTA");
    ctaSet.children[0].width = 1440;
    ctaSet.children[0].height = 80;
    return true;
  });

  const firstCtaVariantId = await page.ui(() => document.querySelector("[data-variant-id]").dataset.variantId);
  await page.click(`[data-variant-id="${firstCtaVariantId}"]`);
  await page.waitFor(() => {
    const img = document.querySelector("#variant-preview-slot .variant-preview-image");
    return Boolean(img) && img.complete && img.naturalWidth > 0;
  }, { label: "oversize CTA variant preview" });

  assert.equal(await page.text("#variant-preview-slot .variant-preview-meta"), "1,440 × 80");
  const lastExport = await page.host(() => {
    const list = window.figma.__harness.exports();
    return list[list.length - 1];
  });
  assert.deepEqual(lastExport.settings, {
    format: "PNG",
    constraint: { type: "WIDTH", value: 800 }
  });

  // Repair CTA in one click, then inspect its repaired row: preview slot is omitted.
  await page.click("#repair");
  await page.waitFor(() => window.figma.__harness.posted("repair-result").length === 1, { inHost: true });
  await clickRow(page, "CTA");
  assert.equal(await page.ui(() => Boolean(document.getElementById("variant-preview-slot"))), false);
});

// #65
e2e("in-flight preview updates in place without disrupting armed swap, focus, or scroll, and export failures recover on retry", async () => {
  const page = await openPanel("basic");
  await scan(page);
  await page.waitFor(() => Boolean(document.querySelector("#variant-preview-slot .variant-preview-image")));

  await page.host(() => {
    window.figma.__harness.holdExportsOf("*");
    return true;
  });

  const unselectedId = await page.ui(() => {
    const candidates = Array.from(document.querySelectorAll("[data-variant-id]"));
    const next = candidates.find((el) => el.getAttribute("aria-checked") !== "true");
    return next ? next.dataset.variantId : null;
  });
  assert.ok(unselectedId);

  await page.click(`[data-variant-id="${unselectedId}"]`);
  await page.waitFor(() => Boolean(document.querySelector("#variant-preview-slot .variant-preview-skeleton")));

  await page.host(() => window.figma.ui.resize(800, 360));
  await page.waitFor(() => window.innerHeight === 360);
  await page.click("#repair-bulk");
  await page.waitFor(() => Boolean(document.getElementById("cancel-swap")));
  await page.ui(() => {
    document.querySelector(".details-body").scrollTop = 36;
    document.getElementById("cancel-swap").focus();
  });
  const scrollBefore = await page.ui(() => Math.round(document.querySelector(".details-body").scrollTop));

  await page.host(() => {
    window.figma.__harness.releaseExports();
    return true;
  });
  await page.waitFor(() => {
    const img = document.querySelector("#variant-preview-slot .variant-preview-image");
    return Boolean(img) && img.complete && img.naturalWidth > 0;
  }, { label: "deferred preview image to render in place" });

  const afterInPlaceUpdate = await page.ui(() => ({
    cancelStillArmed: Boolean(document.getElementById("cancel-swap")),
    activeElementId: document.activeElement ? document.activeElement.id : "",
    scrollAfter: Math.round(document.querySelector(".details-body").scrollTop)
  }));
  assert.deepEqual(afterInPlaceUpdate, {
    cancelStillArmed: true,
    activeElementId: "cancel-swap",
    scrollAfter: scrollBefore
  });

  await page.click("#cancel-swap");

  // Simulate an export failure on another occurrence, confirm swap stays usable,
  // and verify switching away and re-selecting retries cleanly.
  await clickRow(page, "Cell 1");
  await page.waitFor(() => Boolean(document.querySelector("#variant-preview-slot .variant-preview-image")));
  const cellVariantIds = await page.ui(() => Array.from(document.querySelectorAll("[data-variant-id]")).map((el) => el.dataset.variantId));
  const currentCellVariantId = await page.ui(() => document.querySelector('[data-variant-id][aria-checked="true"]').dataset.variantId);
  const altCellVariantId = cellVariantIds.find((id) => id !== currentCellVariantId);
  assert.ok(altCellVariantId);

  await page.host(() => {
    window.figma.__harness.failNextExport = "Simulated export failure";
    return true;
  });
  await page.click(`[data-variant-id="${altCellVariantId}"]`);
  await page.waitFor(() => {
    const empty = document.querySelector("#variant-preview-slot .variant-preview-empty");
    return Boolean(empty) && empty.textContent.includes("Preview unavailable");
  });
  assert.equal(await page.ui(() => document.getElementById("repair").disabled), false);

  await page.click(`[data-variant-id="${currentCellVariantId}"]`);
  await page.waitFor(() => Boolean(document.querySelector("#variant-preview-slot .variant-preview-image")));
  await page.click(`[data-variant-id="${altCellVariantId}"]`);
  await page.waitFor(() => {
    const img = document.querySelector("#variant-preview-slot .variant-preview-image");
    return Boolean(img) && img.complete && img.naturalWidth > 0;
  }, { label: "retried preview image after transient export failure" });
});
