const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  buildMissingVariantChips,
  isComponentSetError,
  isOrphanVariantComponent,
  isVirtualInstanceOverrideNode,
  mapOrphanVariantParts,
  orphanNameSplits,
  pickOrphanSplit,
  scoreClosestVariant,
  sortOccurrences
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

test("maps orphan variant parts using variant property definition order", () => {
  const parsed = orphanNameSplits("Button/.primary/.large/enabled").pop();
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

test("repair workflow UI requires explicit confirmation and handles post-swap reinspection", () => {
  // Explicit confirmation is enforced via an inline two-step pendingSwap state
  // rather than window.confirm so the prompt lives inside the plugin chrome.
  assert.doesNotMatch(uiSource, /window\.confirm/);
  assert.match(uiSource, /state\.pendingSwap/);
  // Two presses: "Swap instance" arms it, "Confirm swap" applies it.
  assert.match(uiSource, />Swap instance<\/button>/);
  assert.match(uiSource, />Confirm swap<\/button>/);
  assert.match(uiSource, /id="cancel-swap"/);
  assert.match(uiSource, /type: "repair-occurrence"/);
  assert.match(uiSource, /type === "repair-result"/);
  assert.ok(uiSource.includes("payload.stillMissingVariant"));
  assert.ok(uiSource.includes("Applied. Use Cmd+Z to undo."));
  assert.match(uiSource, /nextUnresolvedIdAfter/);
});

test("active occurrence defaults to the suggested replacement without bypassing confirmation", () => {
  assert.match(uiSource, /function selectSuggestedVariantForActive/);
  assert.ok(uiSource.includes("state.selectedVariantId = item && item.suggestedVariantId ? item.suggestedVariantId : null;"));
  assert.ok(uiSource.includes("selectSuggestedVariantForActive();"));
  assert.match(uiSource, /state\.pendingSwap = null/);
  assert.match(uiSource, /return `\$\{toggleDone\}<button class="primary swap-button" id="repair" type="button">Swap instance<\/button>`/);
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
  assert.match(uiSource, /"INPUT", "TEXTAREA", "SELECT"/);
});

test("diagnostic surface keeps excluded cases visible outside the main queue", () => {
  assert.match(uiSource, /excluded or unknown instance/);
  assert.match(uiSource, /id="show-diagnostics" class="link" type="button">Show<\/button>/);
  assert.doesNotMatch(uiSource, /renderSkipNote/);
  assert.doesNotMatch(uiSource, /class="skip-note"/);
});

test("the active occurrence is described once, in the details pane, with its actions", () => {
  // The details pane does not scroll with the list, so its header keeps the
  // active occurrence in view. The list no longer repeats it in a rail.
  assert.doesNotMatch(uiSource, /active-rail/);
  assert.match(uiSource, /<div class="details-header">/);
  assert.match(uiSource, /id="go-to"/);
  assert.match(uiSource, /id="nav-previous"/);
  assert.match(uiSource, /id="nav-next"/);
  assert.match(uiSource, /id="toggle-done"/);
  assert.match(uiSource, /id="collapse-all"/);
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

test("active details use a header, a scrolling body, and a footer for the decision", () => {
  assert.match(uiSource, /renderDetailsHeader\(item\)/);
  assert.match(uiSource, /details-body/);
  assert.match(uiSource, /details-footer/);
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

test("result rows use quieter neutral chips while the details mark only what is missing", () => {
  assert.match(uiSource, /class="row-chip/);
  assert.match(uiSource, /row-chip\.warning::before/);
  assert.match(uiSource, /row-chip\.danger::before/);
  assert.match(uiSource, /class="compare-row reference-row"/);
  assert.match(uiSource, /\.tag\.warning/);
  assert.match(uiSource, /\.tag\.danger/);
  assert.match(uiSource, /chip\.status === "ok"\n\s+\? ""/);
});

test("unknown dimensions are translated for designer-facing labels", () => {
  assert.match(uiSource, /designerFacingChipName/);
  assert.match(uiSource, /Deleted variant/);
  assert.match(uiSource, /designerFacingChipName\(chip\.name\)/);
});

test("results groups are collapsible and missing dimensions are visually called out", () => {
  assert.match(uiSource, /collapsedGroups/);
  assert.match(uiSource, /data-group-name/);
  assert.match(uiSource, /renderReferenceRow/);
  assert.match(uiSource, /reference-row/);
  assert.match(uiSource, /Missing property/);
  assert.match(uiSource, /Missing value/);
  assert.match(uiSource, /missing-dimension/);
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
  assert.match(uiSource, /windowSize\.launchHeight/);
  assert.match(uiSource, /minHeight: 360/);
  assert.match(uiSource, /launchWidth: 800/);
  assert.match(uiSource, /launchHeight: 480/);
  assert.match(uiSource, /defaultWidth: 800/);
  assert.match(uiSource, /defaultHeight: 480/);
  assert.match(uiSource, /launchScanSummary/);
  assert.match(codeSource, /PLUGIN_SIZE = \{ width: 800, height: 480 \}/);
  assert.match(codeSource, /MIN_PLUGIN_SIZE = \{ width: 520, height: 360 \}/);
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
