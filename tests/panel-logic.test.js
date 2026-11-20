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

test("an occurrence is repaired, fixed on canvas, skipped, or open, in that order of precedence", () => {
  const maps = {
    repairedById: { a: { variantName: "Size=sm" } },
    checkDoneById: { a: true, b: true },
    doneById: { a: true, b: true, c: true }
  };

  assert.equal(PanelLogic.statusOf("a", maps), "repaired");
  assert.equal(PanelLogic.statusOf("b", maps), "fixed");
  assert.equal(PanelLogic.statusOf("c", maps), "skipped");
  assert.equal(PanelLogic.statusOf("d", maps), "open");
});

test("findings group by component set in list order", () => {
  const groups = PanelLogic.groupFindings([finding("a", "Badge"), finding("b", "Badge"), finding("c", "CTA")]);

  assert.deepEqual(plain(groups.map((group) => [group.name, group.items.length])), [
    ["Badge", 2],
    ["CTA", 1]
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

  assert.deepEqual(plain(summary.reasons.map((reason) => [reason.reason, reason.count])), [["No set.", 2], ["No main.", 1]]);
  assert.equal(summary.count, 3);
});

// #90: the excluded footer lists the instances under each reason.
test("each excluded reason lists its instances by the component they last pointed at, in document order", () => {
  const excluded = (id, reason, componentName, pageOrder, documentOrder) => ({
    id,
    classification: reason === "No set." ? "unknown" : "missing-main-component",
    reason,
    componentName,
    pageOrder,
    documentOrder
  });
  const summary = PanelLogic.summarizeExclusions([
    excluded("icon-on-page-2", "No main.", "Icon", 1, 0),
    excluded("icon-late", "No main.", "Icon", 0, 5),
    excluded("nameless", "No main.", null, 0, 1),
    excluded("avatar", "No main.", "Avatar", 0, 2),
    excluded("icon-early", "No main.", "Icon", 0, 3),
    excluded("chip", "No set.", "Chip/sm", 0, 4),
    { id: "healthy", classification: "healthy-or-nonvariant-instance", reason: "Healthy." }
  ]);

  // Components by name, with an instance whose component could not be named
  // last. Inside each, page order and then document order.
  assert.deepEqual(plain(summary.reasons.map((reason) => [reason.reason, reason.count, reason.groups.map((group) => [group.name, group.items.map((item) => item.id)])])), [
    ["No main.", 5, [["Avatar", ["avatar"]], ["Icon", ["icon-early", "icon-late", "icon-on-page-2"]], [null, ["nameless"]]]],
    ["No set.", 1, [["Chip/sm", ["chip"]]]]
  ]);
  // A group's key is its reason and its name, so the same component under
  // two reasons is two groups.
  const keys = summary.reasons.flatMap((reason) => reason.groups.map((group) => group.key));
  assert.equal(new Set(keys).size, keys.length);
});

test("an excluded instance's path runs from its page to the layer that holds it", () => {
  const crumbs = (...parts) => parts.map(([id, name, type]) => ({ id, name, type }));
  assert.equal(PanelLogic.excludedPath({
    pageId: "p",
    breadcrumb: crumbs(["d", "Document", "DOCUMENT"], ["p", "WIP", "PAGE"], ["f", "Card", "FRAME"], ["g", "Row", "GROUP"], ["i", "Lost icon", "INSTANCE"])
  }), "WIP / Card / Row");
  assert.equal(PanelLogic.excludedPath({
    pageId: "p",
    pageName: "WIP",
    breadcrumb: crumbs(["d", "Document", "DOCUMENT"], ["p", "WIP", "PAGE"], ["i", "Loose", "INSTANCE"])
  }), "WIP");
  // Without a trail, the page alone.
  assert.equal(PanelLogic.excludedPath({ pageName: "Archive" }), "Archive");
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

test("the status line counts down what remains, names skips apart, and keeps saying when a scan was canceled", () => {
  const status = (total, remaining, skipped, partial) => PanelLogic.queueStatus({ total, remaining, skipped }, partial);

  assert.equal(status(6, 6, 0, false), "6 missing variants");
  assert.equal(status(1, 1, 0, false), "1 missing variant");
  assert.equal(status(1687, 1687, 0, false), "1,687 missing variants");
  assert.equal(status(7, 4, 0, false), "4 of 7 remaining");
  assert.equal(status(7, 3, 1, false), "3 of 7 remaining, 1 skipped");
  assert.equal(status(7, 0, 0, false), "0 of 7 remaining");
  assert.equal(status(7, 0, 3, false), "0 of 7 remaining, 3 skipped");
  assert.equal(status(5, 5, 0, true), "Scan canceled. 5 missing variants found so far.");
  assert.equal(status(7, 4, 0, true), "Scan canceled. 7 missing variants found so far, 4 remaining.");
  assert.equal(status(7, 3, 1, true), "Scan canceled. 7 missing variants found so far, 3 remaining, 1 skipped.");
});

test("statuses are counted into what remains and what was skipped", () => {
  const items = [finding("a"), finding("b"), finding("c"), finding("d")];
  const maps = { repairedById: { a: {} }, checkDoneById: { b: true }, doneById: { a: true, b: true, c: true } };

  assert.deepEqual(plain(PanelLogic.countStatuses(items, maps)), { total: 4, remaining: 1, skipped: 1 });
});

test("a header shows the number remaining, then a check, and never lets skips read as finished", () => {
  assert.deepEqual(plain(PanelLogic.headerCount({ total: 3, remaining: 3, skipped: 0 })), { kind: "remaining", text: "3", spoken: "3 remaining" });
  assert.deepEqual(plain(PanelLogic.headerCount({ total: 3, remaining: 2, skipped: 1 })), { kind: "remaining", text: "2", spoken: "2 remaining" });
  assert.deepEqual(plain(PanelLogic.headerCount({ total: 3, remaining: 0, skipped: 0 })), { kind: "check", text: "", spoken: "None remaining" });
  assert.deepEqual(plain(PanelLogic.headerCount({ total: 3, remaining: 0, skipped: 1 })), { kind: "skipped", text: "1 skipped", spoken: "1 skipped" });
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

test("applyBulkRepairResults keeps repaired rows, marks healthy refusals fixed, and queues errors for review", () => {
  const findings = [
    bulkFinding("n1", "Badge", "Badge/sm/Pill", []),
    bulkFinding("n2", "Badge", "Badge/sm/Pill", []),
    bulkFinding("n3", "Badge", "Badge/sm/Pill", []),
    bulkFinding("n4", "Badge", "Badge/sm/Pill", [])
  ];

  const outcome = PanelLogic.applyBulkRepairResults(
    findings,
    { repairedById: {}, doneById: {}, checkDoneById: {} },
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

// The redesign's seven-occurrence example: one component set, two bulk swap
// sets that sit interleaved in the document.
function textBlock(id, size, extra) {
  return Object.assign({
    id,
    name: "Text blocks",
    pageId: "page",
    pageName: "Advisor Central",
    parentContext: { id: "frame", name: "Body", type: "FRAME" },
    rawOrphanName: `Type=Brand Heading, Size=${size}, Breakpoint=Desktop`,
    componentSet: { id: "set:text", name: "Text blocks" },
    missingVariantChips: [
      { name: "Type", value: "Brand Heading", status: "missing-value" },
      { name: "Size", value: size, status: "ok" },
      { name: "Breakpoint", value: "Desktop", status: "ok" }
    ],
    siblingVariants: [
      { id: "v1", name: "Type=Heading, Size=sm, Breakpoint=Desktop", variantProperties: { Type: "Heading", Size: "sm", Breakpoint: "Desktop" } },
      { id: "v2", name: "Type=Heading, Size=md, Breakpoint=Mobile", variantProperties: { Type: "Heading", Size: "md", Breakpoint: "Mobile" } }
    ]
  }, extra || {});
}

function interleaved() {
  return [
    textBlock("1", "sm"),
    textBlock("2", "md"),
    textBlock("3", "md"),
    textBlock("4", "sm"),
    textBlock("5", "sm"),
    textBlock("6", "md"),
    textBlock("7", "md")
  ];
}

test("a component set with two or more bulk swap sets is subgrouped by set, in the order each first appears", () => {
  const subgroups = PanelLogic.subgroupsOf("Text blocks", interleaved());

  assert.deepEqual(plain(subgroups.map((subgroup) => [subgroup.kind, subgroup.label, subgroup.items.map((item) => item.id)])), [
    ["bulk", "sm", ["1", "4", "5"]],
    ["bulk", "md", ["2", "3", "6", "7"]]
  ]);
  assert.equal(subgroups[0].title, "Type=Brand Heading, Size=sm, Breakpoint=Desktop");
});

test("a component set with one bulk swap set is not subgrouped until it passes 40 rows, and then by frame", () => {
  const few = [textBlock("1", "sm"), textBlock("2", "sm")];
  assert.equal(PanelLogic.subgroupsOf("Text blocks", few), null);

  const many = [];
  for (let index = 0; index < 41; index += 1) {
    const frame = index < 30 ? "Body" : "Footer";
    many.push(textBlock(String(index), "sm", { parentContext: { id: frame, name: frame, type: "FRAME" } }));
  }
  const subgroups = PanelLogic.subgroupsOf("Text blocks", many);
  assert.deepEqual(plain(subgroups.map((subgroup) => [subgroup.kind, subgroup.label, subgroup.items.length])), [
    ["frame", "Body", 30],
    ["frame", "Footer", 11]
  ]);
});

test("displayed order walks each component set subgroup by subgroup, and is stable", () => {
  const findings = interleaved().concat([Object.assign(finding("b1", "Badge"), { missingVariantChips: [] })]);
  const ordered = PanelLogic.displayOrder(findings);

  assert.deepEqual(plain(ordered.map((item) => item.id)), ["1", "4", "5", "2", "3", "6", "7", "b1"]);
  assert.deepEqual(plain(PanelLogic.displayOrder(ordered).map((item) => item.id)), ["1", "4", "5", "2", "3", "6", "7", "b1"]);
});

test("a subgroup label names the property when the bare value would be ambiguous", () => {
  const chips = (state, size) => [
    { name: "Disabled", value: state, status: "missing-value" },
    { name: "Size", value: size, status: "ok" }
  ];
  const booleans = [
    textBlock("1", "sm", { missingVariantChips: chips("true", "sm"), rawOrphanName: "Disabled=true, Size=sm" }),
    textBlock("2", "sm", { missingVariantChips: chips("false", "sm"), rawOrphanName: "Disabled=false, Size=sm" })
  ];
  assert.deepEqual(plain(PanelLogic.subgroupsOf("Text blocks", booleans).map((subgroup) => subgroup.label)), ["Disabled=true", "Disabled=false"]);

  // "Desktop" is also a value of Breakpoint in this set, so a Layout of
  // Desktop has to say which property it means.
  const shared = [
    textBlock("1", "sm", { missingVariantChips: [{ name: "Layout", value: "Desktop", status: "missing-value" }], rawOrphanName: "Layout=Desktop" }),
    textBlock("2", "sm", { missingVariantChips: [{ name: "Layout", value: "Wide", status: "missing-value" }], rawOrphanName: "Layout=Wide" })
  ];
  assert.deepEqual(plain(PanelLogic.subgroupsOf("Text blocks", shared).map((subgroup) => subgroup.label)), ["Layout=Desktop", "Wide"]);
});

test("bulk swap sets that would read the same, or have no readable values, are labelled with their raw names", () => {
  const sameValues = [
    textBlock("1", "sm", { missingVariantChips: [{ name: "Size", value: "sm", status: "missing-value" }], rawOrphanName: "Size=sm" }),
    textBlock("2", "sm", { missingVariantChips: [{ name: "Size", value: "sm", status: "ok" }], rawOrphanName: "Size=sm, old" })
  ];
  assert.deepEqual(plain(PanelLogic.subgroupsOf("Text blocks", sameValues).map((subgroup) => subgroup.label)), ["Size=sm", "Size=sm, old"]);

  const unreadable = [
    textBlock("1", "sm", { missingVariantChips: [], rawOrphanName: "Old heading" }),
    textBlock("2", "sm", { missingVariantChips: [], rawOrphanName: "Older heading" })
  ];
  assert.deepEqual(plain(PanelLogic.subgroupsOf("Text blocks", unreadable).map((subgroup) => [subgroup.label, subgroup.title])), [
    ["Old heading", "Old heading"],
    ["Older heading", "Older heading"]
  ]);
});

test("a row shows its layer name, renamed or not, and its place only when that is not written above it", () => {
  const unrenamed = textBlock("1", "sm");
  const renamed = textBlock("2", "sm", { name: "Hero Subhead" });

  assert.equal(PanelLogic.placeLabel(unrenamed), "Advisor Central / Body");
  // A layer still named after its set repeats the header, and is shown
  // anyway: a row that is a bare number reads as if something were missing.
  assert.deepEqual(plain(PanelLogic.rowLabel(unrenamed, true)), { title: "Text blocks", meta: "" });
  assert.deepEqual(plain(PanelLogic.rowLabel(unrenamed, false)), { title: "Text blocks", meta: "Advisor Central / Body" });
  assert.deepEqual(plain(PanelLogic.rowLabel(renamed, true)), { title: "Hero Subhead", meta: "" });
  assert.deepEqual(plain(PanelLogic.rowLabel(renamed, false)), { title: "Hero Subhead", meta: "Advisor Central / Body" });
});

test("every row has a spoken name that starts with its number", () => {
  assert.equal(PanelLogic.rowSpokenName(3, "Text blocks", "open"), "Occurrence 3, Text blocks");
  assert.equal(PanelLogic.rowSpokenName(3, "Hero Subhead", "open"), "Occurrence 3, Hero Subhead");
  assert.equal(PanelLogic.rowSpokenName(2, "Text blocks", "skipped"), "Occurrence 2, Text blocks, Skipped");
  assert.equal(PanelLogic.rowSpokenName(1, "Hero", "fixed"), "Occurrence 1, Hero, Fixed on canvas");
  assert.equal(PanelLogic.rowSpokenName(1, "", "repaired"), "Occurrence 1, Repaired", "a layer with no name still has its number");
});

test("the toolbar's sub-path is the frames between the page and the nearest frame, and nothing when there are none", () => {
  const crumb = (names) => names.map((name, index) => ({ id: name, name, type: index === 0 ? "DOCUMENT" : index === 1 ? "PAGE" : "FRAME" }));
  const shallow = textBlock("1", "sm", {
    pageId: "Advisor Central",
    parentContext: { id: "Body", name: "Body", type: "FRAME" },
    breadcrumb: crumb(["Document", "Advisor Central", "Body", "1"])
  });
  assert.deepEqual(plain(PanelLogic.subPath(shallow)), { text: "", trail: "Advisor Central / Body" });

  const deep = textBlock("1", "sm", {
    pageId: "Advisor Central",
    parentContext: { id: "Body", name: "Body", type: "FRAME" },
    breadcrumb: crumb(["Document", "Advisor Central", "Hero Card", "Intro Wrapper", "Body", "1"])
  });
  assert.deepEqual(plain(PanelLogic.subPath(deep)), { text: "Hero Card / Intro Wrapper", trail: "Advisor Central / Hero Card / Intro Wrapper / Body" });

  assert.deepEqual(plain(PanelLogic.subPath(textBlock("1", "sm"))), { text: "", trail: "" });
});
