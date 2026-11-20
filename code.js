const PLUGIN_SIZE = { width: 800, height: 480 };
const MIN_PLUGIN_SIZE = { width: 520, height: 360 };
const MAX_PLUGIN_SIZE = { width: 1200, height: 1200 };
const SCAN_BATCH_SIZE = 20;
const MAX_PREVIEW_EXPORT_EDGE = 800;
const MEANINGFUL_PARENT_TYPES = new Set(["FRAME", "SECTION", "COMPONENT", "COMPONENT_SET", "PAGE"]);
// Diagnostic reasons are shown to designers in the excluded-instances table,
// so they are written in plain language, not as internal codes.
const MISSING_MAIN_COMPONENT_REASON = "Main component is missing. Only missing variants can be repaired here.";

let activeScan = null;
// The layers the most recent "Selection" scan covered, and the instance Go to
// last selected. Go to replaces the file's selection with that one instance,
// so a rescan cannot read the selection again; it reuses these roots.
let lastSelectionRootIds = null;
let lastGoToNodeId = null;
// The page the most recent "Current page" scan covered, and the page last
// seen by the main thread so same-page navigation does not fire page-changed.
let lastScannedPageId = null;
let lastObservedPageId = null;

if (typeof figma !== "undefined") {
  figma.showUI(__html__, { width: PLUGIN_SIZE.width, height: PLUGIN_SIZE.height, themeColors: true });
  lastObservedPageId = figma.currentPage ? figma.currentPage.id : null;

  // Scan options shows how many layers are selected and disables "Selection"
  // when none are. Switching pages also notifies the panel so a Current page
  // workspace can automatically scan the newly selected page.
  figma.on("selectionchange", postSelectionState);
  figma.on("currentpagechange", handleCurrentPageChange);

  figma.ui.onmessage = async (message) => {
    if (message.type === "ui-ready") {
      await postLaunchState();
      return;
    }

    if (message.type === "start-scan") {
      startScan(message.payload);
      return;
    }

    if (message.type === "cancel-scan") {
      // Cancel the scan the panel means. A press that arrives after a newer
      // scan has started must not stop the newer one.
      if (activeScan && (message.scanId === undefined || message.scanId === activeScan.id)) {
        activeScan.canceled = true;
      }
      return;
    }

    if (message.type === "restore-scan-selection") {
      await restoreScanSelection();
      return;
    }

    if (message.type === "resize-plugin") {
      resizePlugin(message.width, message.height);
      return;
    }

    if (message.type === "go-to-node") {
      await goToNode(message.nodeId, message.seq);
      return;
    }

    if (message.type === "check-occurrences") {
      await checkOccurrences(message.checks);
      return;
    }

    if (message.type === "repair-occurrence") {
      await repairOccurrence(message.requestId, message.nodeId, message.componentId);
      return;
    }

    if (message.type === "repair-occurrences") {
      await repairOccurrences(message.requestId, message.nodeIds, message.componentId);
      return;
    }

    if (message.type === "preview-variant") {
      await previewVariant(message.requestId, message.componentId);
      return;
    }
  };
}

function resizePlugin(width, height) {
  const nextWidth = clampSize(width, MIN_PLUGIN_SIZE.width, MAX_PLUGIN_SIZE.width);
  const nextHeight = clampSize(height, MIN_PLUGIN_SIZE.height, MAX_PLUGIN_SIZE.height);
  figma.ui.resize(nextWidth, nextHeight);
}

function clampSize(value, min, max) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

// A name made only of hyphens, en dashes, em dashes, asterisks, or spaces.
const DIVIDER_PAGE_NAME = /^(?:-+|\u2013+|\u2014+|\*+|\s+)$/;

// Whether Figma draws this page as a divider in its pages list: an empty page
// whose name is a divider name. Figma's own flag is trusted when it says yes.
// It is not relied on to say no, because the documented flag does not list
// hyphens, which the pages list does draw as a divider. Scan options calls
// this after the pages are loaded, so reading `children` is safe.
function isDividerPage(page) {
  if (page.isPageDivider === true) {
    return true;
  }
  return DIVIDER_PAGE_NAME.test(page.name || "") && (page.children || []).length === 0;
}

async function postLaunchState() {
  await figma.loadAllPagesAsync();
  lastObservedPageId = figma.currentPage ? figma.currentPage.id : null;
  figma.ui.postMessage({
    type: "launch-state",
    payload: {
      selectionCount: figma.currentPage.selection.length,
      currentPageId: figma.currentPage.id,
      pages: figma.root.children.map((page) => ({
        id: page.id,
        name: page.name,
        divider: isDividerPage(page)
      }))
    }
  });
}

function postSelectionState() {
  figma.ui.postMessage({
    type: "selection-state",
    payload: {
      selectionCount: figma.currentPage.selection.length
    }
  });
}

function handleCurrentPageChange() {
  postSelectionState();
  const nextPage = figma.currentPage;
  if (!nextPage || nextPage.id === lastObservedPageId) {
    return;
  }
  lastObservedPageId = nextPage.id;
  figma.ui.postMessage({
    type: "page-changed",
    payload: {
      pageId: nextPage.id,
      pageName: nextPage.name
    }
  });
}

function startScan(payload) {
  if (activeScan) {
    activeScan.canceled = true;
  }
  const scan = {
    // The panel names each scan it asks for and listens only to that one. It
    // also refuses to start a scan while one is running, so "one scan at a
    // time" is the panel's rule and is not enforced a second time here.
    id: payload.scanId !== undefined ? payload.scanId : Date.now(),
    canceled: false,
    scope: payload.scope,
    pageIds: payload.pageIds || [],
    // A rescan repeats the scan before it: the same layers, or the same page,
    // whatever is selected or showing now.
    rescan: Boolean(payload.rescan)
  };
  activeScan = scan;
  runScan(scan).catch((error) => {
    figma.ui.postMessage({
      type: "scan-error",
      payload: {
        scanId: scan.id,
        error: formatError(error)
      }
    });
  }).then(() => {
    if (activeScan === scan) {
      activeScan = null;
    }
  });
}

