import { describe, it, expect, afterEach } from 'vitest';
import { ServiceStore } from '../src/core/index.js';

let store: ServiceStore | null = null;
afterEach(() => { store?.close(); store = null; });

describe('ServiceStore', () => {
  it('round-trips a service', () => {
    store = new ServiceStore(':memory:');
    const created = store.add({ name: 'api', port: 3000, url: 'http://localhost:3000', owner: 'alice', whyHeld: 'demo', healthType: 'http', healthTarget: '/health' });
    expect(created.id).toBeGreaterThan(0);
    const fetched = store.get('api');
    expect(fetched).toMatchObject({ name: 'api', port: 3000, url: 'http://localhost:3000', owner: 'alice', whyHeld: 'demo', healthType: 'http', healthTarget: '/health' });
    expect(store.list()).toHaveLength(1);
  });

  it('lists services sorted by name', () => {
    store = new ServiceStore(':memory:');
    store.add({ name: 'zeta', owner: 'alice' });
    store.add({ name: 'alpha', owner: 'alice' });
    expect(store.list().map(s => s.name)).toEqual(['alpha', 'zeta']);
  });

  it('rejects invalid input', () => {
    store = new ServiceStore(':memory:');
    expect(() => store.add({ name: '' })).toThrow(/name/);
    expect(() => store.add({ name: 'x' })).toThrow(/Owner/);
    expect(() => store.add({ name: 'x', owner: '  ' })).toThrow(/Owner/);
    expect(() => store.add({ name: 'x', port: 70000 })).toThrow(/Port/);
    expect(() => store.add({ name: 'x', url: 'not-a-url' })).toThrow(/URL/);
    expect(() => store.add({ name: 'x', healthType: 'bogus' as any })).toThrow(/healthType/);
  });

  it('rejects duplicate names', () => {
    store = new ServiceStore(':memory:');
    store.add({ name: 'api', owner: 'alice' });
    expect(() => store.add({ name: 'api' })).toThrow();
  });

  it('deletes by name and id', () => {
    store = new ServiceStore(':memory:');
    const s = store.add({ name: 'api', owner: 'alice' });
    expect(store.delete('api')).toBe(true);
    expect(store.get(s.id)).toBeNull();
  });
});

describe('migration', () => {
  it('marks existing rows with missing owner as unassigned', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const tmp = path.join(os.tmpdir(), `sl-migrate-${process.pid}-${Date.now()}.db`);
    const Database = (await import('better-sqlite3')).default;
    const raw = new Database(tmp);
    raw.exec(`CREATE TABLE services (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, port INTEGER, url TEXT, owner TEXT, why_held TEXT, health_type TEXT, health_target TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);`);
    raw.prepare(`INSERT INTO services (name, owner, created_at, updated_at) VALUES ('legacy', NULL, '2026-01-01', '2026-01-01')`).run();
    raw.close();
    const migrated = new ServiceStore(tmp);
    expect(migrated.get('legacy')?.owner).toBe('unassigned');
    migrated.close();
    fs.rmSync(tmp, { force: true });
    fs.rmSync(tmp + '-wal', { force: true });
    fs.rmSync(tmp + '-shm', { force: true });
  });
});
