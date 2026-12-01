import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import { ServiceStore } from '../src/core/store.js';
import { runHealthCheck } from '../src/core/health.js';

let httpServer: http.Server;
let httpPort: number;
let tcpServer: net.Server;
let tcpPort: number;

beforeAll(async () => {
  httpServer = http.createServer((req, res) => {
    res.writeHead(200); res.end('ok');
  });
  await new Promise<void>(r => httpServer.listen(0, '127.0.0.1', r));
  httpPort = (httpServer.address() as any).port;

  tcpServer = net.createServer(() => {});
  await new Promise<void>(r => tcpServer.listen(0, '127.0.0.1', r));
  tcpPort = (tcpServer.address() as any).port;
});

afterAll(async () => {
  await new Promise(r => httpServer.close(r));
  await new Promise(r => tcpServer.close(r));
});

describe('runHealthCheck', () => {
  it('http: passes against a local stub server', async () => {
    const r = await runHealthCheck('http', `http://127.0.0.1:${httpPort}/`);
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/HTTP 200/);
  });

  it('http: fails against a closed port', async () => {
    const r = await runHealthCheck('http', 'http://127.0.0.1:1/', { timeoutMs: 1000 });
    expect(r.ok).toBe(false);
  });

  it('tcp: passes against a local stub server', async () => {
    const r = await runHealthCheck('tcp', `127.0.0.1:${tcpPort}`);
    expect(r.ok).toBe(true);
  });

  it('tcp: fails against a closed port', async () => {
    const r = await runHealthCheck('tcp', '127.0.0.1:1', { timeoutMs: 1000 });
    expect(r.ok).toBe(false);
  });

  it('command: passes on exit 0', async () => {
    const r = await runHealthCheck('command', 'echo hello');
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/hello/);
  });

  it('command: fails on non-zero exit', async () => {
    const r = await runHealthCheck('command', 'exit 3');
    expect(r.ok).toBe(false);
  });

  it('command: times out', async () => {
    const r = await runHealthCheck('command', 'sleep 5', { timeoutMs: 200 });
    expect(r.ok).toBe(false);
  });
});

describe('ServiceStore.check', () => {
  it('runs a check and records history', async () => {
    const store = new ServiceStore(':memory:');
    const svc = store.add({
      name: 'web',
      owner: 'alice',
      url: `http://127.0.0.1:${httpPort}/`,
      healthType: 'http',
      healthTarget: `http://127.0.0.1:${httpPort}/`,
    });
    const result = await store.check(svc);
    expect(result.ok).toBe(true);
    expect(result.serviceName).toBe('web');
    const history = store.listHealthChecks(svc.id);
    expect(history).toHaveLength(1);
    expect(history[0].ok).toBe(1);
    store.close();
  });

  it('throws when no health check configured', async () => {
    const store = new ServiceStore(':memory:');
    const svc = store.add({ name: 'bare', owner: 'alice' });
    await expect(store.check(svc)).rejects.toThrow(/no health check/);
    store.close();
  });
});
