// A fake of the slice of the Figma plugin API that code.js uses. It lets the
// real code.js and the real ui.html run together in a browser, wired through
// postMessage the way Figma wires them, so tests can drive the panel end to end.
//
// It models only what the plugin reads or writes. Where real Figma behavior
// was not confirmed (undo grouping, multiplayer), the fake records the call in
// `figma.__harness.log` instead of pretending to emulate it.
(function () {
  const CONTAINER_TYPES = new Set([
    "DOCUMENT",
    "PAGE",
    "FRAME",
    "GROUP",
    "SECTION",
    "COMPONENT",
    "COMPONENT_SET",
    "INSTANCE",
    "BOOLEAN_OPERATION"
  ]);

  // Figma's published values for the light theme. Only the variables the
  // panel uses are listed.
  const LIGHT_THEME = `:root {
    --figma-color-bg: #ffffff;
    --figma-color-bg-secondary: #f5f5f5;
    --figma-color-bg-tertiary: #e6e6e6;
    --figma-color-bg-hover: #f5f5f5;
    --figma-color-bg-pressed: #f5f5f5;
    --figma-color-bg-selected: #e5f4ff;
    --figma-color-bg-disabled: #d9d9d9;
    --figma-color-bg-brand: #0d99ff;
    --figma-color-bg-brand-hover: #007be5;
    --figma-color-bg-brand-pressed: #007be5;
    --figma-color-bg-warning: #ffcd29;
    --figma-color-bg-warning-tertiary: #fff1c2;
    --figma-color-bg-danger: #f24822;
    --figma-color-bg-danger-tertiary: #ffe2e0;
    --figma-color-text: rgba(0, 0, 0, 0.9);
    --figma-color-text-secondary: rgba(0, 0, 0, 0.5);
    --figma-color-text-tertiary: rgba(0, 0, 0, 0.3);
    --figma-color-text-disabled: rgba(0, 0, 0, 0.3);
    --figma-color-text-onbrand: #ffffff;
    --figma-color-text-ondisabled: #ffffff;
    --figma-color-text-warning: #b86200;
    --figma-color-text-danger: #dc3412;
    --figma-color-icon-secondary: rgba(0, 0, 0, 0.5);
    --figma-color-border: #e6e6e6;
    --figma-color-border-selected: #0d99ff;
    --figma-color-border-disabled: #e6e6e6;
    --figma-color-border-warning: #ffcd29;
    --figma-color-border-danger: #f24822;
  }`;

  // A valid 24x12 RGBA PNG swatch with a transparent 1px margin so headless
  // Chrome decodes real image dimensions and transparency over the stage.
  const PREVIEW_PNG_BYTES = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
    0, 0, 0, 24, 0, 0, 0, 12, 8, 6, 0, 0, 0, 120, 48, 125,
    117, 0, 0, 0, 31, 73, 68, 65, 84, 120, 156, 99, 224, 157, 249, 159,
    129, 150, 24, 198, 248, 79, 35, 60, 106, 193, 168, 5, 163, 22, 208, 211,
    2, 154, 97, 0, 234, 41, 180, 227, 229, 84, 35, 75, 0, 0, 0, 0,
    73, 69, 78, 68, 174, 66, 96, 130
  ]);

  let nextNodeNumber = 1;
  const nodesById = new Map();
  const listeners = { selectionchange: [], currentpagechange: [] };
  const harness = {
    log: [],
    // When set, every main-component read waits for this promise. Tests use it
    // to hold a scan open while they press Cancel or a shortcut.
    inspectionGate: null,
    holdInspections() {
      if (harness.inspectionGate) {
        return;
      }
      let release;
      const promise = new Promise((resolve) => {
        release = resolve;
      });
      harness.inspectionGate = { promise, release };
    },
    releaseInspections() {
      const gate = harness.inspectionGate;
      harness.inspectionGate = null;
      harness.readsUntilHold = null;
      if (gate) {
        gate.release();
      }
    },
    // Lets `count` more main-component reads through, then holds the rest.
    // Healthy variants are classified without a main-component read, so they
    // do not use up the count. Missing main components do: the scan reads
    // theirs once, for the name the excluded list groups them by.
    readsUntilHold: null,
    holdInspectionsAfter(count) {
      harness.readsUntilHold = count;
    },
    // While held, setCurrentPageAsync does not finish, so a Go to answers
    // late, as it can in Figma when it has to switch pages.
    pageSwitchGate: null,
    holdPageSwitches() {
      let release;
      const promise = new Promise((resolve) => {
        release = resolve;
      });
      harness.pageSwitchGate = { promise, release };
    },
    releasePageSwitches() {
      const gate = harness.pageSwitchGate;
      harness.pageSwitchGate = null;
      if (gate) {
        gate.release();
      }
    },
    // While held, getNodeByIdAsync for a layer with this name does not
    // finish, so whatever the main thread was asked to do with it answers late.
    lookupGate: null,
    holdLookupsOf(name) {
      let release;
      const promise = new Promise((resolve) => {
        release = resolve;
      });
      harness.lookupGate = { name, promise, release };
    },
    releaseLookups() {
      const gate = harness.lookupGate;
      harness.lookupGate = null;
      if (gate) {
        gate.release();
      }
    },
    exportGate: null,
    holdExportsOf(name) {
      let release;
      const promise = new Promise((resolve) => {
        release = resolve;
      });
      harness.exportGate = { name: name || "*", promise, release };
    },
    releaseExports() {
      const gate = harness.exportGate;
      harness.exportGate = null;
      if (gate) {
        gate.release();
      }
    },
    failNextExport: null,
    // The next getNodeByIdAsync for a layer with this name throws, once.
    failLookupOf: null,
    // The next findAllWithCriteria call throws this message, once. A scan
    // builds its component set index first, so this fails the whole scan.
    failNextFind: null,
    // The next swapComponent call throws this message, once.
    failNextSwap: null,
    // The next check of a node (classification) throws this message, once.
    failNextMainComponentRead: null,
    // Run once, at the start of the next getNodeByIdAsync: lets a test change
    // the file while the main thread is in the middle of a lookup.
    beforeNextLookup: null,
    uiSize: null,
    // A layer on the current page, by name. Component sets on other pages
    // often share a name with their instances.
    layer(name) {
      return window.figma.currentPage.findOne((node) => node.name === name);
    },
    componentSet(name) {
      return window.figma.root.findOne((node) => node.type === "COMPONENT_SET" && node.name === name);
    },
    selectionNames() {
      return window.figma.currentPage.selection.map((node) => node.name);
    },
    // How many re-checks the panel has asked for that are not answered yet.
    checksPending() {
      const asked = harness.received("check-occurrences").reduce((count, message) => count + message.checks.length, 0);
      return asked - harness.posted("check-result").length;
    },
    // The first read of an instance's variant after the next swap throws this
    // message: the swap goes through, and looking at it again fails.
    failReadAfterNextSwap: null,
    failNextVariantRead: null,
    // Messages the main thread posted to the panel, by type.
    posted(type) {
      return harness.log.filter((entry) => entry.type === "main-message" && entry.message.type === type).map((entry) => entry.message);
    },
    // Messages the panel sent to the main thread, by type.
    received(type) {
      return harness.log.filter((entry) => entry.type === "ui-message" && entry.message.type === type).map((entry) => entry.message);
    },
    find(name) {
      for (const node of nodesById.values()) {
        if (node.name === name && !node.removed) {
          return node;
        }
      }
      return null;
    },
    findAll(name) {
      return Array.from(nodesById.values()).filter((node) => node.name === name && !node.removed);
    },
    swaps() {
      return harness.log.filter((entry) => entry.type === "swap");
    },
    exports() {
      return harness.log.filter((entry) => entry.type === "export");
    }
  };

  function makeNode(type, name, children, id) {
    const node = {
      id: id || `${Math.ceil(nextNodeNumber / 1000)}:${nextNodeNumber++}`,
      type,
      name,
      width: 88,
      height: 32,
      parent: null,
      removed: false
    };

    if (CONTAINER_TYPES.has(type)) {
      node.children = [];
      // Real leaf layers (text, rectangles, vectors) have neither `children`
      // nor the find methods, which is what makes a naive scan throw on them.
      node.findAll = (predicate) => descendants(node).filter((child) => !predicate || predicate(child));
      node.findOne = (predicate) => descendants(node).find(predicate) || null;
      node.findAllWithCriteria = (criteria) => {
        if (harness.failNextFind) {
          const message = harness.failNextFind;
          harness.failNextFind = null;
          throw new Error(message);
        }
        harness.log.push({ type: "find", types: (criteria.types || []).slice(), on: node.name });
        const types = new Set(criteria.types || []);
        return descendants(node).filter((child) => types.has(child.type));
      };
      for (const child of children || []) {
        append(node, child);
      }
    }

    node.exportAsync = async (settings) => {
      if (harness.exportGate && (harness.exportGate.name === "*" || harness.exportGate.name === node.name)) {
        await harness.exportGate.promise;
      }
      if (harness.failNextExport) {
        const message = harness.failNextExport;
        harness.failNextExport = null;
        throw new Error(message);
      }
      harness.log.push({
        type: "export",
        nodeId: node.id,
        nodeName: node.name,
        settings: JSON.parse(JSON.stringify(settings || {}))
      });
      return PREVIEW_PNG_BYTES.slice();
    };

    node.remove = () => {
      node.removed = true;
      if (node.parent) {
        node.parent.children = node.parent.children.filter((child) => child !== node);
      }
      node.parent = null;
    };

    nodesById.set(node.id, node);
    return node;
  }

  function append(parent, child) {
    child.parent = parent;
    parent.children.push(child);
    return child;
  }

  function descendants(node) {
    const found = [];
    for (const child of node.children || []) {
      found.push(child);
      for (const nested of descendants(child)) {
        found.push(nested);
      }
    }
    return found;
  }

  const builders = {
    // `options.divider` sets the flag Figma gives a page it draws as a
    // divider. Leave it out to build a page without the flag.
    page(name, children, options) {
      const page = makeNode("PAGE", name, children);
      if (options && options.divider) {
        page.isPageDivider = true;
      }
      let selection = [];
      Object.defineProperty(page, "selection", {
        get() {
          return selection.slice();
        },
        set(nodes) {
          selection = Array.from(nodes);
          harness.log.push({ type: "selection", pageName: page.name, nodeIds: selection.map((node) => node.id) });
          emit("selectionchange");
        }
      });
      return page;
    },
    frame(name, children) {
      return makeNode("FRAME", name, children);
    },
    section(name, children) {
      return makeNode("SECTION", name, children);
    },
    text(name) {
      return makeNode("TEXT", name);
    },
    rectangle(name) {
      return makeNode("RECTANGLE", name);
    },
    vector(name) {
      return makeNode("VECTOR", name);
    },
    // A component set whose variants are described by property maps:
    // componentSet("Badge", [{ Size: "md", Type: "Pill" }, ...]).
    componentSet(name, variants, options) {
      const definitions = {};
      const children = variants.map((properties) => {
        const variantName = Object.keys(properties).map((key) => `${key}=${properties[key]}`).join(", ");
        const component = makeNode("COMPONENT", variantName);
        component.variantProperties = Object.assign({}, properties);
        component.remote = false;
        for (const key of Object.keys(properties)) {
          if (!definitions[key]) {
            definitions[key] = { type: "VARIANT", variantOptions: [] };
          }
          if (!definitions[key].variantOptions.includes(properties[key])) {
            definitions[key].variantOptions.push(properties[key]);
          }
        }
        return component;
      });
      const set = makeNode("COMPONENT_SET", name, children);
      const extraDefinitions = options && options.extraDefinitions ? options.extraDefinitions : {};
      set.componentPropertyDefinitions = Object.assign({}, definitions, extraDefinitions);
      Object.defineProperty(set, "defaultVariant", {
        get() {
          return set.children[0] || null;
        }
      });
      return set;
    },
    // A variant that was deleted from its set: Figma keeps it as a parentless
    // component named "Set name/value/value".
    orphanVariant(name) {
      const component = makeNode("COMPONENT", name);
      component.remote = false;
      return component;
    },
    // A component published from a library: parentless in this file, remote.
    remoteComponent(name) {
      const component = makeNode("COMPONENT", name);
      component.remote = true;
      return component;
    },
    // options.main: the main component node. options.missingMain: reading the
    // instance throws the way Figma does for a missing main component. With
    // both, the main component can still be read, as an instance of a
    // component set that has errors is assumed to allow; this has not been
    // checked in Figma.
    // options.nested: number of nested instances to place inside it.
    // options.inside: nested instances with a main component of their own,
    // as [{ name, main }]. `id` is for those nested instances only.
    instance(name, options, id) {
      const settings = options || {};
      const instance = makeNode("INSTANCE", name, null, id);
      let main = settings.main || null;
      Object.defineProperty(instance, "variantProperties", {
        get() {
          if (harness.failNextVariantRead) {
            const message = harness.failNextVariantRead;
            harness.failNextVariantRead = null;
            throw new Error(message);
          }
          if (settings.missingMain) {
            throw new Error("Component set for node has existing errors");
          }
          if (main && main.parent && main.parent.type === "COMPONENT_SET") {
            return Object.assign({}, main.variantProperties);
          }
          return null;
        }
      });
      Object.defineProperty(instance, "componentProperties", {
        get() {
          if (settings.missingMain) {
            throw new Error("Component set for node has existing errors");
          }
          return {};
        }
      });
      instance.getMainComponentAsync = async () => {
        if (harness.readsUntilHold !== null) {
          if (harness.readsUntilHold <= 0) {
            harness.holdInspections();
          } else {
            harness.readsUntilHold -= 1;
          }
        }
        if (harness.inspectionGate) {
          await harness.inspectionGate.promise;
        }
        if (harness.failNextMainComponentRead) {
          const message = harness.failNextMainComponentRead;
          harness.failNextMainComponentRead = null;
          throw new Error(message);
        }
        return main;
      };
      instance.swapComponent = (component) => {
        if (harness.failNextSwap) {
          const message = harness.failNextSwap;
          harness.failNextSwap = null;
          throw new Error(message);
        }
        harness.log.push({ type: "swap", nodeId: instance.id, nodeName: instance.name, componentId: component.id, componentName: component.name });
        main = component;
        if (harness.failReadAfterNextSwap) {
          harness.failNextVariantRead = harness.failReadAfterNextSwap;
          harness.failReadAfterNextSwap = null;
        }
      };
      instance.__setMain = (component) => {
        main = component;
      };
      // Mends (false) or breaks (true) the instance the way a fixed or
      // broken component set would.
      instance.__setMissingMain = (value) => {
        settings.missingMain = value;
      };
      for (let index = 0; index < (settings.nested || 0); index += 1) {
        // Layers inside an instance get compound "I…;…" ids in Figma.
        const nested = makeNode("INSTANCE", `${name} nested ${index + 1}`, null, `I${instance.id};9:${index + 1}`);
        nested.getMainComponentAsync = async () => null;
        Object.defineProperty(nested, "variantProperties", { get: () => null });
        append(instance, nested);
      }
      (settings.inside || []).forEach((nested, index) => {
        append(instance, builders.instance(nested.name, { main: nested.main }, `I${instance.id};7:${index + 1}`));
      });
      for (let index = 0; index < (settings.layers || 0); index += 1) {
        append(instance, makeNode("TEXT", `${name} layer ${index + 1}`, null, `I${instance.id};8:${index + 1}`));
      }
      return instance;
    }
  };

  function emit(eventName) {
    for (const listener of listeners[eventName] || []) {
      // Figma delivers these after the current task, never synchronously.
      setTimeout(listener, 0);
    }
  }

  function createFigma(pages) {
    const root = makeNode("DOCUMENT", "Document", pages);
    let currentPage = pages[0];
    let uiFrame = null;

    const figma = {
      root,
      skipInvisibleInstanceChildren: false,
      get currentPage() {
        return currentPage;
      },
      set currentPage(page) {
        currentPage = page;
        harness.log.push({ type: "page", pageName: page.name });
        emit("currentpagechange");
      },
      async setCurrentPageAsync(page) {
        if (harness.pageSwitchGate) {
          await harness.pageSwitchGate.promise;
        }
        figma.currentPage = page;
      },
      async loadAllPagesAsync() {},
      async getNodeByIdAsync(id) {
        if (harness.beforeNextLookup) {
          const run = harness.beforeNextLookup;
          harness.beforeNextLookup = null;
          run();
        }
        const node = nodesById.get(id);
        if (node && harness.lookupGate && harness.lookupGate.name === node.name) {
          await harness.lookupGate.promise;
        }
        if (node && harness.failLookupOf === node.name) {
          harness.failLookupOf = null;
          throw new Error("Simulated lookup failure");
        }
        return node && !node.removed ? node : null;
      },
      viewport: {
        scrollAndZoomIntoView(nodes) {
          harness.log.push({ type: "zoom", nodeIds: nodes.map((node) => node.id) });
        }
      },
      on(eventName, listener) {
        if (!listeners[eventName]) {
          listeners[eventName] = [];
        }
        listeners[eventName].push(listener);
      },
      off(eventName, listener) {
        listeners[eventName] = (listeners[eventName] || []).filter((candidate) => candidate !== listener);
      },
      commitUndo() {
        harness.log.push({ type: "commit-undo" });
      },
      showUI(html, options) {
        uiFrame = document.createElement("iframe");
        uiFrame.id = "plugin-ui";
        uiFrame.src = "/ui.html";
        uiFrame.style.border = "1px solid #ccc";
        // Figma rounds the panel's corners; the resize grip is drawn to match.
        uiFrame.style.borderRadius = "13px";
        setUiSize(options.width, options.height);
        // With `themeColors: true` Figma injects its color variables into the
        // panel. These are stand-ins for the light theme, for screenshots only.
        uiFrame.addEventListener("load", () => {
          const style = uiFrame.contentDocument.createElement("style");
          style.textContent = LIGHT_THEME;
          uiFrame.contentDocument.head.appendChild(style);
        });
        document.body.appendChild(uiFrame);
      },
      ui: {
        onmessage: null,
        postMessage(message) {
          harness.log.push({ type: "main-message", message: JSON.parse(JSON.stringify(message)) });
          if (uiFrame && uiFrame.contentWindow) {
            // Structured clone, as Figma does: the panel never shares objects
            // with the main thread, while typed arrays such as PNG bytes stay intact.
            const cloned = typeof structuredClone === "function"
              ? structuredClone(message)
              : JSON.parse(JSON.stringify(message));
            uiFrame.contentWindow.postMessage({ pluginMessage: cloned }, "*");
          }
        },
        resize(width, height) {
          harness.log.push({ type: "resize", width, height });
          setUiSize(width, height);
        }
      },
      __harness: harness
    };

    function setUiSize(width, height) {
      harness.uiSize = { width, height };
      uiFrame.width = width;
      uiFrame.height = height;
    }

    window.addEventListener("message", (event) => {
      const message = event.data && event.data.pluginMessage;
      if (message && uiFrame && event.source === uiFrame.contentWindow && figma.ui.onmessage) {
        harness.log.push({ type: "ui-message", message });
        figma.ui.onmessage(message);
      }
    });

    return figma;
  }

  window.FakeFigma = { builders, createFigma, harness };
})();
