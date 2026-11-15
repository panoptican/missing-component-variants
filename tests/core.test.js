const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  buildPreviewExportSettings,
  inspectVariantPreview,
  isComponentSetError,
  isOrphanVariantComponent,
  isVirtualInstanceOverrideNode,
  orphanNameSplits,
  pickOrphanSplit,
  reconstructMissingVariant,
  repairInstanceWithComponent,
  runBulkRepair,
  scoreClosestVariant,
  sortOccurrences,
  summarizeRepairResults
} = require("../code.js");

const uiSource = fs.readFileSync(path.join(__dirname, "../ui.html"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "../manifest.json"), "utf8"));

test("an orphan name splits into set name and values every way, longest set name first", () => {
  assert.deepEqual(orphanNameSplits("Buttons/Button/Primary/Large"), [
    { componentSetName: "Buttons/Button/Primary", rawVariantValues: ["Large"] },
    { componentSetName: "Buttons/Button", rawVariantValues: ["Primary", "Large"] },
    { componentSetName: "Buttons", rawVariantValues: ["Button", "Primary", "Large"] }
  ]);
  assert.deepEqual(orphanNameSplits("Button"), []);
});

test("the name split whose values fit the set's properties wins, else the longest set name", () => {
  // Candidates arrive longest set name first.
  assert.equal(pickOrphanSplit([{ valueCount: 1, propertyCount: 2 }, { valueCount: 2, propertyCount: 2 }]), 1);
  assert.equal(pickOrphanSplit([{ valueCount: 2, propertyCount: 2 }, { valueCount: 3, propertyCount: 1 }]), 0);
  // Several fit, or none does: the longest set name.
  assert.equal(pickOrphanSplit([{ valueCount: 1, propertyCount: 1 }, { valueCount: 2, propertyCount: 2 }]), 0);
  assert.equal(pickOrphanSplit([{ valueCount: 1, propertyCount: 3 }, { valueCount: 2, propertyCount: 3 }]), 0);
});

test("a component published from a library is not an orphaned variant", () => {
  assert.equal(isOrphanVariantComponent({ type: "COMPONENT", parent: null, remote: false, name: "Badge/sm/Pill" }), true);
  assert.equal(isOrphanVariantComponent({ type: "COMPONENT", parent: null, remote: true, name: "Contact page header/Form" }), false);
});

// Each chip as "Property=value status", with "?" for a value no property was given.
function pairing(rawValues, definitions, variants) {
  return reconstructMissingVariant(rawValues, definitions, variants).chips.map((chip) => `${chip.name || "?"}=${chip.value} ${chip.status}`);
}

const SIZE_TYPE = { Size: { type: "VARIANT" }, Type: { type: "VARIANT" } };
const BADGES = [
  variant("a", { Size: "sm", Type: "Badge" }, 0),
  variant("b", { Size: "md", Type: "Pill" }, 1)
];

test("when the counts agree, a value stays under the property in its position if that property still has it", () => {
  const definitions = { Text: { type: "VARIANT" }, Checkbox: { type: "VARIANT" } };
  const variants = [
    variant("ff", { Text: "False", Checkbox: "False" }, 0),
    variant("tf", { Text: "True", Checkbox: "False" }, 1),
    variant("tt", { Text: "True", Checkbox: "True" }, 2)
  ];

  // Both properties have False and True; position is what tells them apart.
  const result = reconstructMissingVariant(["False", "True"], definitions, variants);
  assert.deepEqual(result.variantProperties, { Text: "False", Checkbox: "True" });
  assert.equal(result.complete, true);
});

test("a value deleted from its own property is not moved to another property that happens to have it", () => {
  // Every Disabled=True variant was deleted, so "True" now exists only under
  // Has icon. The orphan "False/True" still means Has icon=False, Disabled=True.
  const result = reconstructMissingVariant(
    ["False", "True"],
    { "Has icon": { type: "VARIANT" }, Disabled: { type: "VARIANT" } },
    [
      variant("icon", { "Has icon": "True", Disabled: "False" }, 0),
      variant("plain", { "Has icon": "False", Disabled: "False" }, 1)
    ]
  );

  assert.deepEqual(result.chips.map((chip) => `${chip.name}=${chip.value} ${chip.status}`), ["Has icon=False ok", "Disabled=True missing-value"]);
  assert.deepEqual(result.variantProperties, { "Has icon": "False", Disabled: "True" });
  assert.equal(result.complete, false);
});