async function runScan(scan) {
  const roots = await getScanRoots(scan);
  const findings = [];
  const diagnostics = [];
  let scannedCount = 0;
  let skippedNestedInstances = 0;
  let order = 0;
  let pendingFindings = [];
  // Selected layers can overlap (a frame and an instance inside it). Each
  // instance is inspected once, under the first root that reaches it.
  const seenInstances = createSeenInstances();
  setSkipInvisibleInstanceChildren(true);
  const scanContext = createLookupContext();

  // Reports a canceled scan once and tells the caller to stop.
  function stopIfCanceled() {
    if (!scan.canceled) {
      return false;
    }
    figma.ui.postMessage({
      type: "scan-canceled",
      payload: {
        scanId: scan.id,
        // Sorted like a completed scan: the panel lists them as they come.
        findings: sortOccurrences(findings),
        diagnostics,
        skippedNestedInstances,
        scannedCount
      }
    });
    return true;
  }

  figma.ui.postMessage({
    type: "scan-started",
    payload: {
      scanId: scan.id,
      scannedCount,
      rootCount: roots.length,
      skippedNestedInstances,
      scope: scan.scope
    }
  });
  await waitForUi();

  for (let rootIndex = 0; rootIndex < roots.length; rootIndex += 1) {
    if (stopIfCanceled()) {
      return;
    }

    postScanProgress(scan.id, [], scannedCount, rootIndex + 1, roots.length, skippedNestedInstances, getNodeLabel(roots[rootIndex]));
    await waitForUi();

    const candidates = getScanCandidates(roots[rootIndex], order, seenInstances);
    order += candidates.length;
    skippedNestedInstances += candidates.skippedNestedInstances;

    for (let index = 0; index < candidates.length; index += 1) {
      if (stopIfCanceled()) {
        return;
      }

      scannedCount += 1;
      const inspected = await inspectCandidate(candidates[index].node, candidates[index].order, scanContext);

      if (inspected.occurrence) {
        findings.push(inspected.occurrence);
        pendingFindings.push(inspected.occurrence);
      }

      if (inspected.diagnostic) {
        diagnostics.push(inspected.diagnostic);
      }

      if (scannedCount % SCAN_BATCH_SIZE === 0 || pendingFindings.length > 0) {
        postScanProgress(scan.id, pendingFindings, scannedCount, rootIndex + 1, roots.length, skippedNestedInstances, getNodeLabel(roots[rootIndex]), getNodeLabel(candidates[index].node));
        pendingFindings = [];
        await waitForUi();
      }
    }
  }

  if (stopIfCanceled()) {
    return;
  }

  const sortedFindings = sortOccurrences(findings);
  figma.ui.postMessage({
    type: "scan-complete",
    payload: {
      scanId: scan.id,
      findings: sortedFindings,
      diagnostics,
      skippedNestedInstances,
      scannedCount,
      rootCount: roots.length
    }
  });
}

async function getScanRoots(scan) {
  if (scan.scope === "selection") {
    if (scan.rescan && lastSelectionRootIds) {
      const roots = await getNodesByIds(lastSelectionRootIds);
      if (roots.length === 0) {
        throw new Error("The layers from the original selection no longer exist. Choose what to scan again.");
      }
      return roots;
    }

    const roots = Array.from(figma.currentPage.selection);
    lastSelectionRootIds = roots.map((node) => node.id);
    lastGoToNodeId = null;
    return roots;
  }

  if (scan.scope === "current-page") {
    if (scan.rescan && lastScannedPageId) {
      const page = figma.root.children.find((candidate) => candidate.id === lastScannedPageId);
      if (!page) {
        throw new Error("The page that was scanned no longer exists. Choose what to scan again.");
      }
      return [page];
    }

    lastScannedPageId = figma.currentPage.id;
    return [figma.currentPage];
  }

  const selected = new Set(scan.pageIds || []);
  return figma.root.children.filter((page) => selected.has(page.id));
}

async function getNodesByIds(ids) {
  const nodes = [];
  for (const id of ids) {
    const node = await figma.getNodeByIdAsync(id);
    if (node) {
      nodes.push(node);
    }
  }
  return nodes;
}

// Called when the panel returns to scan options after a "Selection" scan.
// Go to left one instance selected; put the scanned layers back so "Selection"
// means what it meant before. Only the plugin's own change is undone: if the
// selection is anything other than the instance Go to chose, the user picked
// it and it stays.
async function restoreScanSelection() {
  try {
    if (!lastSelectionRootIds || !lastGoToNodeId) {
      return;
    }
    const selection = figma.currentPage.selection;
    if (selection.length !== 1 || selection[0].id !== lastGoToNodeId) {
      return;
    }
    const found = await getNodesByIds(lastSelectionRootIds);
    // The lookup takes time. Check again: the user may have selected
    // something else, or changed page, while it ran.
    const current = figma.currentPage.selection;
    if (current.length !== 1 || current[0].id !== lastGoToNodeId) {
      return;
    }
    const roots = found.filter((node) => findPageForNode(node) === figma.currentPage);
    if (roots.length > 0) {
      figma.currentPage.selection = roots;
    }
    lastGoToNodeId = null;
  } catch (error) {
    // Restoring the selection is a convenience; a failure changes nothing.
  }
}

// Which instances a scan has dealt with so far, across roots that may overlap.
// Inspected and skipped are kept apart: an instance skipped as nested inside
// one root must still be inspected if the user also selected it directly.
function createSeenInstances() {
  return { inspected: new Set(), nested: new Set() };
}

