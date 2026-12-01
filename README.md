# ServiceLedger

A local-first ledger of dev services that records owner, health, and why-held reasons — and tells you the single next action instead of just listing ports.

![ServiceLedger dashboard (desktop)](docs/screenshots/desktop.png)

![ServiceLedger dashboard (mobile)](docs/screenshots/mobile.png)

## Why it is better than the alternatives

| | Static port lists | Spreadsheets | Heavyweight service catalogs | ServiceLedger |
|---|---|---|---|---|
| Ownership | ❌ | ⚠️ manual | ✅ | ✅ validated per service |
| Health checks | ❌ | ❌ | ✅ | ✅ HTTP / TCP / command, with history |
| Why-held reasons | ❌ | ⚠️ manual | ❌ | ✅ validated field |
| Next-action guidance | ❌ | ❌ | ❌ | ✅ ranked recommendation |
| Local-first / no hosted infra | ✅ | ✅ | ❌ | ✅ SQLite, zero services |
| Lightweight | ✅ | ✅ | ❌ | ✅ single CLI + local dashboard |

## Features

- Local-first service registry (SQLite via better-sqlite3) — no paid services
- Automated health checks (HTTP GET, TCP connect, shell command) with timeout and pass/fail history
- Owner and why-held reason fields per service (validated)
- Next-action engine that ranks failing health > missing owner > stale why-held into one recommended action
- CLI for add/list/check/status
- Local web dashboard (plain HTML/JS served by Node)
- Core logic as a framework-free library package, ready to be wrapped as a VS Code plugin

## Requirements

- Node.js >= 20

## Install

```sh
npm install
npm run build
```

## Run

### CLI

```sh
# add a service (owner is required)
node dist/cli/index.js add --name api --owner alice --port 3000 --url http://localhost:3000 \
  --health-type http --health-target http://localhost:3000/health

# list services with next action
node dist/cli/index.js list

# run a health check (exits 1 on failure)
node dist/cli/index.js check api

# summary counts + top next action
node dist/cli/index.js status
```

Or install the bin globally (`npm link`) and use `serviceledger <command>`.

The database path defaults to `./serviceledger.db`; override with `--db <path>` or the `SERVICELEDGER_DB` env var.

### Web dashboard

```sh
npm run dashboard   # serves on http://127.0.0.1:4173 (fixed default port; set PORT env to override)
```

Endpoints: `GET /` (dashboard), `GET /api/services`, `GET /api/status`, `POST /api/check`.

## CLI usage

```
serviceledger add --name N --owner O [--port P] [--url U] [--why-held R]
                  [--health-type http|tcp|command] [--health-target T] [--db PATH]
serviceledger list
serviceledger check <name>
serviceledger status
serviceledger help
```

Exit codes: `0` success, `1` health check failed, `2` usage/error.

## Library usage

```ts
import { ServiceStore, computeNextAction, runHealthCheck } from 'serviceledger';

const store = new ServiceStore('serviceledger.db');
const svc = store.add({ name: 'api', owner: 'alice', healthType: 'http', healthTarget: 'http://localhost:3000/health' });
const result = await store.check(svc);
const latest = store.latestHealthCheck(svc.id);
const next = computeNextAction(svc, latest ? { ok: !!latest.ok, checkedAt: latest.checked_at, message: latest.message ?? '' } : null);
store.close();
```

## Tests

```sh
npm test
```

## VS Code plugin

The core logic lives in `src/core/` with no UI imports and is exported via the package `exports` map (`serviceledger`). The scaffold in `vscode-extension/` imports it via `"serviceledger": "file:.."`:

```sh
cd vscode-extension
npm install
npm run build
```

It contributes a Services tree view (owner + next action per service), a status bar item, and `ServiceLedger: Show Next Action` / `ServiceLedger: List Services` commands. To turn the core into the plugin:

1. Keep all registry/health/next-action logic in `src/core/` (no UI imports).
2. In the extension, import `serviceledger` and reuse `ServiceStore`, `computeNextAction`, and `runHealthCheck`.
3. Render services in a tree view and status bar; reuse the same CLI/library API for actions.
4. Package with `vsce` and publish.

## Project layout

```
src/core/    framework-free library (schema, store, health, nextAction)
src/cli/     CLI entry (bin: serviceledger)
src/web/     local dashboard server
test/        vitest suite
vscode-extension/  VS Code extension scaffold
```
