const PLUGIN_SIZE = { width: 560, height: 440 };
const MIN_PLUGIN_SIZE = { width: 520, height: 420 };
const MAX_PLUGIN_SIZE = { width: 1200, height: 900 };
const SCAN_BATCH_SIZE = 20;
const SCANNABLE_TYPES = new Set([
  "BOOLEAN_OPERATION",
  "COMPONENT",
  "COMPONENT_SET",
  "FRAME",
  "GROUP",
  "INSTANCE",
  "PAGE",
  "SECTION"
]);
const MEANINGFUL_PARENT_TYPES = new Set(["FRAME", "SECTION", "COMPONENT", "COMPONENT_SET", "PAGE"]);

let activeScan = null;

if (typeof figma !== "undefined") {
  figma.showUI(__html__, { width: PLUGIN_SIZE.width, height: PLUGIN_SIZE.height, themeColors: true });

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
      if (activeScan) {
        activeScan.canceled = true;
      }
      return;
    }

    if (message.type === "resize-plugin") {
      resizePlugin(message.width, message.height);
      return;
    }

    if (message.type === "go-to-node") {
      await goToNode(message.nodeId);
      return;
    }

    if (message.type === "check-occurrence") {
      await checkOccurrence(message.requestId, message.nodeId);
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

async function postLaunchState() {
  await figma.loadAllPagesAsync();
  figma.ui.postMessage({
    type: "launch-state",
    payload: {
      selectionCount: figma.currentPage.selection.length,
      currentPageId: figma.currentPage.id,
      pages: figma.root.children.map((page) => ({
        id: page.id,
        name: page.name
      }))
    }
  });
}

function startScan(payload) {
  const scan = {
    id: Date.now(),
    canceled: false,
    scope: payload.scope,
    pageIds: payload.pageIds || []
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
  });
}

async function runScan(scan) {
  const roots = getScanRoots(scan.scope, scan.pageIds);
  const findings = [];
  const diagnostics = [];
  let scannedCount = 0;
  let skippedInstanceChildren = 0;
  let order = 0;
  let pendingFindings = [];
  setSkipInvisibleInstanceChildren(true);
  const scanContext = {
    componentSetsByName: buildComponentSetIndex(),
    componentSetSummaryById: {},
    siblingVariantsById: {}
  };

  figma.ui.postMessage({
    type: "scan-started",
    payload: {
      scanId: scan.id,
      scannedCount,
      rootCount: roots.length,
      skippedInstanceChildren,
      scope: scan.scope
    }
  });
  await waitForUi();

  for (let rootIndex = 0; rootIndex < roots.length; rootIndex += 1) {
    if (scan.canceled) {
      figma.ui.postMessage({
        type: "scan-canceled",
        payload: {
          scanId: scan.id,
          findings,
          diagnostics,
          skippedInstanceChildren
        }
      });
      return;
    }

    postScanProgress(scan.id, [], scannedCount, rootIndex + 1, roots.length, skippedInstanceChildren, getNodeLabel(roots[rootIndex]));
    await waitForUi();

    const candidates = getScanCandidates(roots[rootIndex], order);
    order += candidates.length;
    skippedInstanceChildren += candidates.skippedNestedInstances;

    for (let index = 0; index < candidates.length; index += 1) {
      if (scan.canceled) {
        figma.ui.postMessage({
          type: "scan-canceled",
          payload: {
            scanId: scan.id,
            findings,
            diagnostics,
            skippedInstanceChildren
          }
        });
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
        postScanProgress(scan.id, pendingFindings, scannedCount, rootIndex + 1, roots.length, skippedInstanceChildren, getNodeLabel(roots[rootIndex]), getNodeLabel(candidates[index].node));
        pendingFindings = [];
        await waitForUi();
      }
    }
  }

  const sortedFindings = sortOccurrences(findings);
  figma.ui.postMessage({
    type: "scan-complete",
    payload: {
      scanId: scan.id,
      findings: sortedFindings,
      diagnostics,
      skippedInstanceChildren,
      scannedCount,
      rootCount: roots.length
    }
  });
}