function getScanCandidates(root, firstOrder, seen) {
  const matches = [];
  const rawMatches = root.type === "INSTANCE"
    ? [root].concat(findInstances(root))
    : findInstances(root);
  let skippedNestedInstances = 0;

  for (let index = 0; index < rawMatches.length; index += 1) {
    const node = rawMatches[index];

    if (node !== root && hasInstanceAncestorBeforeRoot(node, root)) {
      // Instances inside another instance are not scanned. Count each one
      // once, as an instance; its own layers are not instances.
      if (!seen.inspected.has(node.id) && !seen.nested.has(node.id)) {
        seen.nested.add(node.id);
        skippedNestedInstances += 1;
      }
    } else if (!seen.inspected.has(node.id)) {
      seen.inspected.add(node.id);
      // Counted as skipped under an earlier root, but selected directly, so
      // it is scanned after all and no longer counts as skipped.
      if (seen.nested.delete(node.id)) {
        skippedNestedInstances -= 1;
      }
      matches.push({
        node,
        order: firstOrder + matches.length
      });
    }
  }

  matches.skippedNestedInstances = skippedNestedInstances;
  return matches;
}

function findInstances(root) {
  if ("findAllWithCriteria" in root) {
    return root.findAllWithCriteria({
      types: ["INSTANCE"]
    });
  }

  if (typeof root.findAll === "function") {
    return root.findAll((node) => node.type === "INSTANCE");
  }

  // Leaf layers (text, rectangles, vectors) have no children and no find
  // methods. They cannot contain instances, so a selected one is skipped.
  return [];
}

function hasInstanceAncestorBeforeRoot(node, root) {
  if (isVirtualInstanceOverrideNode(node)) {
    return true;
  }

  return Boolean(node !== root && node.parent && node.parent.type === "INSTANCE");
}

function isVirtualInstanceOverrideNode(node) {
  return Boolean(node && typeof node.id === "string" && (node.id.charAt(0) === "I" || node.id.indexOf(";") >= 0));
}

function setSkipInvisibleInstanceChildren(value) {
  try {
    figma.skipInvisibleInstanceChildren = value;
  } catch (error) {
    // Older runtimes may not expose this optimization.
  }
}

// What classifyInstance needs to find component sets by name: an index built
// with one criteria query per page. Without it every lookup walks the whole
// document, and an orphan name is looked up once for each way it can be split.
// The index is built on first use, because most instances are healthy and
// never need it: a re-check of an instance that was fixed by hand should not
// cost a pass over every page. A context is made fresh for each scan, batch of
// checks, and swap, so a renamed or deleted set is never read from a stale index.
function createLookupContext() {
  return {
    componentSetsByName: null,
    componentSetSummaryById: {},
    siblingVariantsById: {}
  };
}

function buildComponentSetIndex() {
  const index = {};
  for (const page of figma.root.children) {
    const componentSets = "findAllWithCriteria" in page
      ? page.findAllWithCriteria({ types: ["COMPONENT_SET"] })
      : page.findAll((node) => node.type === "COMPONENT_SET");
    for (const componentSet of componentSets) {
      if (!index[componentSet.name]) {
        index[componentSet.name] = componentSet;
      }
    }
  }
  return index;
}

function postScanProgress(scanId, findings, scannedCount, rootIndex, rootCount, skippedNestedInstances, currentRootName, currentNodeName) {
  figma.ui.postMessage({
    type: "scan-progress",
    payload: {
      scanId,
      findings,
      scannedCount,
      rootIndex,
      rootCount,
      skippedNestedInstances,
      currentRootName,
      currentNodeName
    }
  });
}

async function inspectCandidate(node, order, scanContext) {
  const base = buildBaseOccurrence(node, order);
  const classification = await classifyInstance(node, scanContext);
  const diagnostic = Object.assign({}, base, {
    classification: classification.classification,
    reason: classification.reason,
    rawOrphanName: classification.rawOrphanName || null,
    // The component a broken instance last pointed at, so the excluded list
    // can group by it. Only missing main components and unknowns have one.
    componentName: classification.componentName || null,
    error: classification.error || null
  });

  if (classification.classification !== "missing-variant" || !classification.repairable) {
    return { occurrence: null, diagnostic };
  }

  const scored = scoreClosestVariant(classification.missingVariantProperties, classification.siblingVariants, classification.defaultVariantId);
  const suggestion = scored && scored.suggested ? scored : null;
  const occurrence = Object.assign({}, base, {
    classification: "missing-variant",
    confidence: "high",
    componentSet: classification.componentSet,
    missingVariantProperties: classification.missingVariantProperties,
    missingVariantChips: classification.missingVariantChips,
    rawOrphanName: classification.rawOrphanName,
    siblingVariants: classification.siblingVariants,
    suggestedVariantId: suggestion ? suggestion.variant.id : null,
    // The suggestion is chosen for the user only when the deleted variant was
    // fully reconstructed. If some of its values are gone from the set or
    // could not be placed, the suggestion is marked Suggested as a hint and
    // the choice is left to the user: the closest that is left may not be a
    // replacement.
    preselectSuggestion: Boolean(suggestion) && classification.missingVariantComplete,
    suggestionExplanation: suggestion ? suggestion.explanation : null,
    variantMatches: scored ? scored.matchesByVariantId : {},
    variantMatchTotal: scored ? scored.total : 0
  });

  return { occurrence, diagnostic };
}

function buildBaseOccurrence(node, order) {
  const page = findPageForNode(node);
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    pageId: page ? page.id : null,
    pageName: page ? page.name : "Unknown page",
    pageOrder: page ? figma.root.children.indexOf(page) : Number.MAX_SAFE_INTEGER,
    documentOrder: order,
    parentContext: getMeaningfulParent(node),
    breadcrumb: getBreadcrumb(node)
  };
}

