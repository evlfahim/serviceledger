import http from 'node:http';
import { ServiceStore } from '../core/store.js';
import { computeNextAction } from '../core/nextAction.js';
import type { Service } from '../core/schema.js';

export interface DashboardServerOptions {
  dbPath?: string;
  port?: number;
  host?: string;
}

function latestCheckFor(store: ServiceStore, s: Service) {
  const row = store.latestHealthCheck(s.id);
  return row ? { ok: !!row.ok, checkedAt: row.checked_at, message: row.message ?? '' } : null;
}

export function buildServiceView(store: ServiceStore, s: Service) {
  const latest = latestCheckFor(store, s);
  const next = computeNextAction(s, latest);
  return {
    id: s.id,
    name: s.name,
    port: s.port,
    url: s.url,
    owner: s.owner,
    whyHeld: s.whyHeld,
    healthType: s.healthType,
    healthTarget: s.healthTarget,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    latestCheck: latest ? { ok: latest.ok, checkedAt: latest.checkedAt, message: latest.message } : null,
    nextAction: next,
  };
}

export function createDashboardServer(opts: DashboardServerOptions = {}): http.Server {
  const dbPath = opts.dbPath ?? process.env.SERVICELEDGER_DB ?? 'serviceledger.db';
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const send = (status: number, body: string, type = 'text/html; charset=utf-8') => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(body);
    };
    const store = new ServiceStore(dbPath);
    let asyncHandled = false;
    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        return send(200, DASHBOARD_HTML);
      }
      if (req.method === 'GET' && url.pathname === '/api/services') {
        const services = store.list().map(s => buildServiceView(store, s));
        return send(200, JSON.stringify({ services }), 'application/json');
      }
      if (req.method === 'GET' && url.pathname === '/api/status') {
        const services = store.list().map(s => buildServiceView(store, s));
        const counts = { critical: 0, warning: 0, info: 0, ok: 0 } as Record<string, number>;
        for (const s of services) counts[s.nextAction.priority]++;
        return send(200, JSON.stringify({ total: services.length, counts }), 'application/json');
      }
      if (req.method === 'POST' && url.pathname === '/api/check') {
        asyncHandled = true;
        // body: { "name": "..." }
        let raw = '';
        req.on('data', c => raw += c);
        req.on('end', async () => {
          const usage = 'Usage: POST /api/check with JSON body {"name": "<service-name>"}';
          try {
            if (!raw.trim()) {
              return send(400, JSON.stringify({ error: 'Missing request body', usage }), 'application/json');
            }
            let parsed: any;
            try {
              parsed = JSON.parse(raw);
            } catch {
              return send(400, JSON.stringify({ error: 'Invalid JSON body', usage }), 'application/json');
            }
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              return send(400, JSON.stringify({ error: 'Body must be a JSON object', usage }), 'application/json');
            }
            const name = parsed.name;
            if (typeof name !== 'string' || !name.trim()) {
              return send(400, JSON.stringify({ error: 'Missing or invalid "name" (non-empty string required)', usage }), 'application/json');
            }
            const svc = store.get(name.trim());
            if (!svc) return send(404, JSON.stringify({ error: `Service "${name.trim()}" not found`, usage }), 'application/json');
            const result = await store.check(svc);
            return send(200, JSON.stringify({ ok: result.ok, durationMs: result.durationMs, message: result.message, checkedAt: result.checkedAt }), 'application/json');
          } catch (e: any) {
            return send(400, JSON.stringify({ error: e?.message ?? String(e), usage }), 'application/json');
          } finally {
            store.close();
          }
        });
        return;
      }
      return send(404, 'Not found', 'text/plain');
    } catch (e: any) {
      return send(500, String(e?.message ?? e), 'text/plain');
    } finally {
      if (!asyncHandled) { try { store.close(); } catch { /* already closed */ } }
    }
  });
  return server;
}

export const DEFAULT_PORT = 4173;

