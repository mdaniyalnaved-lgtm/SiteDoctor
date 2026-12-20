# Verification results

Environment: Node.js v24.24.0, packaged Chromium 158, Linux restricted environment. Browser sandbox disabled for the controlled fixture only.

- Unit/API tests: 6 passed, 0 failed.
- Browser end-to-end test: passed; two completed fixture audits, one cancellation, PDF/CSV/JSON export, history, severity filter, comparison and theme switch.
- Recorded fixture audit: 8140 ms, 29 findings, 3 viewport screenshots.
- Scores: performance 100, seo 20, accessibility 62, links 67.

## Stage timings

| Stage | Status | Duration (ms) |
| --- | --- | --- |
| Page inspection | completed | 804 |
| SEO | completed | 7 |
| Accessibility | completed | 565 |
| Link health | completed | 19 |
| Responsive layout | completed | 805 |
| Performance | completed | 5893 |

## Limits

This is one controlled fixture, not a representative benchmark. Total Chromium process-tree memory and CPU utilization, external-site compatibility and Docker execution were not measured. No claim of sensitivity/specificity across arbitrary websites is made.