async function classifyInstance(instance, scanContext) {
  if (!instance || instance.type !== "INSTANCE") {
    return {
      classification: "not-instance",
      repairable: false,
      reason: "Only component instances can have missing variants."
    };
  }

  const variantProperties = readPlain(() => instance.variantProperties || null);
  if (variantProperties && variantProperties.error) {
    // A broken instance, so it will be listed as excluded. Read its main
    // component once, for the name it is listed under. Healthy instances
    // return below without this read, so a scan pays for it only on the
    // instances it cannot list.
    const lastKnown = await getMainComponentResult(instance);
    return {
      classification: isComponentSetError(variantProperties.error) ? "missing-main-component" : "unknown",
      repairable: false,
      reason: isComponentSetError(variantProperties.error)
        ? MISSING_MAIN_COMPONENT_REASON
        : "Variant properties could not be read.",
      componentName: lastKnown.ok ? componentNameOf(lastKnown.component) : null,
      error: variantProperties.error
    };
  }

  if (variantProperties && Object.keys(variantProperties).length > 0) {
    return {
      classification: "healthy-or-nonvariant-instance",
      repairable: false,
      reason: "Healthy instance."
    };
  }

  const mainResult = await getMainComponentResult(instance);
  if (!mainResult.ok) {
    return {
      classification: isComponentSetError(mainResult.error) ? "missing-main-component" : "unknown",
      repairable: false,
      reason: isComponentSetError(mainResult.error)
        ? MISSING_MAIN_COMPONENT_REASON
        : "Main component could not be read.",
      error: mainResult.error
    };
  }

  const component = mainResult.component;
  if (!component) {
    return {
      classification: "missing-main-component",
      repairable: false,
      reason: MISSING_MAIN_COMPONENT_REASON
    };
  }

  if (!isOrphanVariantComponent(component)) {
    const componentProperties = readPlain(() => instance.componentProperties || {});
    if (componentProperties && componentProperties.error) {
      const error = componentProperties.error;
      if (isComponentSetError(error)) {
        return {
          classification: "missing-main-component",
          repairable: false,
          reason: MISSING_MAIN_COMPONENT_REASON,
          componentName: componentNameOf(component),
          error
        };
      }
    }

    return {
      classification: "healthy-or-nonvariant-instance",
      repairable: false,
      reason: "Healthy instance."
    };
  }

  const splits = orphanNameSplits(component.name);
  if (splits.length === 0) {
    return {
      classification: "unknown",
      repairable: false,
      reason: "Component name does not look like a deleted variant.",
      rawOrphanName: component.name,
      componentName: component.name
    };
  }

  // Every split whose set name exists in this file, longest set name first.
  const candidates = [];
  for (const split of splits) {
    const match = findComponentSetByName(split.componentSetName, scanContext);
    if (match) {
      candidates.push({
        split,
        componentSet: match,
        valueCount: split.rawVariantValues.length,
        propertyCount: getVariantDefinitionEntries(getVariantDefinitions(match)).length
      });
    }
  }

  if (candidates.length === 0) {
    return {
      classification: "unknown",
      repairable: false,
      reason: "No component set with a matching name is in this file.",
      rawOrphanName: component.name,
      componentName: component.name
    };
  }

  const chosen = candidates[pickOrphanSplit(candidates)];
  const parsed = chosen.split;
  const componentSet = chosen.componentSet;

  const siblingVariants = getSiblingVariants(componentSet, scanContext);
  if (siblingVariants.length === 0) {
    return {
      classification: "unknown",
      repairable: false,
      reason: "The matching component set has no variants left to swap to.",
      rawOrphanName: component.name,
      componentName: component.name
    };
  }

  const reconstructed = reconstructMissingVariant(parsed.rawVariantValues, getVariantDefinitions(componentSet), siblingVariants);
  return {
    classification: "missing-variant",
    repairable: true,
    reason: "Missing variant.",
    rawOrphanName: component.name,
    componentSet: summarizeComponentSet(componentSet, scanContext),
    missingVariantProperties: reconstructed.variantProperties,
    missingVariantChips: reconstructed.chips,
    missingVariantComplete: reconstructed.complete,
    siblingVariants,
    defaultVariantId: componentSet.defaultVariant ? componentSet.defaultVariant.id : null
  };
}

async function getMainComponentResult(instance) {
  try {
    const component = await instance.getMainComponentAsync();
    return { ok: true, component: component || null, error: null };
  } catch (error) {
    return { ok: false, component: null, error: formatError(error) };
  }
}

// The name an instance's main component goes by: its component set's name
// for a variant, else its own. A component in a broken set can throw when
// read, and then there is no name to give.
function componentNameOf(component) {
  try {
    if (!component) {
      return null;
    }
    const parent = component.parent;
    if (parent && parent.type === "COMPONENT_SET") {
      return parent.name || null;
    }
    return component.name || null;
  } catch (error) {
    return null;
  }
}

function isComponentSetError(error) {
  return String(error || "").toLowerCase().includes("component set");
}

function isOrphanVariantComponent(component) {
  // A deleted variant survives as a parentless component named
  // "Set name/value/value". A component published from a library is also
  // parentless in this file and may have slashes in its name, but it is
  // healthy, so remote components never count.
  return Boolean(component && component.type === "COMPONENT" && !component.parent && !component.remote && component.name.includes("/"));
}

// Every way to cut an orphan name into a component set name and variant
// values, longest set name first. A set's own name can contain slashes
// ("Buttons/Button"), so the first slash is not always the boundary; trying
// the longest name first lets "Buttons/Button" win over a set named "Buttons".
function orphanNameSplits(name) {
  const parts = String(name || "").split("/");
  const splits = [];

  for (let cut = parts.length - 1; cut >= 1; cut -= 1) {
    const componentSetName = parts.slice(0, cut).join("/");
    if (componentSetName) {
      splits.push({
        componentSetName,
        rawVariantValues: parts.slice(cut).filter(Boolean)
      });
    }
  }

  return splits;
}

