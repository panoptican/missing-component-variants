# Launch readiness audit

## Result

The repo is close to Community submission, with two non-code blockers remaining:

- The manifest still uses the development placeholder id until a real Figma-generated plugin id is assigned.
- Final Figma Desktop manual QA and listing media still need to be completed before pressing Publish.

## Automated checks

Run before submission:

```bash
npm test
node --check code.js
node --check tests/core.test.js
node -e 'const fs = require("node:fs"); const html = fs.readFileSync("ui.html", "utf8"); const start = html.indexOf("<script>"); const end = html.lastIndexOf("</script>"); if (start < 0 || end < 0 || end <= start) throw new Error("No inline script found"); new Function(html.slice(start + 8, end));'
git diff --check
```

## Source audit

The shipped plugin code should remain limited to `manifest.json`, `code.js`, and `ui.html`.

Audit checks to repeat before submission:

- `rg -n "fetch\\(|XMLHttpRequest|WebSocket|EventSource|createImageAsync|http://|https://" code.js ui.html manifest.json`
- `rg -n "telemetry|analytics|ads|payment|license|third-party|third party" code.js ui.html manifest.json README.md specs/community-launch.md`
- `rg -n "api key|token|secret|password" .`
- `rg -n "\\.\\.\\.[A-Za-z_$]" code.js ui.html`

Current expected result:

- No network calls.
- No remote assets.
- No telemetry, analytics, ads, payment checks, licensing checks, or third-party account requirements.
- No object or array spread syntax in shipped plugin sources.
- Inline SVG icons in `ui.html` are local markup, not remote assets.
- `innerHTML` is used for rendering plugin UI, with user/file-derived values expected to pass through existing escaping helpers before insertion.

## Known launch constraints

- The plugin is scoped to missing variants only. Missing main components are intentionally excluded.
- Repair uses Figma's native `swapComponent()` behavior. It should be described as careful and undoable, not as guaranteed perfect override preservation.
- Bulk repair should stay out of the first Community submission unless separately verified.
- Private/client screenshots, including Design System file screenshots, should not be used in listing media.