function getScanRoots(scope, pageIds) {
  if (scope === "selection") {
    return Array.from(figma.currentPage.selection);
  }

  if (scope === "current-page") {
    return [figma.currentPage];
  }

  const selected = new Set(pageIds || []);
  return figma.root.children.filter((page) => selected.has(page.id));
}

function collectScanNodes(roots) {
  const nodes = [];
  const skipped = { instanceChildren: 0 };
  let order = 0;

  for (const root of roots) {
    walkScanNode(root, true);
  }

  return {
    nodes,
    skippedInstanceChildren: skipped.instanceChildren
  };

  function walkScanNode(node, isRoot) {
    if (node.type === "INSTANCE") {
      nodes.push({ node, order });
      order += 1;
      skipped.instanceChildren += countChildren(node);
      return;
    }

    if (!("children" in node)) {
      return;
    }

    if (!isRoot && !SCANNABLE_TYPES.has(node.type)) {
      return;
    }

    for (const child of node.children) {
      walkScanNode(child, false);
    }
  }
}

function getScanCandidates(root, firstOrder) {
  const matches = [];
  const rawMatches = root.type === "INSTANCE"
    ? [root]
    : findInstances(root);
  let skippedNestedInstances = 0;

  for (let index = 0; index < rawMatches.length; index += 1) {
    const node = rawMatches[index];
    if (node !== root && hasInstanceAncestorBeforeRoot(node, root)) {
      skippedNestedInstances += 1;
    } else {
      matches.push({
        node,
        order: firstOrder + matches.length
      });
      skippedNestedInstances += countImmediateChildren(node);
    }
  }

  matches.skippedNestedInstances = skippedNestedInstances;
  return matches;
}