// Which candidate split to believe, by index. More than one set name can fit
// an orphan name: "Button/Icon/XL" is set "Button/Icon" with one value, or set
// "Button" with two. Prefer the split with as many values as the set has
// variant properties; when none fits, or several do, the longest set name
// wins. This narrows the ambiguity and cannot remove it: a set whose
// properties changed after the variant was deleted no longer fits its own
// count, and another set may fit by coincidence.
function pickOrphanSplit(candidates) {
  const fitting = candidates.findIndex((candidate) => candidate.valueCount === candidate.propertyCount);
  return fitting >= 0 ? fitting : 0;
}

// Works out which property each value of a deleted variant belonged to. The
// orphan name keeps the values ("Table cell/Text/md/Default") but not the
// property names, and the set may have gained, lost, or reordered properties
// since the variant was deleted.
//
// When there are as many values as variant properties, position is evidence:
//
// 1. A value stays under the property in its position if that property still
//    has it. Two properties can share values (two booleans), and a value can
//    be deleted from one of them and live on under the other. Matching by
//    value alone would then move it to the wrong property, with nothing to
//    show for the mistake.
// 2. A value its own property does not have goes, by value, to the one free
//    property that has it, if no other value wants that property. This reads
//    a set whose properties were reordered. It contradicts position, so it is
//    flagged `offPosition`: a best guess.
// 3. A value no free property has is a missing value of the property in its
//    position.
//
// When the counts differ, properties were added or removed and position says
// nothing. Only step 2 applies, and nothing is flagged.
//
// Anything still unplaced is shown as it is and never guessed.
//
// `complete` is true only when every value sits under a property that still
// has it and position was not contradicted. Otherwise the picture of the
// deleted variant has gaps, and the closest sibling is a hint, not a selection.
function reconstructMissingVariant(rawValues, definitions, siblingVariants) {
  const propertyNames = getVariantDefinitionEntries(definitions).map((entry) => entry.name);
  const valuesByName = getValidVariantValuesByName(siblingVariants);
  const has = (name, value) => Boolean(valuesByName[name]) && valuesByName[name].has(value);
  const countsAgree = rawValues.length === propertyNames.length;
  const taken = new Set();
  const pairs = rawValues.map((value, index) => ({
    value,
    own: countsAgree ? propertyNames[index] : null,
    property: null,
    offPosition: false,
    candidates: propertyNames.filter((name) => has(name, value))
  }));
  const place = (pair, name) => {
    pair.property = name;
    taken.add(name);
  };
  const free = (pair) => pair.candidates.filter((name) => !taken.has(name));
  const unplaced = () => pairs.filter((pair) => !pair.property);
  const wantedByAnother = (name, pair) => unplaced().some((other) => other !== pair && free(other).includes(name));

  for (const pair of pairs) {
    if (pair.own && has(pair.own, pair.value)) {
      place(pair, pair.own);
    }
  }

  // Each placement can settle another value, so repeat until nothing moves.
  let moved = true;
  while (moved) {
    moved = false;
    for (const pair of unplaced()) {
      const options = free(pair);
      if (options.length === 1 && !wantedByAnother(options[0], pair)) {
        place(pair, options[0]);
        pair.offPosition = countsAgree;
        moved = true;
      }
    }
    for (const pair of unplaced()) {
      if (pair.own && free(pair).length === 0 && !taken.has(pair.own) && !wantedByAnother(pair.own, pair)) {
        place(pair, pair.own);
        moved = true;
      }
    }
  }

  const variantProperties = {};
  const chips = pairs.map((pair) => {
    if (!pair.property) {
      const somewhere = pair.candidates.length > 0;
      return {
        name: null,
        value: pair.value,
        status: somewhere ? "ambiguous" : "not-in-set",
        note: somewhere ? `Could be ${pair.candidates.join(" or ")}.` : "",
        offPosition: false,
        candidates: pair.candidates
      };
    }

    variantProperties[pair.property] = pair.value;
    const known = has(pair.property, pair.value);
    let note = known ? "" : `No current variant has ${pair.property}=${pair.value}.`;
    if (pair.offPosition) {
      // The other reading: the value was deleted from the property in its
      // position and only happens to exist under this one.
      note = `By its position this would be ${pair.own}.`;
    }
    return {
      name: pair.property,
      value: pair.value,
      status: known ? "ok" : "missing-value",
      note,
      offPosition: pair.offPosition,
      candidates: pair.candidates
    };
  });

  return {
    variantProperties,
    chips,
    complete: chips.every((chip) => chip.status === "ok" && !chip.offPosition)
  };
}

function getValidVariantValuesByName(siblingVariants) {
  const valuesByName = {};
  for (const variant of siblingVariants || []) {
    const properties = variant.variantProperties || {};
    for (const name of Object.keys(properties)) {
      if (!valuesByName[name]) {
        valuesByName[name] = new Set();
      }
      valuesByName[name].add(properties[name]);
    }
  }
  return valuesByName;
}

function getVariantDefinitionEntries(definitions) {
  return Object.entries(definitions || {})
    .filter(([, definition]) => definition && definition.type === "VARIANT")
    .map(([name, definition]) => ({ name, definition }));
}

function findComponentSetByName(name, scanContext) {
  if (scanContext) {
    if (!scanContext.componentSetsByName) {
      scanContext.componentSetsByName = buildComponentSetIndex();
    }
    return scanContext.componentSetsByName[name] || null;
  }

  for (const page of figma.root.children) {
    const match = page.findOne((node) => node.type === "COMPONENT_SET" && node.name === name);
    if (match) {
      return match;
    }
  }
  return null;
}

function getVariantDefinitions(componentSet) {
  return readPlain(() => componentSet.componentPropertyDefinitions || componentSet.variantGroupProperties || {});
}

