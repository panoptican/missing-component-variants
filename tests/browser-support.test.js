// Tests for the end-to-end test driver itself.
const test = require("node:test");
const assert = require("node:assert/strict");

const { launchBrowser, sleep } = require("./support/browser.js");

test("a browser that fails to start is cleaned up, so the test run can end", async () => {
  // Node stands in for a browser that exits at once: it rejects Chrome's flags.
  await assert.rejects(launchBrowser({ chromePath: process.execPath }), /exited early/);

  // An open server would keep the test process alive for good. Node releases
  // a closed server's handle a moment after close() reports back, so allow it
  // that moment.
  const deadline = Date.now() + 2000;
  while (process.getActiveResourcesInfo().includes("TCPServerWrap") && Date.now() < deadline) {
    await sleep(20);
  }
  assert.equal(process.getActiveResourcesInfo().includes("TCPServerWrap"), false, "the static server is closed");
});
