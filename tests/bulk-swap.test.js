const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Stub the Figma runtime before loading code.js so the message handler is
// installed and the bulk repair contract can be driven end to end.
const posted = [];
const nodesById = {};
global.figma = {
  showUI() {},
  ui: {
    onmessage: null,
    postMessage(message) {
      posted.push(message);
    }
  },
  getNodeByIdAsync: async (id) => nodesById[id] || null
};
global.__html__ = "";

const {
  runBulkRepair,
  summarizeRepairResults
} = require("../code.js");

const uiSource = fs.readFileSync(path.join(__dirname, "../ui.html"), "utf8");
const ui = loadUiFunctions(["bulkSwapSignature", "bulkSwapSet", "applyBulkRepairResults"]);

test("bulk swap signature matches only the same component set and the same missing variant", () => {
  const base = finding("a", "Badge", { Size: "sm", Type: "Pill" }, "Badge/sm/Pill");
  const sameInDifferentOrder = finding("b", "Badge", { Type: "Pill", Size: "sm" }, "Badge/sm/Pill");
  const otherSet = finding("c", "Chip", { Size: "sm", Type: "Pill" }, "Chip/sm/Pill");
  const otherValue = finding("d", "Badge", { Size: "md", Type: "Pill" }, "Badge/md/Pill");
  const otherOrphan = finding("e", "Badge", { Size: "sm", Type: "Pill" }, "Badge/sm/Pill/Extra");

  assert.equal(ui.bulkSwapSignature(sameInDifferentOrder), ui.bulkSwapSignature(base));
  assert.notEqual(ui.bulkSwapSignature(otherSet), ui.bulkSwapSignature(base));
  assert.notEqual(ui.bulkSwapSignature(otherValue), ui.bulkSwapSignature(base));
  assert.notEqual(ui.bulkSwapSignature(otherOrphan), ui.bulkSwapSignature(base));
});