function summarizeComponentSet(componentSet, scanContext) {
  if (scanContext && scanContext.componentSetSummaryById && scanContext.componentSetSummaryById[componentSet.id]) {
    return scanContext.componentSetSummaryById[componentSet.id];
  }

  const summary = {
    id: componentSet.id,
    name: componentSet.name,
    defaultVariantId: componentSet.defaultVariant ? componentSet.defaultVariant.id : null,
    childCount: componentSet.children.length
  };

  if (scanContext && scanContext.componentSetSummaryById) {
    scanContext.componentSetSummaryById[componentSet.id] = summary;
  }

  return summary;
}

function getSiblingVariants(componentSet, scanContext) {
  if (scanContext && scanContext.siblingVariantsById && scanContext.siblingVariantsById[componentSet.id]) {
    return scanContext.siblingVariantsById[componentSet.id];
  }

  const definitions = getVariantDefinitions(componentSet);
  const variants = componentSet.children
    .filter((child) => child.type === "COMPONENT")
    .map((component, index) => ({
      id: component.id,
      name: component.name,
      documentOrder: index,
      variantProperties: readPlain(() => component.variantProperties || {}) || {},
      chips: variantPropertiesToChips(readPlain(() => component.variantProperties || {}) || {}, definitions)
    }));

  if (scanContext && scanContext.siblingVariantsById) {
    scanContext.siblingVariantsById[componentSet.id] = variants;
  }

  return variants;
}

function variantPropertiesToChips(properties) {
  return Object.entries(properties || {}).map(([name, value]) => ({ name, value }));
}

function scoreClosestVariant(missingProperties, siblingVariants, defaultVariantId) {
  if (!siblingVariants || siblingVariants.length === 0) {
    return null;
  }

  // Only a value under a property the current variants still have can match
  // anything. Values left over from a deleted property are not counted, or
  // every score would be out of a total nothing can reach.
  const knownValuesByName = getValidVariantValuesByName(siblingVariants);
  const missingEntries = Object.entries(missingProperties || {}).filter(([name]) => Boolean(knownValuesByName[name]));
  const scored = siblingVariants.map((variant, index) => {
    let matches = 0;
    for (const [name, value] of missingEntries) {
      if (variant.variantProperties && variant.variantProperties[name] === value) {
        matches += 1;
      }
    }

    return {
      variant,
      matches,
      isDefault: defaultVariantId && variant.id === defaultVariantId,
      order: typeof variant.documentOrder === "number" ? variant.documentOrder : index
    };
  });

  scored.sort((a, b) => {
    if (b.matches !== a.matches) {
      return b.matches - a.matches;
    }
    if (a.isDefault !== b.isDefault) {
      return a.isDefault ? -1 : 1;
    }
    return a.order - b.order;
  });

  const winner = scored[0];
  const total = missingEntries.length;
  const matchesByVariantId = {};
  for (const entry of scored) {
    matchesByVariantId[entry.variant.id] = entry.matches;
  }
  return {
    variant: winner.variant,
    score: winner.matches,
    // The winner is a suggestion only if it matches something. With no match
    // at all it is just the set's default variant, and offering it as "the
    // closest" would invite swapping to something unrelated.
    suggested: winner.matches > 0,
    // Every sibling's score and what it is out of, for the panel's Match
    // column. Scored here, once, so the column and the suggestion agree.
    total,
    matchesByVariantId,
    explanation: total > 0
      ? `${winner.matches} of ${total} missing variant properties match. Ties prefer the default variant, then document order.`
      : "No reconstructed properties were available. Suggestion falls back to default variant, then document order."
  };
}

function sortOccurrences(occurrences) {
  return occurrences.slice().sort((a, b) => {
    const groupCompare = a.componentSet.name.localeCompare(b.componentSet.name);
    if (groupCompare !== 0) {
      return groupCompare;
    }
    if (a.pageOrder !== b.pageOrder) {
      return a.pageOrder - b.pageOrder;
    }
    return a.documentOrder - b.documentOrder;
  });
}

// `seq` numbers the panel's Go to requests. It is echoed back so the panel can
// tell an answer to an old request from an answer to its latest one.
async function goToNode(nodeId, seq) {
  try {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node) {
      figma.ui.postMessage({
        type: "go-to-result",
        payload: { ok: false, seq, nodeId, error: "Node no longer exists." }
      });
      return;
    }

    const page = findPageForNode(node);
    if (page) {
      if (typeof figma.setCurrentPageAsync === "function") {
        await figma.setCurrentPageAsync(page);
      } else {
        figma.currentPage = page;
      }
    }

    const focusNode = getNavigationFocusNode(node);
    figma.currentPage.selection = [node];
    figma.viewport.scrollAndZoomIntoView([focusNode]);
    figma.currentPage.selection = [node];
    lastGoToNodeId = node.id;
    figma.ui.postMessage({
      type: "go-to-result",
      payload: {
        ok: true,
        seq,
        nodeId,
        name: node.name,
        focusNodeId: focusNode.id,
        focusNodeName: focusNode.name,
        pageName: page ? page.name : null
      }
    });
  } catch (error) {
    figma.ui.postMessage({
      type: "go-to-result",
      payload: { ok: false, seq, nodeId, error: formatError(error) }
    });
  }
}

