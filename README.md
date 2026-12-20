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

Open http://127.0.0.1:3000. Enter a public website you own or have permission to evaluate, check the permission box and click **Run audit**. Or click **Run sample audit** to test the pipeline. The included test site has intentional problems (missing metadata, contrast, overflow, a broken link and a restricted redirect).

On Linux, a packaged Chromium fallback is included. If Chromium cannot launch with its sandbox in a restricted container, use the fixture-only mode:

```bash
NO_CHROME_SANDBOX=1 npm start
```

PowerShell equivalent: `$env:NO_CHROME_SANDBOX="1"; npm start`. External hosts are always disabled in this mode.

### Audit an authorized website

In normal local mode, enter a public domain such as `your-site.example` or a complete HTTP(S) URL. Bare domains automatically use HTTPS. No domain allowlist or restart is required. The app rejects private/local addresses, credentials, nonstandard ports and DNS answers that include non-public addresses. It uses a bounded proxy and sandboxed browser. Third-party public assets and a limited set of links may be requested as part of a page audit.

Only submit websites you own or have permission to audit. Do not expose the local API or deploy as a public service. Browser egress controls are defense in depth, not an OS-enforced firewall. Live external-site browser verification remains pending. See [security notes](ARCHITECTURE.md).

If upgrading from v0.1.0, `AUDIT_HOSTS` is no longer used. If you previously enabled fixture-only mode or disabled the browser sandbox, clear those variables before starting:

```powershell
Remove-Item Env:NO_CHROME_SANDBOX -ErrorAction SilentlyContinue
Remove-Item Env:FIXTURE_ONLY -ErrorAction SilentlyContinue
npm start
```

Set `CHROME_PATH` to a compatible Chromium executable if needed. To restore demo-only mode without disabling Chromium's sandbox, set `FIXTURE_ONLY=1`.

## Tests

```bash
npm test
npm run test:browser
```

Browser tests run the included local fixture and a no-network submission test with simulated DNS; they do not audit outside websites. On restricted Linux CI, use `NO_CHROME_SANDBOX=1 npm run test:browser`.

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


## A few screenshots 

## Screenshots

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)

### New Audit
![New Audit](docs/screenshots/new-audit.png)

### Audit Results
![Audit Results](docs/screenshots/audit-results.png)

### Audit History
![Audit History](docs/screenshots/audit-history.png)

### Comparison — Dark Mode
![Comparison](docs/screenshots/compare_dark.png)

### Mobile View
![Mobile View](docs/screenshots/mobile.png)


## Scope

One page, up to 20 unique HTTP(S) links, bounded concurrency and audit deadline. No authentication or public service. No recursive crawl, field performance data or AI-generated guesses. Accessibility automation cannot replace manual testing. The app does not verify ownership; the local operator is responsible for authorization. See [ROADMAP.md](ROADMAP.md).

License: MIT.
