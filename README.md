# SiteDoctor

A website auditor that actually checks the website.

SiteDoctor runs a handful of useful checks in Chromium and turns the results into a report you can work through. I wanted something that tells a developer what needs fixing, not just a number out of 100.

![Report from the built-in test site](docs/screenshots/report.png)

## What it does

- Lighthouse performance score and FCP, LCP, CLS, TBT and Speed Index (lab measurements).
- SEO checks against the rendered page.
- Accessibility findings from axe-core, with affected elements.
- Bounded link checks with HTTP status and redirect evidence.
- Desktop, tablet and mobile screenshots and overflow warnings.
- Audit queue, persistent history, report comparison and JSON, CSV and PDF export.

No AI API or account needed.

## Run it locally

Requires Node.js 24+ and a Chromium-compatible browser. On Windows/macOS, install the Playwright browser first:

```bash
npm ci
npx playwright install chromium
npm start
```

Open http://127.0.0.1:3000 and click **Run sample audit**. The included test site has intentional problems (missing metadata, contrast, overflow, a broken link and a restricted redirect).

On Linux, a packaged Chromium fallback is included. If Chromium cannot launch with its sandbox in a restricted container, use the fixture-only mode:

```bash
NO_CHROME_SANDBOX=1 npm start
```

PowerShell equivalent: `$env:NO_CHROME_SANDBOX="1"; npm start`. External hosts are always disabled in this mode.

### Audit an authorized website (experimental, local operator only)

With a working Chromium sandbox, set an explicit hostname allowlist in your shell before starting. Only list sites that you own or have permission to evaluate. Do not deploy this mode publicly. Browser egress protections need independent verification and OS-level isolation before accepting untrusted users. See [security notes](ARCHITECTURE.md).

```powershell
$env:AUDIT_HOSTS="your-site.example"
npm start
```

Set `CHROME_PATH` to a compatible Chromium executable if needed. Cross-origin third-party resources not on the allowlist are blocked, so performance may differ from the normal site.

## Tests

```bash
npm test
npm run test:browser
```

Browser tests run the included local fixture only. On restricted Linux CI, use `NO_CHROME_SANDBOX=1 npm run test:browser`.

## Docker (fixture-only)

```bash
docker compose up --build
```

This Compose configuration uses Linux host networking. On Windows/macOS use native Node setup above unless your Docker engine supports host networking. The container is only intended for the included local test fixture. Reports persist in the configured data volume. Docker build itself has not been run in the development environment.

## How the scores work

- Performance: the actual Lighthouse performance category score, scaled to 100; laboratory conditions only.
- SEO: the proportion of ten deterministic page checks that pass, equally weighted. Canonical and structured-data absence are advisory signals, not universal errors. Sitemap is a separate advisory check.
- Accessibility: axe passing rules divided by passing + violated rules. Incomplete and inapplicable rules are excluded. This is not WCAG compliance or a Lighthouse accessibility score.
- Links: successful HTTP results / (successful + broken HTTP results). Restricted, timed-out and unverified links are excluded; redirects are separately listed.
- Unavailable or failed results are shown as unavailable, never as invented numeric scores.

## Architecture

Node HTTP API + browser-based frontend, SQLite, persistent FIFO queue and one child-process worker at a time. See [ARCHITECTURE.md](ARCHITECTURE.md) for the diagram and decisions.

## Scope

One page, up to 20 unique HTTP(S) links, bounded concurrency and audit deadline. No authentication or public service. No recursive crawl, field performance data or AI-generated guesses. Accessibility automation cannot replace manual testing. The app does not verify ownership; the local operator is responsible for authorization. See [ROADMAP.md](ROADMAP.md).

License: MIT.