// Re-inspects listed occurrences for the panel: the one it is leaving, the
// one it has gone to. Each check always gets an answer. A failure is
// reported, because a check that says nothing leaves the panel unable to tell
// "still missing" from "could not look".
async function checkOccurrences(checks) {
  // One index of component sets serves the whole batch.
  let lookup = null;
  for (const check of checks || []) {
    try {
      const node = await figma.getNodeByIdAsync(check.nodeId);
      if (!node) {
        figma.ui.postMessage({
          type: "check-result",
          payload: { requestId: check.requestId, nodeId: check.nodeId, ok: true, present: false, stillMissingVariant: false, classification: null }
        });
        continue;
      }

      lookup = lookup || createLookupContext();
      const classification = await classifyInstance(node, lookup);
      figma.ui.postMessage({
        type: "check-result",
        payload: {
          requestId: check.requestId,
          nodeId: check.nodeId,
          ok: true,
          present: true,
          stillMissingVariant: isRepairableMissingVariant(classification),
          classification: classification.classification
        }
      });
    } catch (error) {
      figma.ui.postMessage({
        type: "check-result",
        payload: { requestId: check.requestId, nodeId: check.nodeId, ok: false, error: formatError(error) }
      });
    }
  }
}

function isRepairableMissingVariant(classification) {
  return classification.classification === "missing-variant" && Boolean(classification.repairable);
}

async function getReplacementComponent(componentId) {
  const component = await figma.getNodeByIdAsync(componentId);
  if (!component || component.type !== "COMPONENT") {
    throw new Error("Replacement variant is no longer available.");
  }
  return component;
}

function figmaRepairDeps(lookup) {
  return {
    getNodeByIdAsync: (nodeId) => figma.getNodeByIdAsync(nodeId),
    classify: (node) => classifyInstance(node, lookup),
    swap: (node, component) => node.swapComponent(component),
    commitUndo: commitUndoStep,
    reportProgress: (payload) => {
      figma.ui.postMessage({
        type: "repair-progress",
        payload
      });
    },
    yieldToUi: () => waitForUi(0)
  };
}

// Reused by both single-occurrence repair and bulk repair so both enforce the
// exact same pre-swap refusal and post-swap verification rules.
async function repairInstanceWithComponent(nodeId, component, deps, options) {
  const opts = options || {};
  try {
    const node = await deps.getNodeByIdAsync(nodeId);
    if (!node || node.type !== "INSTANCE") {
      return {
        nodeId,
        ok: false,
        error: "Target node is no longer an instance."
      };
    }

    // Look again before changing anything. The list is a snapshot of the last
    // scan: the instance may have been fixed by hand since, and a swap would
    // overwrite that fix without warning. A swap only ever repairs something
    // that is a missing variant right now.
    const before = await deps.classify(node);
    if (!isRepairableMissingVariant(before)) {
      return {
        nodeId,
        ok: false,
        refused: true,
        present: true,
        stillMissingVariant: false,
        classification: before.classification
      };
    }

    if (typeof opts.beforeSwap === "function") {
      opts.beforeSwap();
    }
    deps.swap(node, component);
    if (typeof opts.afterSwap === "function") {
      opts.afterSwap();
    }
    if (opts.commitAfterEach && typeof deps.commitUndo === "function") {
      deps.commitUndo();
    }

    // The swap is done. Anything that goes wrong from here is a failure to
    // re-check it, not a failure to repair. Reporting "failed" would invite a
    // retry on an occurrence that is already swapped.
    let stillMissingVariant = false;
    let unverified = false;
    try {
      const after = await deps.classify(node);
      stillMissingVariant = isRepairableMissingVariant(after);
      // Repaired means it reads as healthy now. An instance that cannot be
      // read, or reads as something else, has not been shown to be repaired.
      unverified = !stillMissingVariant && after.classification !== "healthy-or-nonvariant-instance";
    } catch (error) {
      unverified = true;
    }

    return {
      nodeId,
      ok: true,
      swapped: true,
      stillMissingVariant,
      unverified
    };
  } catch (error) {
    return {
      nodeId,
      ok: false,
      error: formatError(error)
    };
  }
}

async function runBulkRepair(nodeIds, component, deps) {
  const ids = Array.isArray(nodeIds) ? nodeIds : [];
  const results = [];
  let preSwapCommitted = false;
  let swappedCount = 0;

  for (let index = 0; index < ids.length; index += 1) {
    const nodeId = ids[index];
    if (typeof deps.reportProgress === "function") {
      deps.reportProgress({
        nodeId,
        current: index + 1,
        total: ids.length
      });
    }
    if (typeof deps.yieldToUi === "function") {
      await deps.yieldToUi();
    }

    // Commit before the first swap so any prior user or plugin edits stay in
    // their own undo step, and commit once after the batch completes so one
    // Cmd+Z undoes the entire bulk swap run without emitting empty undo steps
    // when nothing actually swaps.
    const result = await repairInstanceWithComponent(nodeId, component, deps, {
      commitAfterEach: false,
      beforeSwap: () => {
        if (!preSwapCommitted) {
          preSwapCommitted = true;
          if (typeof deps.commitUndo === "function") {
            deps.commitUndo();
          }
        }
      },
      afterSwap: () => {
        swappedCount += 1;
      }
    });
    results.push(result);
  }

  if (swappedCount > 0 && typeof deps.commitUndo === "function") {
    deps.commitUndo();
  }

  return results;
}

function summarizeRepairResults(results) {
  const list = Array.isArray(results) ? results : [];
  let resolvedCount = 0;
  let refusedHealthyCount = 0;
  let stillMissingCount = 0;
  let unverifiedCount = 0;
  let errorCount = 0;

  for (let index = 0; index < list.length; index += 1) {
    const result = list[index];
    if (result.ok) {
      if (result.stillMissingVariant) {
        stillMissingCount += 1;
      } else if (result.unverified) {
        unverifiedCount += 1;
      } else {
        resolvedCount += 1;
      }
      continue;
    }

    if (result.refused && result.classification === "healthy-or-nonvariant-instance") {
      refusedHealthyCount += 1;
    } else {
      errorCount += 1;
    }
  }

  return {
    total: list.length,
    resolvedCount,
    refusedHealthyCount,
    stillMissingCount,
    unverifiedCount,
    errorCount
  };
}

