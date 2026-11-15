// A small driver for headless Chrome over the DevTools protocol, plus a static
// server for the repo. It has no dependencies: Node's built-in WebSocket and
// http are enough for what the end-to-end tests need (evaluate, click, press
// a key, take a screenshot).
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const REPO_ROOT = path.join(__dirname, "../..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};
const KEYS = {
  Space: { key: " ", code: "Space", keyCode: 32, text: " " },
  Enter: { key: "Enter", code: "Enter", keyCode: 13, text: "\r" },
  Tab: { key: "Tab", code: "Tab", keyCode: 9 },
  Escape: { key: "Escape", code: "Escape", keyCode: 27 },
  ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
  ArrowDown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
  ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
  ArrowRight: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 }
};
const MODIFIERS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };

function findChrome() {
  return CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate)) || null;
}

// `pluginRoot` serves code.js and ui.html from another checkout, so the same
// harness can capture "before" screenshots of an older build.
function startStaticServer(pluginRoot) {
  const server = http.createServer((request, response) => {
    const urlPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const isPluginFile = urlPath === "/code.js" || urlPath === "/ui.html";
    const filePath = path.join(isPluginFile && pluginRoot ? pluginRoot : REPO_ROOT, urlPath);
    if (!(isPluginFile || filePath.startsWith(REPO_ROOT)) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    response.end(fs.readFileSync(filePath));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

// `options.chromePath` names the browser to launch instead of looking for one.
async function launchBrowser(options) {
  const chromePath = (options && options.chromePath) || findChrome();
  if (!chromePath) {
    return null;
  }

  const server = await startStaticServer(options && options.pluginRoot);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcv-e2e-"));
  const chrome = spawn(chromePath, [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--window-size=1400,1300",
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });

  // Stops everything launchBrowser started. Used when the tests finish and
  // when startup fails: a server left listening keeps the test process alive.
  const shutDown = async () => {
    if (chrome.pid && chrome.exitCode === null && chrome.signalCode === null) {
      chrome.kill();
      await new Promise((resolve) => chrome.once("exit", resolve));
    }
    // Wait for the server to be gone, not just asked to go.
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    try {
      // Chrome's helper processes can still be writing for a moment.
      fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch (error) {
      // A leftover temporary profile is not a test failure.
    }
  };

  let connection = null;
  try {
    const debuggerUrl = await new Promise((resolve, reject) => {
      let stderr = "";
      const timer = setTimeout(() => reject(new Error(`Chrome did not start: ${stderr}`)), 15000);
      const fail = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      chrome.stderr.on("data", (chunk) => {
        stderr += chunk;
        const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      chrome.once("exit", () => fail(new Error(`Chrome exited early: ${stderr}`)));
      chrome.once("error", fail);
    });
    connection = await connect(debuggerUrl);
  } catch (error) {
    await shutDown();
    throw error;
  }

  return {
    origin,
    async open(urlPath) {
      const { targetId } = await connection.send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await connection.send("Target.attachToTarget", { targetId, flatten: true });
      const page = createPage(connection, sessionId);
      await page.send("Page.enable");
      await page.send("Runtime.enable");
      // Headless pages are not focused by default; without this, focus and
      // keyboard events behave as if the window were in the background.
      await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await page.send("Page.navigate", { url: origin + urlPath });
      await page.waitFor(() => Boolean(document.getElementById("plugin-ui")), { inHost: true });
      await page.waitFor(() => document.readyState === "complete" && Boolean(document.getElementById("main")));
      return page;
    },
    async close() {
      connection.close();
      await shutDown();
    }
  };
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const pending = new Map();
    let nextId = 1;
    let closed = false;

    socket.addEventListener("open", () => {
      resolve({
        send(method, params, sessionId) {
          if (closed) {
            return Promise.reject(new Error(`${method}: the connection to Chrome closed`));
          }
          const id = nextId++;
          const message = { id, method, params: params || {} };
          if (sessionId) {
            message.sessionId = sessionId;
          }
          socket.send(JSON.stringify(message));
          return new Promise((resolveSend, rejectSend) => {
            pending.set(id, { resolve: resolveSend, reject: rejectSend, method });
          });
        },
        close() {
          socket.close();
        }
      });
    });
    socket.addEventListener("error", () => reject(new Error("Could not connect to Chrome")));
    // Chrome has gone away, or the tests are done. Nothing still waiting will
    // be answered now, so fail it rather than leave a test hanging on it.
    socket.addEventListener("close", () => {
      closed = true;
      for (const waiter of pending.values()) {
        waiter.reject(new Error(`${waiter.method}: the connection to Chrome closed`));
      }
      pending.clear();
    });
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      const waiter = pending.get(message.id);
      if (!waiter) {
        return;
      }
      pending.delete(message.id);
      if (message.error) {
        waiter.reject(new Error(`${waiter.method}: ${message.error.message}`));
      } else {
        waiter.resolve(message.result);
      }
    });
  });
}

function createPage(connection, sessionId) {
  const page = {
    send(method, params) {
      return connection.send(method, params, sessionId);
    },

    // Runs `fn` in the harness page (the stand-in for Figma's main thread).
    // The fake Figma API is `figma`; test hooks are on `figma.__harness`.
    host(fn, ...args) {
      return evaluate(`(${fn})(...${JSON.stringify(args)})`);
    },

    // Runs `fn` inside the plugin panel (the iframe showing ui.html).
    ui(fn, ...args) {
      const source = `(${fn})(...${JSON.stringify(args)})`;
      return evaluate(`document.getElementById("plugin-ui").contentWindow.eval(${JSON.stringify(source)})`);
    },

    async waitFor(fn, options) {
      const settings = options || {};
      const timeout = settings.timeout || 4000;
      const args = settings.args || [];
      const started = Date.now();
      let lastError = null;
      while (Date.now() - started < timeout) {
        try {
          const value = settings.inHost ? await page.host(fn, ...args) : await page.ui(fn, ...args);
          if (value) {
            return value;
          }
        } catch (error) {
          lastError = error;
        }
        await sleep(20);
      }
      throw new Error(`Timed out waiting for ${settings.label || fn}${lastError ? ` (${lastError.message})` : ""}`);
    },

    text(selector) {
      return page.ui((sel) => {
        const element = document.querySelector(sel);
        return element ? element.textContent.replace(/\s+/g, " ").trim() : null;
      }, selector);
    },

    // A real mouse click, so focus and the mousedown/mouseup pairing behave
    // as they do for a person. It lands on the element's center, or
    // `options.fromLeft` pixels in from its left edge.
    async click(selector, options) {
      const point = await page.pointOn(selector, options);
      await page.pressAt(point, 1);
    },

    // A double-click: two presses at one spot, the second flagged as the
    // second click of the gesture, as the operating system would flag it. The
    // spot is fixed before the first press, because that press may redraw
    // what is under the pointer.
    async doubleClick(selector, options) {
      const point = await page.pointOn(selector, options);
      await page.pressAt(point, 1);
      await page.pressAt(point, 2);
    },

    async pointOn(selector, options) {
      const fromLeft = options && options.fromLeft !== undefined ? options.fromLeft : null;
      const point = await page.ui(async (sel, offset) => {
        // Flush any queued postMessage resize (for example returning from the
        // 960px workspace to 480px Scan options) before reading coordinates.
        await new Promise((resolve) => setTimeout(resolve, 0));
        const element = document.querySelector(sel);
        if (!element) {
          return null;
        }
        element.scrollIntoView({ block: "nearest" });
        const rect = element.getBoundingClientRect();
        const frame = window.frameElement.getBoundingClientRect();
        return {
          x: frame.left + window.frameElement.clientLeft + rect.left + (offset === null ? rect.width / 2 : offset),
          y: frame.top + window.frameElement.clientTop + rect.top + rect.height / 2
        };
      }, selector, fromLeft);
      if (!point) {
        throw new Error(`Cannot click ${selector}: not found`);
      }
      return point;
    },

    async pressAt(point, clickCount) {
      const base = { x: point.x, y: point.y, button: "left", clickCount };
      await page.send("Input.dispatchMouseEvent", Object.assign({ type: "mouseMoved" }, base, { button: "none", clickCount: 0 }));
      await page.send("Input.dispatchMouseEvent", Object.assign({ type: "mousePressed" }, base));
      await page.send("Input.dispatchMouseEvent", Object.assign({ type: "mouseReleased" }, base));
    },

    // Presses a key in whatever has focus. `name` is a key in KEYS or a
    // single character; modifiers is a list such as ["meta"].
    async key(name, modifiers) {
      const definition = KEYS[name] || {
        key: name,
        code: `Key${name.toUpperCase()}`,
        keyCode: name.toUpperCase().charCodeAt(0),
        text: name
      };
      const modifierBits = (modifiers || []).reduce((bits, modifier) => bits | MODIFIERS[modifier], 0);
      const base = {
        key: definition.key,
        code: definition.code,
        windowsVirtualKeyCode: definition.keyCode,
        nativeVirtualKeyCode: definition.keyCode,
        modifiers: modifierBits
      };
      // With Cmd/Ctrl/Alt held a key press types nothing.
      const typesText = definition.text && !(modifierBits & (MODIFIERS.meta | MODIFIERS.ctrl | MODIFIERS.alt));
      await page.send("Input.dispatchKeyEvent", Object.assign({ type: typesText ? "keyDown" : "rawKeyDown" }, base, typesText ? { text: definition.text } : {}));
      await page.send("Input.dispatchKeyEvent", Object.assign({ type: "keyUp" }, base));
    },

    // Holds a key down long enough to auto-repeat `repeats` times.
    async holdKey(name, repeats) {
      const definition = KEYS[name];
      const base = {
        key: definition.key,
        code: definition.code,
        windowsVirtualKeyCode: definition.keyCode,
        nativeVirtualKeyCode: definition.keyCode
      };
      const down = Object.assign({ type: definition.text ? "keyDown" : "rawKeyDown" }, base, definition.text ? { text: definition.text } : {});
      await page.send("Input.dispatchKeyEvent", down);
      for (let index = 0; index < repeats; index += 1) {
        await page.send("Input.dispatchKeyEvent", Object.assign({}, down, { autoRepeat: true }));
        await sleep(30);
      }
      await page.send("Input.dispatchKeyEvent", Object.assign({ type: "keyUp" }, base));
    },

    // Gives the panel keyboard focus without focusing any control, like
    // clicking an empty part of it.
    focusPanel() {
      return page.ui(() => {
        window.focus();
        if (document.activeElement && document.activeElement !== document.body) {
          document.activeElement.blur();
        }
        return true;
      });
    },

    async screenshot(filePath) {
      const clip = await page.host(() => {
        const rect = document.getElementById("plugin-ui").getBoundingClientRect();
        return { x: rect.left, y: rect.top, width: rect.width, height: rect.height, scale: 2 };
      });
      const { data } = await page.send("Page.captureScreenshot", { format: "png", clip });
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, Buffer.from(data, "base64"));
      return filePath;
    }
  };

  async function evaluate(expression) {
    const result = await page.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error(details.exception && details.exception.description ? details.exception.description : details.text);
    }
    return result.result.value;
  }

  return page;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { findChrome, launchBrowser, sleep };
