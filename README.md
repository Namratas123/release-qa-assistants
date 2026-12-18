# Store Release QA Assistant

A multi-store Release & Quality Engineering assistant built with **TensorPass AI Connect** (`@tensorpass/aiconnect-elements`) and a stateless **MCP server** (`/api/mcp`).

Visitors connect their own AI account through AI Wallet (Chrome / Firefox / TensorPass app) or OpenRouter and query store checklists or audit a release candidate — with zero AI inference cost to the site.

## Features

- **AI Connect Web Components:** `<aiconnect-search>`, `<aiconnect-chat variant="panel">`, and `<aiconnect-chat variant="popup">` wired to `/api/mcp`.
- **MCP Server Card Discovery:** Publishes `<link rel="mcp" href="/mcp/server-card">` and `/mcp/server-card` (`application/mcp-server-card+json`).
- **3 Read-Only MCP Tools (`/api/mcp`):**
  - `list_stores` — Chrome Web Store, Firefox Add-ons (AMO), Apple App Store, and Google Play
  - `get_store_checklist` — submission checklist & common reviewer rejection causes per store
  - `audit_release_readiness` — checks SemVer format, all 5 required locales (including Hebrew & Arabic RTL), reproducible builds, signed CI artifacts, and cross-browser E2E coverage
- **5 Locales + Dark Theme:** `en`, `fr`, `he` (RTL), `ar` (RTL), `zh`, plus light/dark `--aic-*` tokens.
- **Automated Quality Gates:** Node `node:test` MCP contract tests + Playwright E2E suite (Chromium & Firefox, desktop & `390px` mobile, LTR & RTL) running in GitHub Actions CI.

## Local Verification

Requires Node.js 26+:

```bash
npm ci
npm test
npx playwright install chromium firefox
npm run e2e
npm start
```

Open `http://localhost:4700` with AI Wallet installed in Chrome or Firefox.