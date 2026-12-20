# Architecture

```mermaid
flowchart TD
  UI[Dashboard] --> API[Node HTTP API]
  API --> DB[(SQLite jobs and reports)]
  API --> W[Single child-process audit worker]
  W --> P[Bounded HTTP proxy]
  W --> B[Playwright DOM and screenshots]
  W --> L[Lighthouse]
  B --> AX[axe-core]
  W --> S[SEO and link analyzers]
  B --> P
  L --> P
  P --> F[Fixture or operator-allowlisted host]
  W --> API
  API --> E[JSON CSV PDF exports]
```

## Decisions

- Native Node.js HTTP and browser modules rather than Next.js, React and Tailwind. This is a small local-first app; no bundler or framework is required. JavaScript ESM instead of TypeScript to keep the dependency footprint small. A TypeScript migration is a next-release option.
- SQLite rather than PostgreSQL: a single local process owns the database, which is durable without provisioning a database service. Report JSON is stored with its job; screenshots are inline JPEGs. The SQL schema is in migrations/001.sql.
- One worker process at a time; the API owns state transitions, persists the queue and marks interrupted running jobs failed on startup. Terminal jobs are immutable. Queued jobs resume after restart. Active cancellation signals the worker, then force kills it if required.
- The worker catches individual stage failures and records reasons; if some stages complete it returns a partial report.
- No AI provider. Recommendations come from deterministic checks, axe-core and Lighthouse findings.

## Responsible auditing and security

Default mode runs only a server-owned loopback fixture; arbitrary URLs are rejected. The API listens on loopback, validates Host and checks browser Origin for state changes, requires authorization, caps queue size and rate-limits creation. User-provided HTTP(S) URLs cannot contain credentials or nonstandard ports in external mode. The operator allowlist is exact-host only. DNS resolves all records, rejects non-public addresses, then pins the selected IP for proxy connections. Redirects and Playwright routed requests are revalidated. Proxy budgets are 220 connections/requests and 35 MiB; link requests have a 5-second deadline and maximum three redirects. Worker deadline is 150 seconds. No auth sessions, credentials or page HTML are persisted. Exported text is HTML-escaped and CSV formula prefixes are neutralized.

These are defense-in-depth controls, not a security guarantee. HTTPS tunnels cannot independently inspect encrypted methods; Playwright routes reject non-GET/HEAD traffic but Lighthouse navigation is not subject to Playwright routing. Browser flags are not a substitute for an OS-enforced egress firewall. No sandbox mode disables external auditing. External auditing is experimental and not verified end-to-end in this restricted network environment. Before opening this to other users, add independent network isolation, authenticated tenants, stricter global resource limits, security review and explicit permissions. Never expose the local API publicly.

## Configuration

Environment variables: PORT (3000), DB_PATH (data/audits.sqlite), CHROME_PATH (optional), AUDIT_HOSTS (empty by default), NO_CHROME_SANDBOX (never enable for external sites). Set them in the shell; no dotenv loader is used.