test("bulk swap set keeps unresolved matches in findings order and drops done, other-set, and other-signature items", () => {
  const findings = [
    finding("done-match", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("other-set", "Chip", { Size: "sm" }, "Chip/sm"),
    finding("match-1", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("other-value", "Badge", { Size: "md" }, "Badge/md"),
    finding("match-2", "Badge", { Size: "sm" }, "Badge/sm")
  ];
  const doneById = { "done-match": true, "other-value": false };

  const set = ui.bulkSwapSet(findings, doneById, findings[2]);

  assert.deepEqual(set.map((item) => item.id), ["match-1", "match-2"]);
});

test("bulk swap set excludes the active occurrence itself once it is done", () => {
  const findings = [
    finding("a", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("b", "Badge", { Size: "sm" }, "Badge/sm")
  ];

  assert.deepEqual(ui.bulkSwapSet(findings, { a: true }, findings[0]).map((item) => item.id), ["b"]);
  assert.deepEqual(ui.bulkSwapSet(findings, {}, null), []);
});

test("bulk swap set is a singleton when no other unresolved occurrence shares the signature", () => {
  const findings = [
    finding("a", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("b", "Badge", { Size: "md" }, "Badge/md")
  ];

  assert.equal(ui.bulkSwapSet(findings, {}, findings[0]).length, 1);
});

test("bulk result handling marks and removes only resolved occurrences and leaves failures unresolved", () => {
  const findings = [
    finding("resolved", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("still-missing", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("errored", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("untouched-done", "Badge", { Size: "sm" }, "Badge/sm"),
    finding("untouched-open", "Chip", { Size: "sm" }, "Chip/sm")
  ];
  const doneById = { "untouched-done": true };

  const outcome = ui.applyBulkRepairResults(findings, doneById, [
    { nodeId: "resolved", ok: true, stillMissingVariant: false },
    { nodeId: "still-missing", ok: true, stillMissingVariant: true },
    { nodeId: "errored", ok: false, stillMissingVariant: false, error: "Target node is no longer an instance." }
  ]);

  assert.deepEqual(outcome.findings.map((item) => item.id), ["still-missing", "errored", "untouched-done", "untouched-open"]);
  assert.deepEqual(Array.from(outcome.resolvedIds), ["resolved"]);
  assert.deepEqual(Array.from(outcome.reviewIds), ["still-missing", "errored"]);
  assert.equal(doneById.resolved, true);
  assert.equal(Boolean(doneById["still-missing"]), false);
  assert.equal(Boolean(doneById.errored), false);
  assert.equal(doneById["untouched-done"], true);
  assert.equal(Boolean(doneById["untouched-open"]), false);
});

test("bulk repair attempts every target independently and continues through failures", async () => {
  const swapped = [];
  const progress = [];
  const component = { id: "variant", type: "COMPONENT" };
  const nodes = {
    ok: instance("ok", swapped),
    "swap-throws": instance("swap-throws", swapped, new Error("Cannot swap a locked instance.")),
    "still-missing": instance("still-missing", swapped),
    "not-instance": { id: "not-instance", type: "FRAME" }
  };

  const results = await runBulkRepair(["ok", "gone", "swap-throws", "still-missing", "not-instance"], component, {
    getNode: async (id) => nodes[id] || null,
    classify: async (node) => ({
      classification: node.id === "still-missing" ? "missing-variant" : "healthy-or-nonvariant-instance",
      repairable: node.id === "still-missing"
    }),
    onProgress: (update) => progress.push(update),
    yieldToUi: async () => {}
  });

  assert.deepEqual(results.map((result) => [result.nodeId, result.ok, result.stillMissingVariant]), [
    ["ok", true, false],
    ["gone", false, false],
    ["swap-throws", false, false],
    ["still-missing", true, true],
    ["not-instance", false, false]
  ]);
  assert.equal(results[1].error, "Target node is no longer an instance.");
  assert.equal(results[2].error, "Cannot swap a locked instance.");
  assert.equal(results[4].error, "Target node is no longer an instance.");
  // The throwing node was attempted (see progress) but never swapped.
  assert.deepEqual(swapped, ["ok", "still-missing"]);
  assert.deepEqual(progress.map((update) => [update.current, update.total, update.nodeId]), [
    [1, 5, "ok"],
    [2, 5, "gone"],
    [3, 5, "swap-throws"],
    [4, 5, "still-missing"],
    [5, 5, "not-instance"]
  ]);
  assert.deepEqual(summarizeRepairResults(results), {
    total: 5,
    resolvedCount: 1,
    stillMissingCount: 1,
    errorCount: 3
  });
});

test("bulk repair never swaps nodes outside the requested set", async () => {
  const swapped = [];
  const nodes = {
    requested: instance("requested", swapped),
    "done-elsewhere": instance("done-elsewhere", swapped)
  };

  await runBulkRepair(["requested"], { type: "COMPONENT" }, {
    getNode: async (id) => nodes[id] || null,
    classify: async () => ({ classification: "healthy-or-nonvariant-instance", repairable: false }),
    onProgress() {},
    yieldToUi: async () => {}
  });

  assert.deepEqual(swapped, ["requested"]);
});

test("repair-occurrences message validates the replacement once and reports per-node results", async () => {
  const swapped = [];
  nodesById.variant = { id: "variant", type: "COMPONENT" };
  nodesById.first = instance("first", swapped);
  nodesById.second = instance("second", swapped);
  posted.length = 0;

  await figma.ui.onmessage({
    type: "repair-occurrences",
    requestId: "run-1",
    nodeIds: ["first", "missing", "second"],
    componentId: "variant"
  });

  const progressMessages = posted.filter((message) => message.type === "repair-progress");
  const result = posted.find((message) => message.type === "repair-occurrences-result");
  assert.deepEqual(progressMessages.map((message) => [message.payload.requestId, message.payload.current, message.payload.total]), [
    ["run-1", 1, 3],
    ["run-1", 2, 3],
    ["run-1", 3, 3]
  ]);
  assert.equal(result.payload.requestId, "run-1");
  assert.equal(result.payload.ok, true);
  assert.equal(result.payload.total, 3);
  assert.equal(result.payload.resolvedCount, 2);
  assert.equal(result.payload.errorCount, 1);
  assert.equal(result.payload.stillMissingCount, 0);
  assert.deepEqual(result.payload.results.map((entry) => [entry.nodeId, entry.ok]), [
    ["first", true],
    ["missing", false],
    ["second", true]
  ]);
  assert.deepEqual(swapped, ["first", "second"]);

  posted.length = 0;
  swapped.length = 0;
  await figma.ui.onmessage({
    type: "repair-occurrences",
    requestId: "run-2",
    nodeIds: ["first", "second"],
    componentId: "no-such-variant"
  });

  const failed = posted.find((message) => message.type === "repair-occurrences-result");
  assert.equal(failed.payload.ok, false);
  assert.equal(failed.payload.error, "Replacement variant is no longer available.");
  assert.equal(failed.payload.errorCount, 2);
  assert.deepEqual(swapped, []);
});

test("single repair shares the per-node mutation path and result shape with bulk repair", async () => {
  const swapped = [];
  nodesById.variant = { id: "variant", type: "COMPONENT" };
  nodesById.single = instance("single", swapped);
  posted.length = 0;

  await figma.ui.onmessage({
    type: "repair-occurrence",
    requestId: "single-1",
    nodeId: "single",
    componentId: "variant"
  });

  const result = posted.find((message) => message.type === "repair-result");
  assert.deepEqual(result.payload, {
    requestId: "single-1",
    nodeId: "single",
    ok: true,
    stillMissingVariant: false
  });
  assert.deepEqual(swapped, ["single"]);
});

test("bulk footer offers bulk as primary with single repair secondary, and shows a running state", () => {
  assert.match(uiSource, /const bulkAvailable = bulkSet\.length >= 2/);
  assert.match(uiSource, /id="repair-bulk"/);
  assert.match(uiSource, /id="repair-single"/);
  assert.match(uiSource, /Apply to all \$\{bulkSet\.length\} in this set/);
  assert.match(uiSource, /Apply to this occurrence/);
  assert.match(uiSource, /Apply to all \$\{bulkSet\.length\} unresolved occurrences in this set/);
  assert.match(uiSource, /state\.activeRepair/);
  assert.match(uiSource, /Applying \$\{state\.activeRepair\.current\} of \$\{state\.activeRepair\.total\}/);
  assert.match(uiSource, /bind\("repair-bulk", \(\) => repairActive\("bulk"\)\)/);
  assert.match(uiSource, /bind\("repair-single", \(\) => repairActive\("single"\)\)/);
  // The existing single-repair confirm button must not route through bulk.
  assert.match(uiSource, /bind\("repair", \(\) => repairActive\("single"\)\)/);
  // The replacement decision is frozen while a run is active.
  assert.match(uiSource, /\$\{state\.activeRepair \? "disabled" : ""\}/);
});

test("bulk message contract sends the unresolved set plus one replacement and reports the outcome with undo guidance", () => {
  assert.match(uiSource, /type: "repair-occurrences"/);
  assert.match(uiSource, /nodeIds: bulkSet\.map\(\(candidate\) => candidate\.id\)/);
  assert.match(uiSource, /type === "repair-progress"/);
  assert.match(uiSource, /type === "repair-occurrences-result"/);
  assert.match(uiSource, /applyBulkRepairResults\(state\.findings, state\.doneById, payload\.results/);
  assert.match(uiSource, /Applied \$\{payload\.resolvedCount\} of \$\{payload\.total\}\. \$\{reviewCount\} still need review\. Use Cmd\+Z to undo\./);
  assert.match(uiSource, /Applied \$\{payload\.resolvedCount\} of \$\{payload\.total\}\. Use Cmd\+Z to undo\./);
});

function finding(id, componentSetName, missingVariantProperties, rawOrphanName) {
  return {
    id,
    componentSet: { id: `set-${componentSetName}`, name: componentSetName },
    missingVariantProperties,
    rawOrphanName
  };
}

function instance(id, swapped, swapError) {
  return {
    id,
    type: "INSTANCE",
    variantProperties: { Size: "md" },
    swapComponent() {
      if (swapError) {
        throw swapError;
      }
      swapped.push(id);
    }
  };
}

// Pull named top-level helpers out of the inline ui.html script so the real
// shipped logic runs here. Each helper must be pure: no state or DOM access.
function loadUiFunctions(names) {
  const sources = names.map((name) => {
    const start = uiSource.indexOf(`\n    function ${name}(`);
    assert.ok(start >= 0, `ui.html should define function ${name}`);
    const end = uiSource.indexOf("\n    }\n", start);
    return uiSource.slice(start, end + "\n    }\n".length);
  });
  const factory = new Function(`${sources.join("\n")}\nreturn { ${names.join(", ")} };`);
  return factory();
}
