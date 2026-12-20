# Changelog

## 0.1.1
- Enter authorized public domains directly, without shell configuration or a server restart.
- Bare domains automatically use HTTPS; explicit HTTP URLs remain supported.
- Reject non-public DNS results, IP literals and nonstandard ports; pin checked addresses for outgoing connections.
- Separate demo and public worker network policies; public auditing is disabled without the browser sandbox.
- Retain request, link, queue and audit deadlines and add regression tests for DNS changes, blocked proxy destinations and UI submission.

## 0.1.0
- Initial local-first audit application.
- Chromium inspection, Lighthouse performance, axe accessibility, metadata, link checks and responsive screenshots.
- SQLite history, job cancellation, category score comparisons and JSON, CSV, PDF reports.
- Fixture-only default with experimental operator allowlist.