test("when the counts agree, a value that is gone takes the property in its position as a missing value", () => {
  const result = reconstructMissingVariant(["lg", "Pill"], SIZE_TYPE, BADGES);

  assert.deepEqual(result.chips.map((chip) => `${chip.name}=${chip.value} ${chip.status}`), ["Size=lg missing-value", "Type=Pill ok"]);
  assert.deepEqual(result.variantProperties, { Size: "lg", Type: "Pill" });
  assert.equal(result.complete, false, "a value the set no longer has makes the reconstruction incomplete");
});

test("values that only fit other properties are paired by value, flagged, and never count as complete", () => {
  // The orphan name lists Type before Size; the set defines Size first.
  const result = reconstructMissingVariant(["Pill", "sm"], SIZE_TYPE, BADGES);

  assert.deepEqual(result.chips.map((chip) => `${chip.name}=${chip.value} ${chip.status}`), ["Type=Pill ok", "Size=sm ok"]);
  assert.deepEqual(result.chips.map((chip) => chip.offPosition), [true, true]);
  assert.deepEqual(result.chips.map((chip) => chip.note), ["By its position this would be Size.", "By its position this would be Type."]);
  assert.equal(result.complete, false, "position and value disagree, so this is a best guess");
});

test("when the counts differ, a value no property has is left unplaced, not pushed onto the next property", () => {
  // The reference file: three values, and a set that now has two properties.
  const result = reconstructMissingVariant(
    ["Text", "md", "Default"],
    { Type: { type: "VARIANT" }, State: { type: "VARIANT" } },
    [
      variant("hover", { Type: "File type icon", State: "Hover/selected" }, 0),
      variant("default", { Type: "File type icon", State: "Default" }, 1)
    ]
  );

  assert.deepEqual(result.chips.map((chip) => `${chip.name || "?"}=${chip.value} ${chip.status}`), [
    "?=Text not-in-set",
    "?=md not-in-set",
    "State=Default ok"
  ]);
  assert.deepEqual(result.variantProperties, { State: "Default" });
  assert.equal(result.complete, false);
});

test("when the counts differ, a value several properties have stays unplaced and names them", () => {
  const definitions = { Text: { type: "VARIANT" }, Checkbox: { type: "VARIANT" }, State: { type: "VARIANT" } };
  const variants = [
    variant("a", { Text: "False", Checkbox: "False", State: "Default" }, 0),
    variant("b", { Text: "True", Checkbox: "True", State: "Hover" }, 1)
  ];

  const result = reconstructMissingVariant(["True", "Hover"], definitions, variants);
  assert.deepEqual(result.chips.map((chip) => `${chip.name || "?"}=${chip.value} ${chip.status}`), ["?=True ambiguous", "State=Hover ok"]);
  assert.deepEqual(result.chips[0].candidates, ["Text", "Checkbox"]);
  assert.equal(result.complete, false);
});

test("two values that want the same property are both left unplaced, whichever comes first", () => {
  const definitions = { Size: { type: "VARIANT" }, Disabled: { type: "VARIANT" } };
  const variants = [
    variant("a", { Size: "md", Disabled: "True" }, 0),
    variant("b", { Size: "lg", Disabled: "False" }, 1)
  ];

  assert.deepEqual(pairing(["md", "True", "False"], definitions, variants), ["Size=md ok", "?=True ambiguous", "?=False ambiguous"]);
  assert.deepEqual(pairing(["md", "False", "True"], definitions, variants), ["Size=md ok", "?=False ambiguous", "?=True ambiguous"]);
});

