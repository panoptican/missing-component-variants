figma.showUI(__html__, { width: 920, height: 680, themeColors: true });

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

const SKIP_INSTANCE_CHILDREN = true;

figma.ui.onmessage = async (message) => {
  if (message.type === "inspect-selection") {
    await inspectSelection();
    return;
  }

  if (message.type === "swap-instance") {
    await swapInstance(message.instanceId, message.componentId);
  }
};

async function inspectSelection() {
  await figma.loadAllPagesAsync();
  const selection = figma.currentPage.selection;

  if (selection.length === 0) {
    figma.ui.postMessage({
      type: "inspection-result",
      payload: {
        diagnostics: [],
        skippedInstanceChildren: 0,
        selectionCount: 0,
        error: "Select one or more nodes, then run Inspect selection."
      }
    });
    return;
  }

  const scan = [];
  const skipped = { instanceChildren: 0 };

  for (const node of selection) {
    collectInspectableNodes(node, scan, skipped, true);
  }

  const diagnostics = [];
  for (const node of scan) {
    diagnostics.push(await inspectNode(node));
  }

  figma.ui.postMessage({
    type: "inspection-result",
    payload: {
      diagnostics,
      skippedInstanceChildren: skipped.instanceChildren,
      selectionCount: selection.length,
      error: null
    }
  });
}

function collectInspectableNodes(node, results, skipped, isRootSelection) {
  if (node.type === "INSTANCE") {
    results.push(node);

    if (SKIP_INSTANCE_CHILDREN) {
      skipped.instanceChildren += countChildren(node);
      return;
    }
  }

  if (!("children" in node)) {
    return;
  }

  if (!SCANNABLE_TYPES.has(node.type) && !isRootSelection) {
    return;
  }

  for (const child of node.children) {
    collectInspectableNodes(child, results, skipped, false);
  }
}

async function inspectNode(node) {
  const diagnostic = baseDiagnostic(node);

  if (node.type !== "INSTANCE") {
    diagnostic.classification = "not-instance";
    diagnostic.repairPossible = "no";
    return diagnostic;
  }

  const mainResult = await getMainComponentResult(node);
  diagnostic.mainComponent = mainResult;

  if (!mainResult.ok || !mainResult.component) {
    diagnostic.classification = "missing-main-component-or-inaccessible";
    diagnostic.repairPossible = "no";
    return diagnostic;
  }

  diagnostic.associatedComponent = summarizeNode(mainResult.component);
  diagnostic.componentSet = summarizeComponentSet(mainResult.component.parent);
  diagnostic.componentPropertyDefinitions = getComponentPropertyDefinitions(mainResult.component.parent);
  diagnostic.siblingVariants = getSiblingVariants(mainResult.component.parent);
  diagnostic.validVariantMatches = getValidVariantMatches(node, diagnostic.siblingVariants);

  if (isOrphanVariantComponent(mainResult.component)) {
    const parsedVariantName = parseOrphanVariantName(mainResult.component.name);
    const componentSet = parsedVariantName ? findComponentSetByName(parsedVariantName.componentSetName) : null;
    const parsedVariant = parsedVariantName
      ? mapOrphanVariantParts(parsedVariantName, componentSet)
      : null;

    diagnostic.orphanVariant = parsedVariant;
    diagnostic.componentSet = summarizeComponentSet(componentSet);
    diagnostic.componentPropertyDefinitions = getComponentPropertyDefinitions(componentSet);
    diagnostic.siblingVariants = getSiblingVariants(componentSet);
    diagnostic.validVariantMatches = parsedVariant
      ? getValidVariantMatchesFromProperties(parsedVariant.variantProperties, diagnostic.siblingVariants)
      : [];
    diagnostic.classification = "missing-variant";
    diagnostic.repairPossible = diagnostic.siblingVariants.length > 0 ? "yes" : "unknown";
    return diagnostic;
  }

  if (!diagnostic.componentSet) {
    diagnostic.classification = "healthy-instance-without-component-set";
    diagnostic.repairPossible = "no";
    return diagnostic;
  }

  if (diagnostic.validVariantMatches.length > 0) {
    diagnostic.classification = "healthy-instance";
    diagnostic.repairPossible = "no";
    return diagnostic;
  }

  if (Object.keys(diagnostic.variantProperties || {}).length === 0) {
    diagnostic.classification = "unknown-no-variant-properties";
    diagnostic.repairPossible = diagnostic.siblingVariants.length > 0 ? "unknown" : "no";
    return diagnostic;
  }

  diagnostic.classification = "possible-missing-variant";
  diagnostic.repairPossible = diagnostic.siblingVariants.length > 0 ? "yes" : "unknown";
  return diagnostic;
}

function baseDiagnostic(node) {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    page: figma.currentPage.name,
    parentChain: getParentChain(node),
    componentProperties: readPlain(() => node.componentProperties || null),
    variantProperties: readPlain(() => node.variantProperties || null),
    mainComponent: null,
    associatedComponent: null,
    componentSet: null,
    componentPropertyDefinitions: null,
    siblingVariants: [],
    validVariantMatches: [],
    orphanVariant: null,
    classification: "unknown",
    repairPossible: "unknown"
  };
}

