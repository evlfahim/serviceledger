import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ServiceStore } from '../src/core/store.js';
import { computeNextAction } from '../src/core/nextAction.js';

let server: http.Server;
let port: number;
const tmpFiles: string[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => { res.writeHead(200); res.end('ok'); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  port = (server.address() as any).port;
});

afterAll(async () => { await new Promise(r => server.close(r)); });
afterEach(() => { for (const f of tmpFiles.splice(0)) { try { fs.unlinkSync(f); } catch {} } });

function tmpDb(): string {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sl-e2e-')), 'test.db');
  tmpFiles.push(f);
  return f;
}

describe('end-to-end: add -> check -> next action', () => {
  it('healthy service: check passes and next action is ok', async () => {
    const db = tmpDb();
    const store = new ServiceStore(db);
    try {
      const svc = store.add({
        name: 'api', owner: 'team-a', whyHeld: 'needed for staging',
        url: `http://127.0.0.1:${port}/`, healthType: 'http', healthTarget: `http://127.0.0.1:${port}/`,
      });
      const result = await store.check(svc);
      expect(result.ok).toBe(true);
      const latest = store.latestHealthCheck(svc.id);
      expect(latest).not.toBeNull();
      expect(latest.ok).toBe(1);
      const action = computeNextAction(svc, { ok: !!latest.ok, checkedAt: latest.checked_at, message: latest.message });
      expect(action.priority).toBe('ok');
      expect(action.action).toMatch(/healthy/);
    } finally { store.close(); }
  });

  it('failing service: next action is critical', async () => {
    const db = tmpDb();
    const store = new ServiceStore(db);
    try {
      const svc = store.add({
        name: 'broken', owner: 'team-a', whyHeld: 'legacy',
        healthType: 'http', healthTarget: 'http://127.0.0.1:1/',
      });
      const result = await store.check(svc, { timeoutMs: 1000 });
      expect(result.ok).toBe(false);
      const latest = store.latestHealthCheck(svc.id);
      const action = computeNextAction(svc, { ok: !!latest.ok, checkedAt: latest.checked_at, message: latest.message });
      expect(action.priority).toBe('critical');
      expect(action.action).toMatch(/broken/);
    } finally { store.close(); }
  });
});