test("position never overrides what value matching found", () => {
  // "sm" belongs to Size by value, so "X" cannot take Size by position.
  assert.deepEqual(pairing(["X", "sm"], SIZE_TYPE, BADGES), ["?=X not-in-set", "Size=sm ok"]);
});

test("only variant properties take values", () => {
  const result = reconstructMissingVariant(
    [".primary", ".large", "enabled"],
    { type: { type: "VARIANT" }, size: { type: "VARIANT" }, state: { type: "VARIANT" }, label: { type: "TEXT" } },
    [variant("a", { type: ".primary", size: ".small", state: "enabled" }, 0), variant("b", { type: ".ghost", size: ".large", state: "hover" }, 1)]
  );

  assert.deepEqual(result.variantProperties, { type: ".primary", size: ".large", state: "enabled" });
  assert.equal(result.complete, true);
});

test("on a set whose properties have not changed, a complete reconstruction is always the deleted variant", () => {
  // Every way to delete one variant from every possible set of survivors, for
  // properties that share values (two booleans) next to one that does not.
  const definitions = { Size: { type: "VARIANT" }, "Has icon": { type: "VARIANT" }, Disabled: { type: "VARIANT" } };
  const combos = [];
  for (const size of ["sm", "md"]) {
    for (const icon of ["True", "False"]) {
      for (const disabled of ["True", "False"]) {
        combos.push({ Size: size, "Has icon": icon, Disabled: disabled });
      }
    }
  }

  let complete = 0;
  for (let mask = 1; mask < 1 << combos.length; mask += 1) {
    const survivors = combos.filter((combo, index) => mask & (1 << index)).map((combo, index) => variant(String(index), combo, index));
    combos.forEach((deleted, index) => {
      if (mask & (1 << index)) {
        return;
      }
      const result = reconstructMissingVariant([deleted.Size, deleted["Has icon"], deleted.Disabled], definitions, survivors);
      if (result.complete) {
        complete += 1;
        assert.deepEqual(result.variantProperties, deleted, `survivors ${mask}, deleted ${JSON.stringify(deleted)}`);
      }
      for (const chip of result.chips) {
        if (chip.name && !chip.offPosition) {
          assert.equal(chip.value, deleted[chip.name], `survivors ${mask}: ${chip.name} was given another property's value`);
        }
      }
    });
  }
  assert.ok(complete > 0, "the enumeration reached complete reconstructions");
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
  assert.equal(suggestion.suggested, true);
  // Every sibling's score, and what each is out of, for the panel's Match column.
  assert.deepEqual(suggestion.matchesByVariantId, { default: 1, best: 2, tie: 2 });
  assert.equal(suggestion.total, 3);
});

test("the suggestion's explanation counts only properties the current variants have", () => {
  const suggestion = scoreClosestVariant(
    { Style: "Ghost", "Unknown dimension 2": "Large" },
    [variant("primary", { Style: "Primary" }, 0), variant("secondary", { Style: "Secondary" }, 1)],
    "primary"
  );

  assert.match(suggestion.explanation, /^0 of 1 /);
  assert.equal(suggestion.total, 1, "the deleted property is not part of the total");
  assert.equal(suggestion.suggested, false, "a variant that matches nothing is only the default, not a suggestion");
  assert.deepEqual(suggestion.matchesByVariantId, { primary: 0, secondary: 0 });
});

test("repair workflow UI swaps single occurrences on one click, confirms bulk swaps, and handles post-swap reinspection", () => {
  // Bulk confirmation uses an inline two-step pendingSwap state rather than
  // window.confirm, while single-occurrence swaps execute immediately.
  assert.doesNotMatch(uiSource, /window\.confirm/);
  assert.doesNotMatch(uiSource, />Confirm swap<\/button>/);
  assert.match(uiSource, /state\.pendingSwap/);
  assert.match(uiSource, />Swap instance<\/button>/);
  assert.match(uiSource, /Confirm swap of \$\{formatCount\(bulkCount\)\}/);
  assert.match(uiSource, /id="cancel-swap"/);
  assert.match(uiSource, /type: "repair-occurrence"/);
  assert.match(uiSource, /type === "repair-result"/);
  assert.ok(uiSource.includes("payload.stillMissingVariant"));
  assert.ok(uiSource.includes("Applied. Use Cmd+Z to undo."));
  assert.match(uiSource, /nextUnresolvedIdAfter/);
});