async function getMainComponentResult(instance) {
  try {
    const component = await instance.getMainComponentAsync();
    return {
      ok: true,
      component: component || null,
      summary: component ? summarizeNode(component) : null,
      error: null
    };
  } catch (error) {
    return {
      ok: false,
      component: null,
      summary: null,
      error: error && error.message ? error.message : String(error)
    };
  }
}

function summarizeNode(node) {
  if (!node) {
    return null;
  }

  return {
    id: node.id,
    name: node.name,
    type: node.type,
    parentId: node.parent ? node.parent.id : null,
    parentName: node.parent ? node.parent.name : null,
    parentType: node.parent ? node.parent.type : null,
    variantProperties: readPlain(() => node.variantProperties || null)
  };
}

function summarizeComponentSet(node) {
  if (!node || node.type !== "COMPONENT_SET") {
    return null;
  }

  return {
    id: node.id,
    name: node.name,
    type: node.type,
    defaultVariant: node.defaultVariant ? summarizeNode(node.defaultVariant) : null,
    childCount: node.children.length,
    variantGroupProperties: readPlain(() => node.variantGroupProperties || null)
  };
}

function getComponentPropertyDefinitions(node) {
  if (!node || !("componentPropertyDefinitions" in node)) {
    return null;
  }

  return readPlain(() => node.componentPropertyDefinitions);
}

function getSiblingVariants(node) {
  if (!node || node.type !== "COMPONENT_SET") {
    return [];
  }

  return node.children
    .filter((child) => child.type === "COMPONENT")
    .map((component) => ({
      id: component.id,
      name: component.name,
      variantProperties: readPlain(() => component.variantProperties || null)
    }));
}

function getValidVariantMatches(instance, siblingVariants) {
  const instanceProperties = readPlain(() => instance.variantProperties || {}) || {};

  if (instanceProperties.error) {
    return [];
  }

  const propertyNames = Object.keys(instanceProperties);

  if (propertyNames.length === 0) {
    return [];
  }

  return siblingVariants.filter((variant) => {
    const variantProperties = variant.variantProperties || {};
    return propertyNames.every((name) => variantProperties[name] === instanceProperties[name]);
  });
}

function getValidVariantMatchesFromProperties(properties, siblingVariants) {
  if (!properties || properties.error) {
    return [];
  }

  const propertyNames = Object.keys(properties || {});

  if (propertyNames.length === 0) {
    return [];
  }

  return siblingVariants.filter((variant) => {
    const variantProperties = variant.variantProperties || {};
    return propertyNames.every((name) => variantProperties[name] === properties[name]);
  });
}

function isOrphanVariantComponent(component) {
  return component && component.type === "COMPONENT" && !component.parent && component.name.includes("/");
}

function parseOrphanVariantName(name) {
  const parts = name.split("/");

  if (parts.length < 2) {
    return null;
  }

  return {
    componentSetName: parts[0],
    rawVariantValues: parts.slice(1),
    variantProperties: {}
  };
}

function mapOrphanVariantParts(parsedVariantName, componentSet) {
  if (!componentSet) {
    return parsedVariantName;
  }

  const definitions = getComponentPropertyDefinitions(componentSet) || {};
  if (definitions.error) {
    return parsedVariantName;
  }

  const variantPropertyNames = Object.keys(definitions).filter((propertyName) => {
    return definitions[propertyName] && definitions[propertyName].type === "VARIANT";
  });

  const variantProperties = {};
  for (let index = 0; index < variantPropertyNames.length; index += 1) {
    variantProperties[variantPropertyNames[index]] = parsedVariantName.rawVariantValues[index];
  }

  return {
    componentSetName: parsedVariantName.componentSetName,
    rawVariantValues: parsedVariantName.rawVariantValues,
    variantProperties
  };
}

function findComponentSetByName(name) {
  for (const page of figma.root.children) {
    const match = page.findOne((node) => node.type === "COMPONENT_SET" && node.name === name);

    if (match) {
      return match;
    }
  }

  return null;
}

async function swapInstance(instanceId, componentId) {
  try {
    const instance = await figma.getNodeByIdAsync(instanceId);
    const component = await figma.getNodeByIdAsync(componentId);

    if (!instance || instance.type !== "INSTANCE") {
      throw new Error("Target node is no longer an instance.");
    }

    if (!component || component.type !== "COMPONENT") {
      throw new Error("Replacement node is no longer a component.");
    }

    const before = await inspectNode(instance);
    instance.swapComponent(component);
    const after = await inspectNode(instance);

    figma.ui.postMessage({
      type: "swap-result",
      payload: {
        ok: true,
        before,
        after
      }
    });
  } catch (error) {
    figma.ui.postMessage({
      type: "swap-result",
      payload: {
        ok: false,
        error: error && error.message ? error.message : String(error)
      }
    });
  }
}

function getParentChain(node) {
  const chain = [];
  let current = node.parent;

  while (current) {
    chain.push({
      id: current.id,
      name: current.name,
      type: current.type
    });
    current = current.parent;
  }

  return chain;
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

function clonePlain(value) {
  if (value === null || value === undefined) {
    return value;
  }

  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error) {
    return {
      error: error && error.message ? error.message : String(error)
    };
  }
}

function readPlain(readValue) {
  try {
    return clonePlain(readValue());
  } catch (error) {
    return {
      error: error && error.message ? error.message : String(error)
    };
  }
}
