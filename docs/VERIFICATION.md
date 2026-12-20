# Verification results — v0.1.1

Local environment: Node.js v24.24.0, packaged Chromium 158, Linux restricted environment. Sandbox disabled for controlled fixtures only.

- Unit/API tests: 9 passed, 0 failed.
- Browser end-to-end tests: 2 passed, 0 failed.
- Public-domain submission verified in the real dashboard with simulated DNS and worker disabled; no external network traffic.
- Security regressions: malformed URL and port rejection; IP-literal rejection; mixed DNS answer rejection; DNS changes checked; private HTTP and CONNECT destinations blocked; unsafe fixture redirect blocked; no-sandbox public audit rejected.
- Recorded fixture audit: 8222 ms, 29 findings, 3 viewport screenshots.
- Scores: performance 100, seo 20, accessibility 62, links 67.

## Stage timings

| Stage | Status | Duration (ms) |
| --- | --- | --- |
| Page inspection | completed | 885 |
| SEO | completed | 4 |
| Accessibility | completed | 382 |
| Link health | completed | 28 |
| Responsive layout | completed | 752 |
| Performance | completed | 6123 |

## Limits

Full live external browser auditing, OS-enforced egress isolation, Windows compatibility and Docker execution were not verified in this environment. The local proxy, DNS checks, sandbox requirement and limits are defense in depth, not an independent security certification. Do not deploy for untrusted users.