export function startDashboard(opts: DashboardServerOptions = {}): Promise<http.Server> {
  const port = opts.port ?? (process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT);
  const host = opts.host ?? '127.0.0.1';
  const server = createDashboardServer(opts);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

const DASHBOARD_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ServiceLedger</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0; background: #0f1115; color: #e6e8ee; }
  header { padding: 1.25rem 1.5rem; border-bottom: 1px solid #23262f; display: flex; align-items: baseline; gap: 1rem; }
  h1 { font-size: 1.25rem; margin: 0; letter-spacing: 0.05em; }
  .summary { color: #9aa0ad; font-size: 0.8rem; }
  main { padding: 1.25rem 1.5rem; max-width: 1100px; }
  .card { background: #171a21; border: 1px solid #23262f; border-radius: 10px; padding: 1rem 1.25rem; margin-bottom: 0.75rem; }
  .card h2 { margin: 0 0 0.5rem; font-size: 1rem; display: flex; align-items: center; gap: 0.5rem; }
  .badge { font-size: 0.65rem; padding: 0.15rem 0.45rem; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.05em; }
  .critical { background: #3a1d1d; color: #ff8a8a; border: 1px solid #5a2a2a; }
  .warning { background: #3a2f1a; color: #ffcf7a; border: 1px solid #5a4a2a; }
  .info { background: #1a2a3a; color: #7ac0ff; border: 1px solid #2a4a5a; }
  .ok { background: #1a3a24; color: #7aff9a; border: 1px solid #2a5a34; }
  .meta { color: #9aa0ad; font-size: 0.8rem; line-height: 1.6; }
  .next { margin-top: 0.5rem; padding: 0.5rem 0.75rem; border-radius: 6px; background: #10131a; border-left: 3px solid #3a3f4d; font-size: 0.85rem; }
  button { background: #23262f; color: #e6e8ee; border: 1px solid #333845; border-radius: 6px; padding: 0.3rem 0.6rem; cursor: pointer; font: inherit; font-size: 0.75rem; }
  button:hover { background: #2c303b; }
  .empty { color: #9aa0ad; padding: 2rem; text-align: center; }
</style>
</head>
<body>
<header><h1>SERVICELEDGER</h1><span class="summary" id="summary">loading…</span></header>
<main id="list"></main>
<script>
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load() {
  const [svcRes, statusRes] = await Promise.all([fetch('/api/services'), fetch('/api/status')]);
  const { services } = await svcRes.json();
  const status = await statusRes.json();
  document.getElementById('summary').textContent =
    status.total + ' services — ' + status.counts.critical + ' critical, ' + status.counts.warning + ' warning, ' + status.counts.info + ' info, ' + status.counts.ok + ' ok';
  const list = document.getElementById('list');
  if (!services.length) { list.innerHTML = '<div class="empty">No services registered. Add one with the CLI: serviceledger add --name … --owner …</div>'; return; }
  list.innerHTML = services.map(s => {
    const hc = s.latestCheck;
    const health = hc ? (hc.ok ? '<span class="badge ok">PASS</span>' : '<span class="badge critical">FAIL</span>') + ' <span class="meta">' + esc(hc.message) + ' (' + new Date(hc.checkedAt).toLocaleString() + ')</span>' : '<span class="meta">no health check yet</span>';
    return '<div class="card"><h2>' + esc(s.name) + ' <span class="badge ' + s.nextAction.priority + '">' + s.nextAction.priority + '</span></h2>' +
      '<div class="meta">owner: ' + esc(s.owner ?? '(none)') + ' · why-held: ' + esc(s.whyHeld ?? '(none)') + '<br>' +
      'port: ' + esc(s.port ?? '-') + ' · url: ' + esc(s.url ?? '-') + ' · check: ' + esc(s.healthType ?? 'none') + ' ' + esc(s.healthTarget ?? '') + '</div>' +
      '<div class="meta" style="margin-top:0.4rem">' + health + '</div>' +
      '<div class="next"><strong>Next:</strong> ' + esc(s.nextAction.action) + ' — ' + esc(s.nextAction.reason) + ' <button data-name="' + esc(s.name) + '">check now</button></div></div>';
  }).join('');
  list.querySelectorAll('button[data-name]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true; b.textContent = 'checking…';
    try { await fetch('/api/check', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ name: b.dataset.name }) }); } catch {}
    b.disabled = false; b.textContent = 'check now';
    load();
  }));
}
load();
setInterval(load, 15000);
</script>
</body>
</html>`;

// CLI entry: node dist/web/server.js
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT;
  startDashboard({ port }).then(server => {
    const addr = server.address();
    const p = typeof addr === 'object' && addr ? addr.port : port;
    console.log(`ServiceLedger dashboard on http://127.0.0.1:${p}`);
  }).catch(err => {
    console.error(`Failed to start dashboard: ${err?.message ?? err}`);
    process.exit(1);
  });
}
