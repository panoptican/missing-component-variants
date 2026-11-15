// Renders the Community listing assets from the HTML sources in
// community/source with headless Chrome, then scales the icon with sips (macOS).
//
//   node community/render.js
//
// Run community/capture-panel.js first if the panel has changed: the
// thumbnail uses community/source/panel.png.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { findChrome } = require("../tests/support/browser.js");

const SOURCE = path.join(__dirname, "source");
const OUT = path.join(__dirname, "assets");

function shoot(chrome, page, width, height, output) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mcv-render-"));
  try {
    execFileSync(chrome, [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      `--user-data-dir=${profile}`,
      `--window-size=${width},${height}`,
      "--force-device-scale-factor=1",
      "--virtual-time-budget=2000",
      `--screenshot=${output}`,
      "file://" + path.join(SOURCE, page)
    ], { stdio: "ignore" });
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
  console.log(output);
}

function resize(input, size, output) {
  execFileSync("sips", ["-z", String(size), String(size), input, "--out", output], { stdio: "ignore" });
  console.log(output);
}

function main() {
  const chrome = findChrome();
  if (!chrome) {
    throw new Error("Chrome not found. Set CHROME_PATH.");
  }
  fs.mkdirSync(OUT, { recursive: true });

  const icon = path.join(OUT, "icon-512.png");
  shoot(chrome, "icon.html", 512, 512, icon);
  resize(icon, 256, path.join(OUT, "icon@2x.png"));
  resize(icon, 128, path.join(OUT, "icon.png"));

  shoot(chrome, "thumbnail.html", 1920, 1080, path.join(OUT, "thumbnail.png"));
}

main();