test("active occurrence defaults to the suggested replacement only when reconstruction is complete", () => {
  assert.match(uiSource, /function selectSuggestedVariantForActive/);
  assert.match(uiSource, /preselectSuggestion !== false/);
  assert.ok(uiSource.includes("selectSuggestedVariantForActive();"));
  assert.match(uiSource, /state\.pendingSwap = null/);
  // The footer holds the swap buttons and nothing else: Skip is triage and
  // sits in the toolbar.
  assert.match(uiSource, /return `<button class="primary swap-button" id="repair" type="button">Swap instance<\/button>`/);
});

test("queue workflow UI answers go-to and check messages and leaves form controls alone", () => {
  assert.match(uiSource, /type: "check-occurrences"/);
  assert.match(uiSource, /type === "check-result"/);
  assert.match(uiSource, /type === "go-to-result"/);
  // The status bar no longer echoes the navigated row name; it falls back to
  // the active scan summary so users do not see "Selected X" duplication.
  assert.doesNotMatch(uiSource, /Selected \$\{message\.payload\.name\}/);
  assert.match(uiSource, /findingsStatusText\(\)/);
  assert.match(uiSource, /"INPUT", "TEXTAREA", "SELECT"/);
});

test("diagnostic surface keeps excluded cases visible outside the main queue", () => {
  assert.match(uiSource, /excluded or unknown instance/);
  assert.match(uiSource, /id="show-diagnostics" class="link" type="button">Show<\/button>/);
  assert.doesNotMatch(uiSource, /renderSkipNote/);
  assert.doesNotMatch(uiSource, /class="skip-note"/);
});

test("the active occurrence is described once, in the list, and the details pane holds its controls", () => {
  // The list owns what the occurrence is and where. The details pane does
  // not scroll with the list, so its one-line toolbar keeps the way back to
  // the row, and the controls that move through the queue, in view.
  assert.doesNotMatch(uiSource, /active-rail/);
  assert.doesNotMatch(uiSource, /class="details-header"/);
  assert.match(uiSource, /<div class="details-toolbar">/);
  assert.match(uiSource, /id="reveal-active"/);
  assert.match(uiSource, /id="nav-previous"/);
  assert.match(uiSource, /id="nav-next"/);
  assert.match(uiSource, /id="skip"/);
  assert.match(uiSource, /id="collapse-all"/);
  assert.match(uiSource, /aria-live="polite"/);
  // What the redesign took out: each said something the list or the
  // comparison already says.
  assert.doesNotMatch(uiSource, /id="go-to"/);
  assert.doesNotMatch(uiSource, /id="toggle-done"/);
  assert.doesNotMatch(uiSource, /id="done-count"/);
  assert.doesNotMatch(uiSource, /raw-orphan/);
  assert.doesNotMatch(uiSource, /scan-note/);
  assert.doesNotMatch(uiSource, /decision-summary/);
  assert.doesNotMatch(uiSource, /Overrides kept/);
  assert.doesNotMatch(uiSource, /Still detected/);
});

test("result groups are divided by bulk swap set, and long single-set groups by frame", () => {
  assert.match(uiSource, /buildSubgroups/);
  assert.match(uiSource, /function subgroupsOf/);
  assert.match(uiSource, /SUBGROUP_ROWS_ABOVE = 40/);
  assert.match(uiSource, /function displayOrder/);
  assert.match(uiSource, /collapsedSubgroups/);
  assert.match(uiSource, /data-subgroup-key/);
  assert.match(uiSource, /collapseAllGroups/);
});

test("active details use a toolbar, a scrolling body, and a one-row footer for the decision", () => {
  assert.match(uiSource, /renderDetailsToolbar\(item\)/);
  assert.match(uiSource, /details-body/);
  assert.match(uiSource, /details-footer/);
  assert.match(uiSource, /renderFooterSlot\(item\)/);
  assert.match(uiSource, /renderConfirmSwapRow\(item\)/);
});

