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

test("the status line counts repairs once there are any, and keeps saying when a scan was canceled", () => {
  assert.equal(PanelLogic.queueStatus(6, 0, false), "6 missing variants");
  assert.equal(PanelLogic.queueStatus(1, 0, false), "1 missing variant");
  assert.equal(PanelLogic.queueStatus(6, 2, false), "2 of 6 missing variants repaired");
  assert.equal(PanelLogic.queueStatus(1, 1, false), "1 of 1 missing variant repaired");
  assert.equal(PanelLogic.queueStatus(1687, 0, false), "1,687 missing variants");
  assert.equal(PanelLogic.queueStatus(5, 0, true), "Scan canceled. 5 missing variants found so far.");
  assert.equal(PanelLogic.queueStatus(5, 2, true), "Scan canceled. 5 missing variants found so far, 2 repaired.");
});

function sibling(id) {
  return { id, name: id, variantProperties: {} };
}

function tierIds(tiers) {
  return { top: plain(tiers.top).map((variant) => variant.id), rest: plain(tiers.rest).map((variant) => variant.id), folded: tiers.folded };
}

test("replacement candidates are tiered by match: the best first, the rest after, in set order", () => {
  const siblings = [sibling("a"), sibling("b"), sibling("c"), sibling("d")];
  const tiers = PanelLogic.tierCandidates(siblings, { a: 1, b: 2, c: 0, d: 2 }, "b");

  assert.deepEqual(tierIds(tiers), { top: ["b", "d"], rest: ["a", "c"], folded: false });
  assert.deepEqual(siblings.map((variant) => variant.id), ["a", "b", "c", "d"], "the list it was given is left alone");
});

test("the suggested candidate leads its tier even when the set lists it later", () => {
  // The main thread breaks ties by the set's default variant, which need not
  // be the first one in the set.
  const tiers = PanelLogic.tierCandidates([sibling("a"), sibling("b"), sibling("c")], { a: 2, b: 2, c: 1 }, "b");

  assert.deepEqual(tierIds(tiers), { top: ["b", "a"], rest: ["c"], folded: false });
});

test("when nothing matches there are no tiers: every candidate, in set order, none folded", () => {
  const many = ["a", "b", "c", "d", "e", "f", "g", "h"].map(sibling);

  assert.deepEqual(tierIds(PanelLogic.tierCandidates(many, {}, null)), { top: ["a", "b", "c", "d", "e", "f", "g", "h"], rest: [], folded: false });
  assert.deepEqual(tierIds(PanelLogic.tierCandidates(many, { a: 0, b: 0 }, null)).rest, []);
});

test("a long list folds its lower tier away; a short one shows everything", () => {
  const seven = ["a", "b", "c", "d", "e", "f", "g"].map(sibling);
  const six = seven.slice(0, 6);

  assert.equal(PanelLogic.tierCandidates(seven, { a: 2, b: 1 }, "a").folded, true);
  assert.equal(PanelLogic.tierCandidates(six, { a: 2, b: 1 }, "a").folded, false);
  // Nothing below the best tier: there is nothing to fold.
  assert.equal(PanelLogic.tierCandidates(seven, { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 }, "a").folded, false);
});

test("the lower tier is ordered by match too, and a candidate with no score counts as zero", () => {
  const tiers = PanelLogic.tierCandidates([sibling("a"), sibling("b"), sibling("c"), sibling("d")], { a: 0, b: 3, d: 1 }, "b");

  assert.deepEqual(tierIds(tiers), { top: ["b"], rest: ["d", "a", "c"], folded: false });
});

test("an occurrence with no sibling variants has empty tiers", () => {
  assert.deepEqual(tierIds(PanelLogic.tierCandidates([], {}, null)), { top: [], rest: [], folded: false });
  assert.deepEqual(tierIds(PanelLogic.tierCandidates(undefined, undefined, null)), { top: [], rest: [], folded: false });
});

function bulkFinding(id, setName, rawOrphanName, chips) {
  return {
    id,
    name: id,
    rawOrphanName,
    componentSet: { id: `set:${setName}`, name: setName },
    missingVariantChips: chips,
    siblingVariants: [
      { id: "v1", name: "Size=sm, Mode=Desktop" },
      { id: "v2", name: "Size=md, Mode=Desktop" }
    ]
  };
}

