// Unit tests for the panel's pure logic. They load the `panel-logic` script
// block out of ui.html, so they exercise the code the panel actually runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const PanelLogic = loadPanelLogic();

function loadPanelLogic() {
  const uiSource = fs.readFileSync(path.join(__dirname, "../ui.html"), "utf8");
  const match = uiSource.match(/<script id="panel-logic">([\s\S]*?)<\/script>/);
  assert.ok(match, "ui.html has a panel-logic script block");
  const context = vm.createContext({});
  vm.runInContext(`${match[1]}\n;this.PanelLogic = PanelLogic;`, context);
  return context.PanelLogic;
}

// Values built inside the vm context have their own prototypes; compare them
// by content.
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function finding(id, componentSetName) {
  return { id, componentSet: { name: componentSetName || "Button" } };
}

test("next and previous step to the nearest occurrence not marked done, wrapping around", () => {
  const findings = [finding("a"), finding("b"), finding("c")];
  const done = { a: true };

  assert.equal(PanelLogic.stepToUnresolved(findings, done, "a", "next"), "b");
  assert.equal(PanelLogic.stepToUnresolved(findings, done, "b", "previous"), "c");
  assert.equal(PanelLogic.stepToUnresolved(findings, done, "c", "next"), "b");
});

test("stepping stays on the active occurrence when it is the only unresolved one", () => {
  const findings = [finding("a"), finding("b")];

  assert.equal(PanelLogic.stepToUnresolved(findings, { a: true }, "b", "next"), "b");
});

test("stepping has nowhere to go when every occurrence is done or the list is empty", () => {
  const findings = [finding("a"), finding("b")];

  assert.equal(PanelLogic.stepToUnresolved(findings, { a: true, b: true }, "a", "next"), null);
  assert.equal(PanelLogic.stepToUnresolved([], {}, null, "next"), null);
});

test("after a repair the queue advances to the next unresolved occurrence, never the repaired one", () => {
  const findings = [finding("a"), finding("b"), finding("c")];

  assert.equal(PanelLogic.nextUnresolvedAfter(findings, { b: true }, "a"), "c");
  assert.equal(PanelLogic.nextUnresolvedAfter(findings, {}, "c"), "a");
  assert.equal(PanelLogic.nextUnresolvedAfter(findings, { b: true, c: true }, "a"), null);
});

test("an occurrence marked done that a scan finds again is flagged still detected", () => {
  assert.equal(PanelLogic.withStillDetected(finding("a"), { a: true }).stillDetected, true);
  assert.equal(PanelLogic.withStillDetected(finding("b"), { a: true }).stillDetected, false);
});

test("findings group by component set in list order with a done count per group", () => {
  const groups = PanelLogic.groupFindings(
    [finding("a", "Badge"), finding("b", "Badge"), finding("c", "CTA")],
    { b: true }
  );

  assert.deepEqual(plain(groups.map((group) => [group.name, group.items.length, group.doneCount])), [
    ["Badge", 2, 1],
    ["CTA", 1, 0]
  ]);
});

test("the exclusion summary leaves out healthy instances and missing variants, and counts each reason", () => {
  const summary = PanelLogic.summarizeExclusions([
    { classification: "healthy-or-nonvariant-instance", reason: "Healthy." },
    { classification: "missing-variant", reason: "Listed in the queue." },
    { classification: "unknown", reason: "No set." },
    { classification: "unknown", reason: "No set." },
    { classification: "missing-main-component", reason: "No main." }
  ]);

  assert.deepEqual(plain(summary), { count: 3, reasons: [["No set.", 2], ["No main.", 1]] });
});

test("when a scan finishes, the occurrence the user was on stays active if it is still listed", () => {
  const findings = [finding("a"), finding("b"), finding("c")];

  assert.equal(PanelLogic.chooseActiveAfterScan(findings, {}, "b"), "b");
  assert.equal(PanelLogic.chooseActiveAfterScan(findings, { b: true }, "b"), "b");
});

test("otherwise the first occurrence not marked done becomes active, in list order", () => {
  const findings = [finding("a"), finding("b"), finding("c")];

  assert.equal(PanelLogic.chooseActiveAfterScan(findings, {}, null), "a");
  assert.equal(PanelLogic.chooseActiveAfterScan(findings, { a: true }, "gone"), "b");
});

test("with everything done the first occurrence is active, and an empty list has none", () => {
  const findings = [finding("a"), finding("b")];

  assert.equal(PanelLogic.chooseActiveAfterScan(findings, { a: true, b: true }, null), "a");
  assert.equal(PanelLogic.chooseActiveAfterScan([], {}, "a"), null);
});

test("counts are written with a thousands separator", () => {
  assert.equal(PanelLogic.formatCount(1687), "1,687");
  assert.equal(PanelLogic.formatCount(45), "45");
  assert.equal(PanelLogic.formatCount(1234567), "1,234,567");
});

test("only values under a property the current variants have can count toward a match", () => {
  const comparable = PanelLogic.comparableProperties(
    { Style: "Ghost", "Unknown dimension 2": "Large" },
    [{ variantProperties: { Style: "Primary" } }, { variantProperties: { Style: "Secondary" } }]
  );

  assert.deepEqual(plain(comparable), { Style: "Ghost" });
});

test("an occurrence directly on a page has no parent to name besides the page", () => {
  assert.equal(PanelLogic.parentLabel({ pageId: "1:1", parentContext: { id: "1:1", name: "WIP", type: "PAGE" } }), "");
  assert.equal(PanelLogic.parentLabel({ pageId: "1:1", parentContext: { id: "2:2", name: "Card", type: "FRAME" } }), "Card");
  assert.equal(PanelLogic.parentLabel({ pageId: "1:1", parentContext: null }), "");
});

test("a background check resolves an occurrence only when the layer is healthy or gone", () => {
  const verdict = (payload) => PanelLogic.checkVerdict(payload);

  assert.equal(verdict({ ok: true, present: false }), "resolved");
  assert.equal(verdict({ ok: true, present: true, classification: "healthy-or-nonvariant-instance" }), "resolved");
  // Detached, or otherwise no longer an instance: the occurrence is gone.
  assert.equal(verdict({ ok: true, present: true, classification: "not-instance" }), "resolved");
  assert.equal(verdict({ ok: true, present: true, stillMissingVariant: true, classification: "missing-variant" }), "still-missing");
  assert.equal(verdict({ ok: true, present: true, classification: "unknown" }), "broken");
  assert.equal(verdict({ ok: true, present: true, classification: "missing-main-component" }), "broken");
  assert.equal(verdict({ ok: false, error: "Boom" }), "error");
});