test("workspace defaults to a larger details pane and supports dragging the split", () => {
  assert.match(uiSource, /resultsWidth: 30/);
  assert.match(uiSource, /grid-template-columns: minmax\(220px, var\(--results-width, 30%\)\) 1px minmax\(320px, 1fr\)/);
  assert.match(uiSource, /id="panel-splitter"/);
  assert.match(uiSource, /setupPanelSplitter/);
  assert.match(uiSource, /cursor: col-resize/);
});

test("scan options resets result state before returning to launch", () => {
  assert.match(uiSource, /state\.findings = \[\]/);
  assert.match(uiSource, /state\.diagnostics = \[\]/);
  assert.match(uiSource, /state\.scanStatus = "idle"/);
});

test("result rows carry no property chips, and the details mark only what is missing", () => {
  // A subgroup's header says what its rows share, so a row does not.
  assert.doesNotMatch(uiSource, /row-chip/);
  assert.match(uiSource, /class="compare-row reference-row"/);
  assert.match(uiSource, /\.tag\.warning/);
  assert.match(uiSource, /\.tag\.danger/);
  assert.match(uiSource, /chip\.status === "ok" && !chip\.offPosition/);
});

test("unplaced values render under Deleted value columns and ambiguous ones preserve options", () => {
  assert.match(uiSource, /Deleted value/);
  assert.match(uiSource, /Not in this set/);
  assert.match(uiSource, /Best guess/);
  assert.match(uiSource, /Unclear/);
  assert.match(uiSource, /not-in-set/);
  assert.match(uiSource, /missing-value/);
});

test("results groups are collapsible and missing values are visually called out", () => {
  assert.match(uiSource, /collapsedGroups/);
  assert.match(uiSource, /data-group-name/);
  assert.match(uiSource, /renderReferenceRow/);
  assert.match(uiSource, /reference-row/);
  assert.match(uiSource, /Missing value/);
  assert.match(uiSource, /missing-value/);
});