async function repairOccurrence(requestId, nodeId, componentId) {
  try {
    const component = await getReplacementComponent(componentId);
    const lookup = createLookupContext();
    const deps = figmaRepairDeps(lookup);
    const result = await repairInstanceWithComponent(nodeId, component, deps, {
      commitAfterEach: true
    });

    if (!result.ok) {
      if (result.refused) {
        figma.ui.postMessage({
          type: "repair-result",
          payload: {
            requestId,
            nodeId,
            ok: false,
            refused: true,
            present: true,
            stillMissingVariant: false,
            classification: result.classification
          }
        });
        return;
      }
      throw new Error(result.error);
    }

    figma.ui.postMessage({
      type: "repair-result",
      payload: {
        requestId,
        nodeId,
        // Echoed so the panel can say what the occurrence was swapped to.
        componentId,
        ok: true,
        stillMissingVariant: result.stillMissingVariant,
        unverified: result.unverified
      }
    });
  } catch (error) {
    figma.ui.postMessage({
      type: "repair-result",
      payload: {
        requestId,
        nodeId,
        ok: false,
        error: formatError(error)
      }
    });
  }
}

async function repairOccurrences(requestId, nodeIds, componentId) {
  try {
    const ids = Array.isArray(nodeIds) ? nodeIds : [];
    const component = await getReplacementComponent(componentId);
    const lookup = createLookupContext();
    const deps = figmaRepairDeps(lookup);
    deps.reportProgress = (progress) => {
      figma.ui.postMessage({
        type: "repair-progress",
        payload: {
          requestId,
          nodeId: progress.nodeId,
          current: progress.current,
          total: progress.total
        }
      });
    };

    const results = await runBulkRepair(ids, component, deps);
    const summary = summarizeRepairResults(results);

    figma.ui.postMessage({
      type: "repair-occurrences-result",
      payload: {
        requestId,
        componentId,
        ok: true,
        results,
        summary
      }
    });
  } catch (error) {
    figma.ui.postMessage({
      type: "repair-occurrences-result",
      payload: {
        requestId,
        componentId,
        ok: false,
        error: formatError(error)
      }
    });
  }
}

function buildPreviewExportSettings(width, height) {
  const safeWidth = Number(width) || 0;
  const safeHeight = Number(height) || 0;
  const maxEdge = Math.max(safeWidth, safeHeight);
  if (maxEdge > 0 && maxEdge * 2 > MAX_PREVIEW_EXPORT_EDGE) {
    return {
      format: "PNG",
      constraint: {
        type: safeWidth >= safeHeight ? "WIDTH" : "HEIGHT",
        value: MAX_PREVIEW_EXPORT_EDGE
      }
    };
  }
  return {
    format: "PNG",
    constraint: {
      type: "SCALE",
      value: 2
    }
  };
}

async function inspectVariantPreview(componentId, getNodeById) {
  if (!componentId) {
    return { ok: false, error: "No replacement variant selected." };
  }
  const node = await getNodeById(componentId);
  if (!node || node.removed || node.type !== "COMPONENT") {
    return { ok: false, error: "Replacement variant component could not be found." };
  }
  if (typeof node.exportAsync !== "function") {
    return { ok: false, error: "Preview export is unavailable for this component." };
  }
  const width = Math.round(Number(node.width) || 0);
  const height = Math.round(Number(node.height) || 0);
  const settings = buildPreviewExportSettings(width, height);
  const bytes = await node.exportAsync(settings);
  return {
    ok: true,
    bytes,
    width,
    height
  };
}

async function previewVariant(requestId, componentId) {
  try {
    const result = await inspectVariantPreview(componentId, (id) => figma.getNodeByIdAsync(id));
    figma.ui.postMessage({
      type: "variant-preview-result",
      payload: Object.assign({ requestId, componentId }, result)
    });
  } catch (error) {
    figma.ui.postMessage({
      type: "variant-preview-result",
      payload: {
        requestId,
        componentId,
        ok: false,
        error: formatError(error)
      }
    });
  }
}

// Figma does not commit a plugin's changes to undo history by default: its
// documentation shows one undo taking back two uncommitted plugin actions.
// Committing after each swap (or once around a bulk swap batch) makes that
// action its own undo step, which is what "Use Cmd+Z to undo" promises. This
// follows the documentation; how Cmd+Z behaves in a real file has not been
// checked by hand.
function commitUndoStep() {
  if (typeof figma.commitUndo === "function") {
    figma.commitUndo();
  }
}

function findPageForNode(node) {
  let current = node;
  while (current && current.type !== "PAGE") {
    current = current.parent;
  }
  return current || null;
}

function getMeaningfulParent(node) {
  let current = node.parent;
  while (current) {
    if (MEANINGFUL_PARENT_TYPES.has(current.type)) {
      return {
        id: current.id,
        name: current.name,
        type: current.type
      };
    }
    current = current.parent;
  }
  return null;
}

function getNavigationFocusNode(node) {
  let current = node.parent;
  while (current && current.type !== "PAGE") {
    if (current.type === "COMPONENT" || current.type === "FRAME" || current.type === "SECTION") {
      return current;
    }
    current = current.parent;
  }
  return node;
}

function getNodeLabel(node) {
  return node && node.name ? node.name : "Current scope";
}

function getBreadcrumb(node) {
  const parts = [];
  let current = node;
  while (current) {
    parts.unshift({
      id: current.id,
      name: current.name,
      type: current.type
    });
    current = current.parent;
  }
  return parts;
}

function waitForUi() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function readPlain(readValue) {
  try {
    const value = readValue();
    return value === undefined ? null : JSON.parse(JSON.stringify(value));
  } catch (error) {
    return { error: formatError(error) };
  }
}

function formatError(error) {
  return error && error.message ? error.message : String(error);
}

if (typeof module !== "undefined") {
  module.exports = {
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
  };
}
