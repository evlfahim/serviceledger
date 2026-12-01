import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ServiceStore } from '../src/core/store.js';
import { createDashboardServer } from '../src/web/server.js';
import type { AddressInfo } from 'node:net';

let dir: string; let dbPath: string; let server: any; let base: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sl-web-'));
  dbPath = join(dir, 'test.db');
  const store = new ServiceStore(dbPath);
  store.add({ name: 'api', owner: 'alice', port: 8080, whyHeld: 'testing', healthType: 'tcp', healthTarget: '127.0.0.1:1' });
  store.close();
  server = createDashboardServer({ dbPath });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise(r => server.close(r));
  rmSync(dir, { recursive: true, force: true });
});

describe('dashboard', () => {
  it('serves HTML at /', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('SERVICELEDGER');
  });
  it('serves services JSON with next action', async () => {
    const res = await fetch(`${base}/api/services`);
    const body = await res.json();
    expect(body.services).toHaveLength(1);
    expect(body.services[0].name).toBe('api');
    expect(body.services[0].nextAction.priority).toBeDefined();
  });
  it('serves status counts', async () => {
    const res = await fetch(`${base}/api/status`);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.counts).toHaveProperty('warning');
  });
  it('POST /api/check runs a check and returns result', async () => {
    const res = await fetch(`${base}/api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'api' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.ok).toBe('boolean');
  });
  it('POST /api/check 404s for unknown service', async () => {
    const res = await fetch(`${base}/api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'nope' }) });
    expect(res.status).toBe(404);
  });
});

describe('POST /api/check validation', () => {
  it('400s with usage on missing body', async () => {
    const res = await fetch(`${base}/api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.usage).toContain('POST /api/check');
  });
  it('400s with usage on invalid JSON', async () => {
    const res = await fetch(`${base}/api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'not json' });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/invalid json/i);
    expect(body.usage).toBeDefined();
  });
  it('400s with usage on missing name', async () => {
    const res = await fetch(`${base}/api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/name/i);
  });
  it('400s with usage on non-object body', async () => {
    const res = await fetch(`${base}/api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify([1,2]) });
    expect(res.status).toBe(400);
  });
});
