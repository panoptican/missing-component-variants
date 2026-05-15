const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  buildMissingVariantChips,
  createTraversalState,
  createQueueState,
  isComponentSetError,
  isVirtualInstanceOverrideNode,
  mapOrphanVariantParts,
  moveQueue,
  parseOrphanVariantName,
  scoreClosestVariant,
  sortOccurrences,
  takeTraversalStep
} = require("../code.js");

const uiSource = fs.readFileSync(path.join(__dirname, "../ui.html"), "utf8");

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

test("missing variant chips identify unknown dimensions and invalid values", () => {
  const mapped = mapOrphanVariantParts(
    {
      componentSetName: "Badge",
      rawVariantValues: ["sm", "Pill", "False", "Gray"]
    },
    {
      Size: { type: "VARIANT" },
      Type: { type: "VARIANT" },
      Color: { type: "VARIANT" }
    }
  );
  const chips = buildMissingVariantChips(mapped, {
    Size: { type: "VARIANT" },
    Type: { type: "VARIANT" },
    Color: { type: "VARIANT" }
  }, [
    variant("a", { Size: "md", Type: "Badge", Color: "Brand" }, 0),
    variant("b", { Size: "md", Type: "Pill", Color: "Error" }, 1)
  ]);

  assert.deepEqual(chips.map((chip) => chip.status), [
    "missing-value",
    "ok",
    "missing-value",
    "missing-dimension"
  ]);
  assert.equal(chips[3].name, "Unknown dimension 4");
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

test("repair workflow UI requires explicit confirmation and handles post-swap reinspection", () => {
  // Explicit confirmation is enforced via an inline two-step pendingSwap state
  // rather than window.confirm so the prompt lives inside the plugin chrome.
  assert.doesNotMatch(uiSource, /window\.confirm/);
  assert.match(uiSource, /state\.pendingSwap/);
  assert.match(uiSource, /Apply swap to /);
  assert.match(uiSource, /id="cancel-swap"/);
  assert.match(uiSource, /"repair-occurrence"/);
  assert.match(uiSource, /type === "repair-result"/);
  assert.ok(uiSource.includes("payload.stillMissingVariant"));
  assert.ok(uiSource.includes("Applied. Use Cmd+Z to undo."));
});

test("bulk repair UI scopes to unresolved occurrences with the same missing signature", () => {
  assert.match(uiSource, /function bulkSwapSignature\(item\)/);
  assert.match(uiSource, /componentSet\.id \|\| componentSet\.name/);
  assert.match(uiSource, /item\.rawOrphanName \|\| missingSignature\(item\)/);
  assert.match(uiSource, /function unresolvedBulkSwapSet\(item\)/);
  assert.match(uiSource, /!state\.doneById\[candidate\.id\]/);
  assert.match(uiSource, /bulkSwapSignature\(candidate\) === signature/);
});

test("bulk repair footer makes bulk primary and keeps single repair available", () => {
  assert.match(uiSource, /bulkSet\.length >= 2/);
  assert.match(uiSource, /Apply to all \$\{bulkSet\.length\} in this set/);
  assert.match(uiSource, /id="repair-single"/);
  assert.match(uiSource, /repairActive\("bulk"\)/);
  assert.match(uiSource, /repairActive\("single"\)/);
  assert.match(uiSource, /state\.activeRepair/);
  assert.match(uiSource, /Applying \$\{state\.activeRepair\.current \|\| 0\} of \$\{state\.activeRepair\.total\}/);
});

test("bulk repair contract sends multiple node ids and handles partial results", () => {
  assert.match(uiSource, /type: useBulk \? "repair-occurrences" : "repair-occurrence"/);
  assert.match(uiSource, /nodeIds,/);
  assert.match(uiSource, /type === "repair-progress"/);
  assert.match(uiSource, /type === "repair-occurrences-result"/);
  assert.match(uiSource, /const resolvedIds = new Set/);
  assert.match(uiSource, /state\.findings = state\.findings\.filter\(\(finding\) => !resolvedIds\.has\(finding\.id\)\)/);
  assert.match(uiSource, /Applied \$\{payload\.resolvedCount\} of \$\{payload\.total\}/);
  assert.match(uiSource, /still need review/);
});

test("bulk repair backend validates one replacement and continues through per-node failures", () => {
  const codeSource = fs.readFileSync(path.join(__dirname, "../code.js"), "utf8");
  assert.match(codeSource, /message\.type === "repair-occurrences"/);
  assert.match(codeSource, /await repairOccurrences\(message\.requestId, message\.nodeIds, message\.componentId\)/);
  assert.match(codeSource, /const component = await figma\.getNodeByIdAsync\(componentId\)/);
  assert.match(codeSource, /results\.push\(await repairOccurrenceWithComponent\(nodeId, component\)\)/);
  assert.match(codeSource, /type: "repair-progress"/);
  assert.match(codeSource, /type: "repair-occurrences-result"/);
  assert.match(codeSource, /resolvedCount/);
  assert.match(codeSource, /stillMissingCount/);
  assert.match(codeSource, /errorCount/);
});

test("queue workflow UI moves immediately and auto-checks the previous occurrence in the background", () => {
  assert.match(uiSource, /type: "check-occurrence"/);
  assert.match(uiSource, /type === "check-result"/);
  assert.match(uiSource, /type === "go-to-result"/);
  // The status bar no longer echoes the navigated row name; it falls back to
  // the active scan summary so users do not see "Selected X" duplication.
  assert.doesNotMatch(uiSource, /Selected \$\{message\.payload\.name\}/);
  assert.match(uiSource, /findingsStatusText\(\)/);
  assert.ok(uiSource.includes('state.pendingChecks[requestId] = "auto-check";\n      move("next");'));
  assert.ok(uiSource.includes('if (action === "auto-check" && !payload.stillMissingVariant)'));
  assert.match(uiSource, /"INPUT", "TEXTAREA", "SELECT"/);
});

test("diagnostic surface keeps excluded cases visible outside the main queue", () => {
  assert.match(uiSource, /excluded or unknown instance/);
  assert.match(uiSource, /id="show-diagnostics" class="link" type="button">Show<\/button>/);
  assert.match(uiSource, /classification !== "missing-variant"/);
  assert.match(uiSource, /const totalExcluded = excluded\.length \+ skippedCount/);
  assert.match(uiSource, /reasonCounts\.set\("skipped nested contents", skippedCount\)/);
  assert.ok(uiSource.includes(`bind("show-diagnostics", () => {
        state.diagnosticsExpanded = true;
        renderWorkspace({ preserveResultsScroll: true });
      });`));
  assert.ok(uiSource.includes(`bind("hide-diagnostics", () => {
        state.diagnosticsExpanded = false;
        renderWorkspace({ preserveResultsScroll: true });
      });`));
  assert.doesNotMatch(uiSource, /renderSkipNote/);
  assert.doesNotMatch(uiSource, /class="skip-note"/);
});

test("long-list UI keeps active work anchored and supports returning to the active row", () => {
  assert.match(uiSource, /class="active-rail"/);
  assert.match(uiSource, /id="return-to-active"/);
  assert.match(uiSource, /id="collapse-all"/);
  assert.match(uiSource, /scrollActiveRowIntoView/);
  assert.match(uiSource, /updateActiveRowVisibility/);
  assert.match(uiSource, /isElementVisibleInside/);
  assert.match(uiSource, /aria-live="polite"/);
});

test("large result groups are chunked by missing signature or parent context", () => {
  assert.match(uiSource, /buildSubgroups/);
  assert.match(uiSource, /group\.items\.length <= 40/);
  assert.match(uiSource, /missingSignature/);
  assert.match(uiSource, /collapsedSubgroups/);
  assert.match(uiSource, /data-subgroup-key/);
  assert.match(uiSource, /collapseAllGroups/);
});

test("active details use a sticky workbench shape with footer confirmation", () => {
  assert.match(uiSource, /details-header/);
  assert.match(uiSource, /details-body/);
  assert.match(uiSource, /details-footer/);
  assert.match(uiSource, /grid-template-rows: auto minmax\(0, 1fr\) auto/);
  assert.match(uiSource, /renderConfirmSwapRow\(item\)/);
});

test("workspace defaults to a larger details pane and supports dragging the split", () => {
  assert.match(uiSource, /resultsWidth: 42/);
  assert.match(uiSource, /grid-template-columns: minmax\(240px, var\(--results-width, 42%\)\) 6px minmax\(320px, 1fr\)/);
  assert.match(uiSource, /id="panel-splitter"/);
  assert.match(uiSource, /setupPanelSplitter/);
  assert.match(uiSource, /cursor: col-resize/);
});

test("scan options resets result state before returning to launch", () => {
  assert.match(uiSource, /state\.findings = \[\]/);
  assert.match(uiSource, /state\.diagnostics = \[\]/);
  assert.match(uiSource, /state\.scanStatus = "idle"/);
});

test("result rows use quieter neutral chips while details retain explicit warning rows", () => {
  assert.match(uiSource, /class="row-chip/);
  assert.match(uiSource, /row-chip\.warning::before/);
  assert.match(uiSource, /row-chip\.danger::before/);
  assert.match(uiSource, /missing-variant-row \$\{tone\}/);
  assert.match(uiSource, /missing-variant-row::before/);
  assert.match(uiSource, /grid-template-columns: minmax\(132px, 168px\) minmax\(0, 1fr\) 112px/);
  assert.match(uiSource, /width: 2px/);
  assert.match(uiSource, /background: var\(--figma-color-bg-secondary\)/);
});

test("unknown dimensions are translated for designer-facing labels", () => {
  assert.match(uiSource, /designerFacingChipName/);
  assert.match(uiSource, /Deleted variant/);
  assert.match(uiSource, /designerFacingChipName\(chip\.name\)/);
});

test("results groups are collapsible and missing dimensions are visually called out", () => {
  assert.match(uiSource, /collapsedGroups/);
  assert.match(uiSource, /data-group-name/);
  assert.match(uiSource, /renderMissingVariantRows/);
  assert.match(uiSource, /missing-variant-row/);
  assert.match(uiSource, /Missing property/);
  assert.match(uiSource, /Missing value/);
  assert.match(uiSource, /missing-dimension/);
  assert.match(uiSource, /missing-value/);
});

test("section headers remain collapsible around the active row without resetting scroll", () => {
  assert.doesNotMatch(uiSource, /groupHasActive \? false/);
  assert.doesNotMatch(uiSource, /subgroup\.active \? false/);
  assert.match(uiSource, /preserveResultsScroll/);
  assert.match(uiSource, /previousScrollTop/);
  assert.match(uiSource, /renderWorkspace\(\{ preserveResultsScroll: true \}\)/);
  assert.match(uiSource, /state\.collapsedSubgroups\[subgroup\.key\] = false/);
  assert.doesNotMatch(uiSource, /\.group-header \{\n\s+position: sticky/);
});

test("whole-file checklist includes select all and deselect all controls", () => {
  assert.match(uiSource, /id="select-all-pages"/);
  assert.match(uiSource, /id="deselect-all-pages"/);
  assert.match(uiSource, /Select all/);
  assert.match(uiSource, /Deselect all/);
  assert.match(uiSource, /state\.selectedPageIds = new Set\(state\.launch\.pages\.map/);
});

test("launch screen removes redundant chrome and gives the page picker room", () => {
  const codeSource = fs.readFileSync(path.join(__dirname, "../code.js"), "utf8");
  assert.match(uiSource, /\.app\.launch-mode \.topbar,\n\s+\.app\.loading-mode \.topbar \{\n\s+display: none;/);
  assert.match(uiSource, /app\.classList\.add\("launch-mode"\)/);
  assert.match(uiSource, /app\.classList\.remove\("launch-mode"\)/);
  assert.match(uiSource, /grid-template-rows: auto auto minmax\(0, auto\) auto;/);
  assert.match(uiSource, /min-height: 220px;/);
  assert.match(uiSource, /max-height: min\(320px, calc\(100vh - 330px\)\)/);
  assert.match(uiSource, /\.launch-footer \{\n\s+position: sticky;\n\s+bottom: 0;/);
  assert.match(uiSource, /align-content: start;/);
  assert.match(uiSource, /requestLaunchResize/);
  assert.match(uiSource, /windowSize\.minHeight/);
  assert.match(uiSource, /minHeight: 420/);
  assert.match(uiSource, /defaultHeight: 680/);
  assert.match(uiSource, /launchScanSummary/);
  assert.match(codeSource, /PLUGIN_SIZE = \{ width: 720, height: 680 \}/);
  assert.match(codeSource, /MIN_PLUGIN_SIZE = \{ width: 520, height: 420 \}/);
});

test("startup shows only a dedicated loading screen before launch state arrives", () => {
  assert.match(uiSource, /renderLoading\(\);\n\s+parent\.postMessage/);
  assert.match(uiSource, /if \(!state\.launch\) \{\n\s+renderLoading\(\);/);
  assert.match(uiSource, /\.app\.loading-mode \.topbar \{\n\s+display: none;/);
  assert.match(uiSource, /class="loading-screen"/);
  assert.match(uiSource, /aria-busy="true"/);
  assert.match(uiSource, /Loading file/);
  assert.match(uiSource, /Preparing pages before scan options appear\./);
});

test("scan startup stays on the dedicated loading screen until completion", () => {
  assert.match(uiSource, /state\.loadingTitle = "Loading instances"/);
  assert.match(uiSource, /state\.loadingDetail = "Checking instances before results appear\."/);
  assert.match(uiSource, /else if \(state\.scanStatus === "scanning"\) \{\n\s+renderLoading\(\);/);
  assert.ok(uiSource.includes(`if (message.type === "scan-progress") {
        appendFindings(message.payload.findings);`));
  assert.ok(uiSource.includes(`status.textContent = state.loadingDetail;
        render();
      }`));
  assert.match(uiSource, /state\.loadingDetail = `Scanning \$\{message\.payload\.rootIndex\}/);
});

test("scanner traversal can stream before collecting the whole tree", () => {
  const root = node("PAGE", "root", [
    node("FRAME", "frame", [
      node("INSTANCE", "first"),
      node("FRAME", "nested", [
        node("INSTANCE", "second")
      ])
    ])
  ]);
  const traversal = createTraversalState([root]);

  assert.equal(takeTraversalStep(traversal, 0).candidate, null);
  assert.equal(takeTraversalStep(traversal, 0).candidate, null);
  assert.equal(takeTraversalStep(traversal, 0).candidate.node.name, "first");
  assert.ok(traversal.stack.length > 0);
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

function node(type, name, children) {
  const fakeNode = {
    type,
    name,
    children: children || []
  };

  for (const child of fakeNode.children) {
    child.parent = fakeNode;
  }

  return fakeNode;
}
