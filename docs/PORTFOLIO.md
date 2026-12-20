# Portfolio material

## Resume
- Developed a local-first website quality auditor using Node.js, SQLite, Playwright, Lighthouse and axe-core, producing evidence-based performance, SEO, accessibility and responsive layout reports.
- Implemented a persistent audit queue with isolated child-process execution, cancellation, partial failure handling, bounded link requests and report export.

## LinkedIn draft

I built SiteDoctor because I wanted to know *why* a website was bad, not just be told that it scored 47/100.

It runs Lighthouse, axe-core and Chromium checks, looks through metadata and links, captures the page at different screen sizes, and puts everything in one report.

The fun part wasn't really building the dashboard. It was getting the actual checks to run, figuring out how to handle failed requests and making sure I wasn't showing a score when I had no data.

Still a first release. It runs locally, stores reports, and doesn't need an AI API.

GitHub link: add after publishing.
