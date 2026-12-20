# Roadmap

## v0.1 — Local proof of concept

- [x] Foundation: native Node API, SQLite migration, project layout and dashboard.
- [x] Worker: durable job queue, real progress stages, cancellation and fail/partial states.
- [x] Analysis: Playwright, Lighthouse, axe-core, DOM metadata and bounded link checks.
- [x] Reports: scores, findings, screenshots, history, comparison and export.
- [x] Deterministic recommendations.
- [x] Core fixture tests and automated browser test: two complete runs, report exports, comparison, cancellation and responsive UI.
- [x] v0.1.1: allowlist-free public URL submission and normalized domains with private-network regression tests.
- [ ] External website live verification with a sandboxed browser and authorized public hostname.
- [ ] Test Docker image and deployment environment.
- [ ] More comprehensive fixture suite (large resources, invalid URL details, keyboard checks, device emulation, duplicate metadata across pages).

## v0.2

- Audit configuration presets; richer issue evidence and before/after diffs.
- Lighthouse trends and repeatability measurements.
- Accessibility manual-check guidance.
- Multi-page scope, link source selectors and improved resource-size analysis.
- Add stricter network isolation and multi-user authentication before considering hosting.

## Later

Optional local AI explanations, scheduling, public API and CLI after the core is dependable.