function findInstances(root) {
  if (!("findAllWithCriteria" in root)) {
    return root.findAll((node) => node.type === "INSTANCE");
  }

  return root.findAllWithCriteria({
    types: ["INSTANCE"]
  });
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

function createTraversalState(roots) {
  return {
    stack: roots.slice().reverse().map((node) => ({
      node,
      isRoot: true
    }))
  };
}

function takeTraversalStep(traversal, order) {
  const entry = traversal.stack.pop();
  const node = entry.node;

  if (node.type === "INSTANCE") {
    return {
      candidate: { node, order },
      skippedInstanceChildren: countImmediateChildren(node)
    };
  }

  if (!("children" in node)) {
    return {
      candidate: null,
      skippedInstanceChildren: 0
    };
  }

  if (!entry.isRoot && !SCANNABLE_TYPES.has(node.type)) {
    return {
      candidate: null,
      skippedInstanceChildren: 0
    };
  }

  for (let index = node.children.length - 1; index >= 0; index -= 1) {
    traversal.stack.push({
      node: node.children[index],
      isRoot: false
    });
  }

  return {
    candidate: null,
    skippedInstanceChildren: 0
  };
}

function postScanProgress(scanId, findings, scannedCount, rootIndex, rootCount, skippedInstanceChildren, currentRootName, currentNodeName) {
  figma.ui.postMessage({
    type: "scan-progress",
    payload: {
      scanId,
      findings,
      scannedCount,
      rootIndex,
      rootCount,
      skippedInstanceChildren,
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
    error: classification.error || null
  });

  if (classification.classification !== "missing-variant" || !classification.repairable) {
    return { occurrence: null, diagnostic };
  }

  const suggestion = scoreClosestVariant(classification.missingVariantProperties, classification.siblingVariants, classification.defaultVariantId);
  const occurrence = Object.assign({}, base, {
    classification: "missing-variant",
    confidence: "high",
    componentSet: classification.componentSet,
    missingVariantProperties: classification.missingVariantProperties,
    missingVariantChips: classification.missingVariantChips,
    rawOrphanName: classification.rawOrphanName,
    siblingVariants: classification.siblingVariants,
    suggestedVariantId: suggestion ? suggestion.variant.id : null,
    suggestionExplanation: suggestion ? suggestion.explanation : null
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
    return {
      classification: isComponentSetError(variantProperties.error) ? "missing-main-component" : "unknown",
      repairable: false,
      reason: isComponentSetError(variantProperties.error)
        ? "Excluded because this looks like a missing main component, not a missing variant."
        : "Variant properties could not be read safely.",
      error: variantProperties.error
    };
  }

  if (variantProperties && Object.keys(variantProperties).length > 0) {
    return {
      classification: "healthy-or-nonvariant-instance",
      repairable: false,
      reason: "Variant properties are readable, so this does not match the missing-variant orphan shape."
    };
  }

  const mainResult = await getMainComponentResult(instance);
  if (!mainResult.ok) {
    return {
      classification: isComponentSetError(mainResult.error) ? "missing-main-component" : "unknown",
      repairable: false,
      reason: isComponentSetError(mainResult.error)
        ? "Excluded because this looks like a missing main component, not a missing variant."
        : "Main component could not be read safely.",
      error: mainResult.error
    };
  }

  const component = mainResult.component;
  if (!component) {
    return {
      classification: "missing-main-component",
      repairable: false,
      reason: "Excluded because the instance has no readable main component."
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
          reason: "Excluded because component property reads match Figma's missing-main-component error shape.",
          error
        };
      }
    }

    return {
      classification: "healthy-or-nonvariant-instance",
      repairable: false,
      reason: "Main component is still attached to a component source."
    };
  }

  const parsed = parseOrphanVariantName(component.name);
  if (!parsed) {
    return {
      classification: "unknown",
      repairable: false,
      reason: "Orphan component name did not match the verified variant naming shape.",
      rawOrphanName: component.name
    };
  }

  const componentSet = findComponentSetByName(parsed.componentSetName, scanContext);
  if (!componentSet) {
    return {
      classification: "unknown",
      repairable: false,
      reason: "No component set with the parsed orphan name was found in this file.",
      rawOrphanName: component.name
    };
  }

  const siblingVariants = getSiblingVariants(componentSet, scanContext);
  if (siblingVariants.length === 0) {
    return {
      classification: "unknown",
      repairable: false,
      reason: "The matching component set has no enumerable sibling variants.",
      rawOrphanName: component.name
    };
  }

  const definitions = getVariantDefinitions(componentSet);
  const mapped = mapOrphanVariantParts(parsed, definitions);
  const missingVariantChips = buildMissingVariantChips(mapped, definitions, siblingVariants);
  return {
    classification: "missing-variant",
    repairable: true,
    reason: "High-confidence missing variant: orphan component plus matching component set and valid siblings.",
    rawOrphanName: component.name,
    componentSet: summarizeComponentSet(componentSet, scanContext),
    missingVariantProperties: mapped.variantProperties,
    missingVariantChips,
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

function isComponentSetError(error) {
  return String(error || "").toLowerCase().includes("component set");
}

function isOrphanVariantComponent(component) {
  return component && component.type === "COMPONENT" && !component.parent && component.name.includes("/");
}

function parseOrphanVariantName(name) {
  const parts = String(name || "").split("/");
  if (parts.length < 2 || !parts[0]) {
    return null;
  }

  return {
    componentSetName: parts[0],
    rawVariantValues: parts.slice(1).filter(Boolean)
  };
}

function mapOrphanVariantParts(parsed, definitions) {
  const variantDefinitions = getVariantDefinitionEntries(definitions);
  const variantProperties = {};

  for (let index = 0; index < parsed.rawVariantValues.length; index += 1) {
    const definition = variantDefinitions[index];
    const propertyName = definition ? definition.name : `Unknown dimension ${index + 1}`;
    variantProperties[propertyName] = parsed.rawVariantValues[index];
  }

  return {
    componentSetName: parsed.componentSetName,
    rawVariantValues: parsed.rawVariantValues,
    variantProperties
  };
}

function buildMissingVariantChips(mapped, definitions, siblingVariants) {
  const definitionEntries = getVariantDefinitionEntries(definitions);
  const definitionNames = new Set(definitionEntries.map((entry) => entry.name));
  const validValuesByName = getValidVariantValuesByName(siblingVariants);
  const chips = [];

  for (let index = 0; index < mapped.rawVariantValues.length; index += 1) {
    const definition = definitionEntries[index];
    const name = definition ? definition.name : `Unknown dimension ${index + 1}`;
    const value = mapped.rawVariantValues[index];
    const knownProperty = definitionNames.has(name);
    const validValues = validValuesByName[name] || new Set();
    const knownValue = validValues.size === 0 || validValues.has(value);
    let status = "ok";
    let note = "";

    if (!knownProperty) {
      status = "missing-dimension";
      note = "No current variant property maps to this raw value.";
    } else if (!knownValue) {
      status = "missing-value";
      note = "This value is not present in the current valid variants for this property.";
    }

    chips.push({
      name,
      value,
      status,
      note
    });
  }

  return chips;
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
  if (scanContext && scanContext.componentSetsByName) {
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

  const missingEntries = Object.entries(missingProperties || {});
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
  return {
    variant: winner.variant,
    score: winner.matches,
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

function createQueueState(existingState, incomingOccurrences) {
  const previousDone = existingState && existingState.doneById ? existingState.doneById : {};
  const previousActiveId = existingState ? existingState.activeId : null;
  const occurrences = incomingOccurrences.map((occurrence) => Object.assign({}, occurrence, {
    done: Boolean(previousDone[occurrence.id]),
    stillDetected: Boolean(previousDone[occurrence.id])
  }));
  const hasPreviousActive = occurrences.some((occurrence) => occurrence.id === previousActiveId);

  return {
    occurrences,
    activeId: hasPreviousActive ? previousActiveId : occurrences[0] ? occurrences[0].id : null,
    doneById: occurrences.reduce((doneById, occurrence) => {
      doneById[occurrence.id] = occurrence.done;
      return doneById;
    }, {})
  };
}

function moveQueue(occurrences, activeId, direction) {
  if (occurrences.length === 0) {
    return null;
  }

  const activeIndex = Math.max(0, occurrences.findIndex((item) => item.id === activeId));
  const step = direction === "previous" ? -1 : 1;

  for (let offset = 1; offset <= occurrences.length; offset += 1) {
    const index = (activeIndex + offset * step + occurrences.length) % occurrences.length;
    if (!occurrences[index].done) {
      return occurrences[index].id;
    }
  }

  return activeId || occurrences[0].id;
}

async function goToNode(nodeId) {
  try {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node) {
      figma.ui.postMessage({
        type: "go-to-result",
        payload: { ok: false, nodeId, error: "Node no longer exists." }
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
    figma.ui.postMessage({
      type: "go-to-result",
      payload: {
        ok: true,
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
      payload: { ok: false, nodeId, error: formatError(error) }
    });
  }
}

async function checkOccurrence(requestId, nodeId) {
  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node) {
    figma.ui.postMessage({
      type: "check-result",
      payload: { requestId, nodeId, present: false, stillMissingVariant: false }
    });
    return;
  }

  const classification = await classifyInstance(node);
  figma.ui.postMessage({
    type: "check-result",
    payload: {
      requestId,
      nodeId,
      present: true,
      stillMissingVariant: classification.classification === "missing-variant" && classification.repairable,
      classification: classification.classification
    }
  });
}

async function repairOccurrence(requestId, nodeId, componentId) {
  try {
    const component = await getReplacementComponent(componentId);
    const result = await repairInstanceWithComponent(nodeId, component, figmaRepairDeps());
    figma.ui.postMessage({
      type: "repair-result",
      payload: Object.assign({ requestId }, result)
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

// Bulk swap run: one validated replacement applied across every requested
// occurrence. The UI decides the set (same component set, same missing variant
// signature, unresolved only); this side only guarantees that each node is
// attempted independently and that one failure never stops the rest.
async function repairOccurrences(requestId, nodeIds, componentId) {
  const targetIds = Array.isArray(nodeIds) ? nodeIds : [];

  try {
    const component = await getReplacementComponent(componentId);
    const deps = figmaRepairDeps();
    deps.onProgress = (progress) => {
      figma.ui.postMessage({
        type: "repair-progress",
        payload: Object.assign({ requestId }, progress)
      });
    };
    const results = await runBulkRepair(targetIds, component, deps);
    figma.ui.postMessage({
      type: "repair-occurrences-result",
      payload: Object.assign({ requestId, ok: true, results }, summarizeRepairResults(results))
    });
  } catch (error) {
    // Only the shared precondition (replacement validity) can reach here;
    // per-node failures are captured inside the results instead.
    figma.ui.postMessage({
      type: "repair-occurrences-result",
      payload: {
        requestId,
        ok: false,
        total: targetIds.length,
        resolvedCount: 0,
        stillMissingCount: 0,
        errorCount: targetIds.length,
        results: [],
        error: formatError(error)
      }
    });
  }
}

async function getReplacementComponent(componentId) {
  const component = await figma.getNodeByIdAsync(componentId);
  if (!component || component.type !== "COMPONENT") {
    throw new Error("Replacement variant is no longer available.");
  }
  return component;
}

function figmaRepairDeps() {
  return {
    getNode: (nodeId) => figma.getNodeByIdAsync(nodeId),
    classify: (node) => classifyInstance(node),
    onProgress: () => {},
    yieldToUi: waitForUi
  };
}

// Attempts each target in order and keeps going after any failure. Progress is
// reported before each attempt and the loop yields between nodes so the UI can
// repaint its running state. Every result carries the same shape as a single
// repair-result payload so the UI can reuse one outcome model.
async function runBulkRepair(nodeIds, component, deps) {
  const results = [];
  for (let index = 0; index < nodeIds.length; index += 1) {
    const nodeId = nodeIds[index];
    deps.onProgress({ nodeId, current: index + 1, total: nodeIds.length });
    results.push(await repairInstanceWithComponent(nodeId, component, deps));
    await deps.yieldToUi();
  }
  return results;
}

// The single mutation path shared by single and bulk repair: re-load the node,
// swap it to the replacement, then re-inspect it so the caller learns whether
// the occurrence is actually resolved.
async function repairInstanceWithComponent(nodeId, component, deps) {
  try {
    const node = await deps.getNode(nodeId);
    if (!node || node.type !== "INSTANCE") {
      throw new Error("Target node is no longer an instance.");
    }

    node.swapComponent(component);
    const classification = await deps.classify(node);
    return {
      nodeId,
      ok: true,
      stillMissingVariant: isRepairableMissingVariant(classification)
    };
  } catch (error) {
    return {
      nodeId,
      ok: false,
      stillMissingVariant: false,
      error: formatError(error)
    };
  }
}

function isRepairableMissingVariant(classification) {
  return Boolean(classification) && classification.classification === "missing-variant" && Boolean(classification.repairable);
}

function summarizeRepairResults(results) {
  let resolvedCount = 0;
  let stillMissingCount = 0;
  let errorCount = 0;
  for (const result of results) {
    if (!result.ok) {
      errorCount += 1;
    } else if (result.stillMissingVariant) {
      stillMissingCount += 1;
    } else {
      resolvedCount += 1;
    }
  }
  return {
    total: results.length,
    resolvedCount,
    stillMissingCount,
    errorCount
  };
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

function countChildren(node) {
  if (!("children" in node)) {
    return 0;
  }

  let count = node.children.length;
  for (const child of node.children) {
    count += countChildren(child);
  }
  return count;
}

function countImmediateChildren(node) {
  if (!("children" in node)) {
    return 0;
  }

  return node.children.length;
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
    createTraversalState,
    collectScanNodes,
    createQueueState,
    isComponentSetError,
    isOrphanVariantComponent,
    isVirtualInstanceOverrideNode,
    buildMissingVariantChips,
    mapOrphanVariantParts,
    moveQueue,
    parseOrphanVariantName,
    repairInstanceWithComponent,
    runBulkRepair,
    scoreClosestVariant,
    sortOccurrences,
    summarizeRepairResults,
    takeTraversalStep
  };
}