test("section headers remain collapsible around the active row without resetting scroll", () => {
  assert.doesNotMatch(uiSource, /groupHasActive \? false/);
  assert.doesNotMatch(uiSource, /subgroup\.active \? false/);
  assert.match(uiSource, /state\.collapsedSubgroups\[subgroup\.key\] = false/);
  assert.doesNotMatch(uiSource, /\.group-header \{\n\s+position: sticky/);
});

test("whole-file checklist includes select all and deselect all controls", () => {
  assert.match(uiSource, /id="select-all-pages"/);
  assert.match(uiSource, /id="deselect-all-pages"/);
  assert.match(uiSource, /Select all/);
  assert.match(uiSource, /Deselect all/);
  // Select all ticks the pages a scan can cover, not the dividers between them.
  assert.match(uiSource, /state\.selectedPageIds = new Set\(scannablePages\(\)\.map/);
});

test("launch screen removes redundant chrome and gives the page picker room", () => {
  const codeSource = fs.readFileSync(path.join(__dirname, "../code.js"), "utf8");
  assert.match(uiSource, /\.app\.launch-mode \.topbar,\n\s+\.app\.loading-mode \.topbar \{\n\s+display: none;/);
  // The page list takes the height the panel has left, and the footer sits
  // along the bottom, so the panel is one size with and without the list.
  assert.match(uiSource, /\.page-list \{\n\s+flex: 1 1 0;\n\s+min-height: 0;\n\s+overflow: auto;/);
  assert.match(uiSource, /\.launch-footer \{[^}]*margin-top: auto;/);
  assert.match(uiSource, /align-content: start;/);
  assert.match(uiSource, /requestLaunchResize/);
  assert.match(uiSource, /requestWorkspaceResize/);
  assert.match(uiSource, /windowSize\.launchHeight/);
  assert.match(uiSource, /minHeight: 360/);
  assert.match(uiSource, /launchWidth: 800/);
  assert.match(uiSource, /launchHeight: 480/);
  assert.match(uiSource, /defaultWidth: 800/);
  assert.match(uiSource, /defaultHeight: 960/);
  assert.match(uiSource, /launchScanSummary/);
  assert.match(codeSource, /PLUGIN_SIZE = \{ width: 800, height: 480 \}/);
  assert.match(codeSource, /MIN_PLUGIN_SIZE = \{ width: 520, height: 360 \}/);
  assert.match(codeSource, /MAX_PLUGIN_SIZE = \{ width: 1200, height: 1200 \}/);
});

test("startup shows only a dedicated loading screen before launch state arrives", () => {
  assert.match(uiSource, /renderLoading\(\);\n\s+parent\.postMessage/);
  assert.match(uiSource, /\.app\.loading-mode \.topbar \{\n\s+display: none;/);
  assert.match(uiSource, /class="loading-screen"/);
  assert.match(uiSource, /Loading file/);
  assert.match(uiSource, /Preparing pages before scan options appear\./);
});

test("scan startup stays on the dedicated loading screen until completion", () => {
  assert.match(uiSource, /state\.loadingTitle = "Loading instances"/);
  assert.match(uiSource, /state\.loadingDetail = "Checking instances before results appear\."/);
  assert.ok(uiSource.includes(`if (message.type === "scan-progress") {
        appendFindings(message.payload.findings);`));
  // Progress is drawn on the loading screen. The top bar is hidden while a
  // scan runs, so nothing is written to it.
  assert.doesNotMatch(uiSource, /status\.textContent = state\.loadingDetail/);
  assert.match(uiSource, /state\.loadingDetail = `Scanning \$\{message\.payload\.rootIndex\}/);
});

test("scanner can reject virtual nested instance override ids without parent-chain walking", () => {
  assert.equal(isVirtualInstanceOverrideNode({ id: "I18349:21149;3285:385356" }), true);
  assert.equal(isVirtualInstanceOverrideNode({ id: "18349:21149" }), false);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../code.js"), "utf8"), /while \(current && current !== root\)/);
});

test("navigation uses async page switching and a visible focus target", () => {
  const codeSource = fs.readFileSync(path.join(__dirname, "../code.js"), "utf8");
  assert.match(codeSource, /setCurrentPageAsync/);
  assert.match(codeSource, /getNavigationFocusNode/);
  assert.match(codeSource, /scrollAndZoomIntoView\(\[focusNode\]\)/);
  assert.match(codeSource, /figma\.currentPage\.selection = \[node\]/);
});

test("plugin window exposes the resize grip and clamps resize requests", () => {
  const codeSource = fs.readFileSync(path.join(__dirname, "../code.js"), "utf8");
  assert.match(uiSource, /id="resize-grip"/);
  assert.doesNotMatch(uiSource, /id="compact-window"/);
  assert.doesNotMatch(uiSource, /id="large-window"/);
  assert.match(uiSource, /type: "resize-plugin"/);
  assert.match(uiSource, /setPointerCapture/);
  assert.match(codeSource, /figma\.ui\.resize/);
  assert.match(codeSource, /MIN_PLUGIN_SIZE/);
  assert.match(codeSource, /MAX_PLUGIN_SIZE/);
});

test("shipped plugin sources avoid object and array spread syntax for Figma parser compatibility", () => {
  const codeSource = fs.readFileSync(path.join(__dirname, "../code.js"), "utf8");
  assert.doesNotMatch(codeSource, /(^|[,{[(]\s*)\.\.\.[A-Za-z_$]/m);
  assert.doesNotMatch(uiSource, /(^|[,{[(]\s*)\.\.\.[A-Za-z_$]/m);
});

test("manifest declares no network access for Community review clarity", () => {
  assert.deepEqual(manifest.networkAccess, { allowedDomains: ["none"] });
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

test("runBulkRepair batches undo steps around actual swaps and emits sequential progress", async () => {
  const events = [];
  const state = {
    a: { id: "a", type: "INSTANCE", classification: "missing-variant" },
    b: { id: "b", type: "INSTANCE", classification: "missing-variant" },
    c: { id: "c", type: "INSTANCE", classification: "missing-variant" }
  };
  const replacement = { id: "v1", type: "COMPONENT" };

  const results = await runBulkRepair(["a", "b", "c"], replacement, {
    getNodeByIdAsync: async (id) => state[id],
    classify: async (node) => ({
      classification: node.classification,
      repairable: node.classification === "missing-variant"
    }),
    swap: (node, component) => {
      events.push(["swap", node.id, component.id]);
      node.classification = "healthy-or-nonvariant-instance";
    },
    commitUndo: () => events.push(["commit-undo"]),
    reportProgress: (payload) => events.push(["progress", payload.current, payload.total, payload.nodeId]),
    yieldToUi: async () => events.push(["yield"])
  });

  assert.equal(results.length, 3);
  assert.ok(results.every((r) => r.ok && !r.stillMissingVariant && !r.unverified));
  assert.deepEqual(events, [
    ["progress", 1, 3, "a"],
    ["yield"],
    ["commit-undo"],
    ["swap", "a", "v1"],
    ["progress", 2, 3, "b"],
    ["yield"],
    ["swap", "b", "v1"],
    ["progress", 3, 3, "c"],
    ["yield"],
    ["swap", "c", "v1"],
    ["commit-undo"]
  ]);
});

test("runBulkRepair emits zero undo commits when no swaps occur and continues past failures", async () => {
  const undoCalls = [];
  const missingNode = { id: "n1", type: "INSTANCE", before: "missing-variant", swapThrows: true };
  const healthyNode = { id: "n2", type: "INSTANCE", before: "healthy-or-nonvariant-instance" };

  const emptyResults = await runBulkRepair([], { id: "v1", type: "COMPONENT" }, {
    getNodeByIdAsync: async () => null,
    classify: async () => ({ classification: "healthy-or-nonvariant-instance" }),
    swap: () => {},
    commitUndo: () => undoCalls.push("undo")
  });
  assert.deepEqual(emptyResults, []);
  assert.deepEqual(undoCalls, []);

  const nodes = { n1: missingNode, n2: healthyNode };
  const noSwapResults = await runBulkRepair(["n1", "n2", "n-deleted"], { id: "v1", type: "COMPONENT" }, {
    getNodeByIdAsync: async (id) => nodes[id] || null,
    classify: async (node) => ({
      classification: node.before,
      repairable: node.before === "missing-variant"
    }),
    swap: (node) => {
      if (node.swapThrows) {
        throw new Error("Swap blocked");
      }
    },
    commitUndo: () => undoCalls.push("undo")
  });
  assert.equal(undoCalls.length, 1, "pre-swap commit runs once before swap attempt, with no post-batch commit when swap throws");
  assert.equal(noSwapResults.length, 3);
  assert.equal(noSwapResults[0].ok, false);
  assert.equal(noSwapResults[1].refused, true);
  assert.equal(noSwapResults[2].ok, false);

  const healthyOnlyUndo = [];
  await runBulkRepair(["n2", "n-deleted"], { id: "v1", type: "COMPONENT" }, {
    getNodeByIdAsync: async (id) => nodes[id] || null,
    classify: async (node) => ({ classification: node.before }),
    swap: () => {},
    commitUndo: () => healthyOnlyUndo.push("undo")
  });
  assert.deepEqual(healthyOnlyUndo, [], "all-refused or missing runs never emit empty undo steps");
});

test("repairInstanceWithComponent preserves post-swap still-missing and unverified flags", async () => {
  const stillMissing = { id: "s1", type: "INSTANCE" };
  let phase = "before";
  const r1 = await repairInstanceWithComponent("s1", { id: "v1", type: "COMPONENT" }, {
    getNodeByIdAsync: async () => stillMissing,
    classify: async () => ({ classification: "missing-variant", repairable: true }),
    swap: () => {
      phase = "after";
    }
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.stillMissingVariant, true);

  phase = "before";
  const r2 = await repairInstanceWithComponent("s1", { id: "v1", type: "COMPONENT" }, {
    getNodeByIdAsync: async () => stillMissing,
    classify: async () => {
      if (phase === "before") {
        return { classification: "missing-variant", repairable: true };
      }
      throw new Error("Post-check read failed");
    },
    swap: () => {
      phase = "after";
    }
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.unverified, true);
});

test("summarizeRepairResults categorizes every bulk outcome accurately", () => {
  const summary = summarizeRepairResults([
    { nodeId: "1", ok: true, stillMissingVariant: false, unverified: false },
    { nodeId: "2", ok: false, refused: true, classification: "healthy-or-nonvariant-instance" },
    { nodeId: "3", ok: true, stillMissingVariant: true, unverified: false },
    { nodeId: "4", ok: true, stillMissingVariant: false, unverified: true },
    { nodeId: "5", ok: false, error: "Boom" },
    { nodeId: "6", ok: false, refused: true, classification: "missing-main-component" }
  ]);
  assert.deepEqual(summary, {
    total: 6,
    resolvedCount: 1,
    refusedHealthyCount: 1,
    stillMissingCount: 1,
    unverifiedCount: 1,
    errorCount: 2
  });
});

test("ui defines bulk swap messaging and two-step confirmation buttons", () => {
  assert.match(uiSource, /type: "repair-occurrences"/);
  assert.match(uiSource, /message\.type === "repair-progress"/);
  assert.match(uiSource, /message\.type === "repair-occurrences-result"/);
  assert.match(uiSource, /Swap all \$\{formatCount\(bulkCount\)\}/);
  assert.match(uiSource, /Swap this one/);
  assert.match(uiSource, /Confirm swap of \$\{formatCount\(bulkCount\)\}/);
});

test("buildPreviewExportSettings uses 2x PNG for standard components and clamps oversized edges to 800px", () => {
  assert.deepEqual(buildPreviewExportSettings(88, 32), {
    format: "PNG",
    constraint: { type: "SCALE", value: 2 }
  });
  assert.deepEqual(buildPreviewExportSettings(400, 240), {
    format: "PNG",
    constraint: { type: "SCALE", value: 2 }
  });
  assert.deepEqual(buildPreviewExportSettings(1440, 80), {
    format: "PNG",
    constraint: { type: "WIDTH", value: 800 }
  });
  assert.deepEqual(buildPreviewExportSettings(280, 960), {
    format: "PNG",
    constraint: { type: "HEIGHT", value: 800 }
  });
});

test("inspectVariantPreview exports valid COMPONENT nodes and rejects missing or non-component nodes", async () => {
  assert.deepEqual(await inspectVariantPreview("", async () => null), {
    ok: false,
    error: "No replacement variant selected."
  });
  assert.deepEqual(await inspectVariantPreview("missing", async () => null), {
    ok: false,
    error: "Replacement variant component could not be found."
  });
  assert.deepEqual(await inspectVariantPreview("frame-1", async () => ({ id: "frame-1", type: "FRAME" })), {
    ok: false,
    error: "Replacement variant component could not be found."
  });

  let usedSettings = null;
  const result = await inspectVariantPreview("comp-1", async () => ({
    id: "comp-1",
    type: "COMPONENT",
    width: 96.4,
    height: 35.8,
    exportAsync: async (settings) => {
      usedSettings = settings;
      return new Uint8Array([137, 80, 78, 71]);
    }
  }));
  assert.equal(result.ok, true);
  assert.equal(result.width, 96);
  assert.equal(result.height, 36);
  assert.deepEqual(Array.from(result.bytes), [137, 80, 78, 71]);
  assert.deepEqual(usedSettings, {
    format: "PNG",
    constraint: { type: "SCALE", value: 2 }
  });
});

test("ui defines offline variant preview caching, URL cleanup, and reduced-motion skeleton styles", () => {
  assert.match(uiSource, /type: "preview-variant"/);
  assert.match(uiSource, /message\.type === "variant-preview-result"/);
  assert.match(uiSource, /URL\.revokeObjectURL/);
  assert.match(uiSource, /id="variant-preview-slot"/);
  assert.match(uiSource, /prefers-reduced-motion: reduce/);
});
