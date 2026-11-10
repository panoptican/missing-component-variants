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

test("a request still waiting when the browser goes away fails instead of hanging", async (t) => {
  const browser = await launchBrowser();
  if (!browser) {
    t.skip("Chrome not found. Set CHROME_PATH to run this test.");
    return;
  }
  const page = await browser.open("/tests/harness/index.html?scenario=basic");

  // A request Chrome will never answer.
  const never = page.host(() => new Promise(() => {}));
  const outcome = Promise.race([
    never.then(() => "answered", (error) => `failed: ${error.message}`),
    sleep(3000).then(() => "still waiting")
  ]);
  await browser.close();

  assert.match(await outcome, /^failed: .*connection to Chrome closed/);
});