test("bulkSwapSignature and bulkSwapSet isolate matching broken occurrences and skip done rows", () => {
  const a1 = bulkFinding("a1", "Brand Heading", "Brand Heading/sm/Desktop", [
    { name: "Type", value: "Heading", status: "missing-value" },
    { name: "Size", value: "sm", status: "ok" }
  ]);
  const a2 = bulkFinding("a2", "Brand Heading", "Brand Heading/sm/Desktop", [
    { name: "Type", value: "Heading", status: "missing-value" },
    { name: "Size", value: "sm", status: "ok" }
  ]);
  const b1 = bulkFinding("b1", "Brand Heading", "Brand Heading/md/Desktop", [
    { name: "Type", value: "Heading", status: "missing-value" },
    { name: "Size", value: "md", status: "ok" }
  ]);
  const findings = [a1, a2, b1];

  assert.equal(PanelLogic.bulkSwapSignature(a1), PanelLogic.bulkSwapSignature(a2));
  assert.notEqual(PanelLogic.bulkSwapSignature(a1), PanelLogic.bulkSwapSignature(b1));
  assert.deepEqual(PanelLogic.bulkSwapSet(findings, {}, a1).map((f) => f.id), ["a1", "a2"]);
  assert.deepEqual(PanelLogic.bulkSwapSet(findings, { a1: true }, a1).map((f) => f.id), ["a2"]);
  assert.deepEqual(PanelLogic.bulkSwapSet(findings, { a1: true, a2: true }, a1), []);
});

test("distinguishingRowChips shows differing properties (even surviving ones) only when 2+ bulk sets exist", () => {
  const sm1 = bulkFinding("sm1", "Text", "Text/Brand/sm", [
    { name: "Type", value: "Brand", status: "missing-value" },
    { name: "Size", value: "sm", status: "ok" }
  ]);
  const sm2 = bulkFinding("sm2", "Text", "Text/Brand/sm", [
    { name: "Type", value: "Brand", status: "missing-value" },
    { name: "Size", value: "sm", status: "ok" }
  ]);
  const md1 = bulkFinding("md1", "Text", "Text/Brand/md", [
    { name: "Type", value: "Brand", status: "missing-value" },
    { name: "Size", value: "md", status: "ok" }
  ]);

  assert.equal(PanelLogic.distinguishingRowChips(sm1, [sm1, sm2]), null);
  assert.deepEqual(
    plain(PanelLogic.distinguishingRowChips(sm1, [sm1, sm2, md1])).map((c) => `${c.name}=${c.value}:${c.status}`),
    ["Size=sm:ok"]
  );
  assert.deepEqual(
    plain(PanelLogic.distinguishingRowChips(md1, [sm1, sm2, md1])).map((c) => `${c.name}=${c.value}:${c.status}`),
    ["Size=md:ok"]
  );
});

test("applyBulkRepairResults keeps repaired rows, ticks off healthy refusals, and queues errors for review", () => {
  const findings = [
    bulkFinding("n1", "Badge", "Badge/sm/Pill", []),
    bulkFinding("n2", "Badge", "Badge/sm/Pill", []),
    bulkFinding("n3", "Badge", "Badge/sm/Pill", []),
    bulkFinding("n4", "Badge", "Badge/sm/Pill", [])
  ];
  findings[1].stillDetected = true;

  const outcome = PanelLogic.applyBulkRepairResults(
    findings,
    { repairedById: {}, doneById: {}, checkDoneById: {}, keepNotDoneById: {} },
    [
      { nodeId: "n1", ok: true, stillMissingVariant: false, unverified: false },
      { nodeId: "n2", ok: false, refused: true, classification: "healthy-or-nonvariant-instance" },
      { nodeId: "n3", ok: true, stillMissingVariant: true, unverified: false },
      { nodeId: "n4", ok: false, error: "Deleted" }
    ],
    "v1"
  );

  assert.deepEqual(plain(outcome.repairedById), { n1: { variantName: "Size=sm, Mode=Desktop" } });
  assert.equal(outcome.doneById.n1, true);
  assert.equal(outcome.doneById.n2, true);
  assert.equal(outcome.checkDoneById.n2, true);
  assert.equal(outcome.findings[1].stillDetected, false);
  assert.equal(outcome.doneById.n3, undefined);
  assert.equal(outcome.doneById.n4, undefined);
  assert.deepEqual(plain(outcome.reviewIds), ["n3", "n4"]);
  assert.deepEqual(plain(outcome.counts), {
    resolvedCount: 1,
    refusedHealthyCount: 1,
    stillMissingCount: 1,
    unverifiedCount: 0,
    errorCount: 1
  });
});
