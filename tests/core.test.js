const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createQueueState,
  isComponentSetError,
  mapOrphanVariantParts,
  moveQueue,
  parseOrphanVariantName,
  scoreClosestVariant,
  sortOccurrences
} = require("../code.js");

test("parses orphan component names into component set and raw variant values", () => {
  assert.deepEqual(parseOrphanVariantName("Button/.primary/.large/enabled"), {
    componentSetName: "Button",
    rawVariantValues: [".primary", ".large", "enabled"]
  });
  assert.equal(parseOrphanVariantName("Button"), null);
});

test("maps orphan variant parts using variant property definition order", () => {
  const parsed = parseOrphanVariantName("Button/.primary/.large/enabled");
  const mapped = mapOrphanVariantParts(parsed, {
    type: { type: "VARIANT" },
    size: { type: "VARIANT" },
    state: { type: "VARIANT" },
    label: { type: "TEXT" }
  });

  assert.deepEqual(mapped.variantProperties, {
    type: ".primary",
    size: ".large",
    state: "enabled"
  });
});

test("identifies component-set errors as missing main component diagnostics", () => {
  assert.equal(isComponentSetError("Component set for node has existing errors"), true);
  assert.equal(isComponentSetError("Font missing"), false);
});

test("sorts occurrences by component set, page order, then document order", () => {
  const sorted = sortOccurrences([
    occurrence("2", "Button", 1, 2),
    occurrence("3", "Alert", 2, 1),
    occurrence("1", "Button", 0, 9),
    occurrence("4", "Button", 0, 3)
  ]);

  assert.deepEqual(sorted.map((item) => item.id), ["3", "4", "1", "2"]);
});

test("queue state preserves checked nodes by id after rescan", () => {
  const queue = createQueueState({ activeId: "b", doneById: { a: true, b: false } }, [
    occurrence("a", "Button", 0, 1),
    occurrence("b", "Button", 0, 2)
  ]);

  assert.equal(queue.activeId, "b");
  assert.equal(queue.occurrences[0].done, true);
  assert.equal(queue.occurrences[0].stillDetected, true);
});

test("next and previous move to unchecked items while preserving intentional skips", () => {
  const occurrences = [
    { id: "a", done: true },
    { id: "b", done: false },
    { id: "c", done: false }
  ];

  assert.equal(moveQueue(occurrences, "a", "next"), "b");
  assert.equal(moveQueue(occurrences, "b", "previous"), "c");
});

test("closest variant suggestion counts property matches and resolves ties by default then order", () => {
  const suggestion = scoreClosestVariant(
    { type: "primary", size: "large", state: "enabled" },
    [
      variant("default", { type: "primary", size: "small", state: "hover" }, 1),
      variant("best", { type: "primary", size: "large", state: "hover" }, 2),
      variant("tie", { type: "primary", size: "large", state: "pressed" }, 3)
    ],
    "default"
  );

  assert.equal(suggestion.variant.id, "best");
  assert.equal(suggestion.score, 2);
});

function occurrence(id, componentSetName, pageOrder, documentOrder) {
  return {
    id,
    componentSet: { name: componentSetName },
    pageOrder,
    documentOrder
  };
}

function variant(id, properties, documentOrder) {
  return {
    id,
    name: id,
    variantProperties: properties,
    documentOrder
  };
}
