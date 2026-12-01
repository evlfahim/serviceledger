# ServiceLedger

> A local-first ledger of dev services that records owner, health, and why-held reasons, and tells you the single next action instead of just listing ports.

Task: ServiceLedger: local-first dev service ledger with health checks, owner and why-held reasons; better than port lists by explaining the next action, later a VS Code plugin #devtools #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- static port lists that say nothing about ownership or health
- spreadsheets with no health checks or next-action guidance
- heavyweight service catalogs that require hosted infrastructure

## Features
- Local-first service registry (SQLite) with no paid services
- Automated health checks (HTTP, TCP, command) with pass/fail history
- Owner and why-held reason fields per service
- Next-action engine that explains what to do next (e.g., 'restart api: health failing since 2h')
- CLI for add/list/check/status
- Local web dashboard for browsing services
- Core logic as a separate library so it can be wrapped as a VS Code plugin

## Stack
TypeScript/Node with SQLite (better-sqlite3), vitest for tests, plain HTML/JS local dashboard; core logic in a framework-free library package

## Becoming a plugin
Keep all registry/health/next-action logic in a standalone core package (no UI imports); the VS Code extension later imports that package and renders services in a sidebar tree view and status bar, reusing the same CLI/library API

## Steps
- [x] 1. Scaffold npm TypeScript project with vitest and a src/core + src/cli layout; run `npm test` to confirm green
- [x] 2. Define the service schema (name, port, url, owner, whyHeld, health check type) and a SQLite storage module with add/list/get; test round-trip
- [x] 3. Implement health check runner (HTTP GET, TCP connect, shell command) with timeout and result recording; test with a local stub server
- [x] 4. Add owner and why-held fields with validation and migration for existing rows; test rejection of missing owner
- [x] 5. Implement next-action engine that ranks failing health, missing owner, and stale why-held into one recommended action; test with fixture services
- [x] 6. Build CLI commands (add, list, check, status) on top of core; test via CLI runner
- [x] 7. Build local web dashboard (plain HTML/JS served by Node) showing services, health, owner, and next action; verify it loads
- [x] 8. Add end-to-end test: add service, run check, assert next action appears
- [x] 9. Extract core into a library entry point and add a minimal VS Code extension scaffold that imports it
- [x] 10. Write README with install, run, CLI usage, and how to turn the core into the VS Code plugin
- [x] 11. Validate POST /api/check body and return clean 400 usage errors for missing/invalid JSON
- [x] 12. Make CLI reject unknown flags (e.g., list --bogus) with exit 2 and a usage hint
- [x] 13. Print/document a fixed default dashboard port and make status output distinct from list (e.g., summary counts plus top next action)
- [ ] 14. Add a usage hint to terse CLI error messages (e.g., check <unknown>)
