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
    store.add({ name: 'zeta' });
    store.add({ name: 'alpha' });
    expect(store.list().map(s => s.name)).toEqual(['alpha', 'zeta']);
  });

  it('rejects invalid input', () => {
    store = new ServiceStore(':memory:');
    expect(() => store.add({ name: '' })).toThrow(/name/);
    expect(() => store.add({ name: 'x', port: 70000 })).toThrow(/Port/);
    expect(() => store.add({ name: 'x', url: 'not-a-url' })).toThrow(/URL/);
    expect(() => store.add({ name: 'x', healthType: 'bogus' as any })).toThrow(/healthType/);
  });

  it('rejects duplicate names', () => {
    store = new ServiceStore(':memory:');
    store.add({ name: 'api' });
    expect(() => store.add({ name: 'api' })).toThrow();
  });

  it('deletes by name and id', () => {
    store = new ServiceStore(':memory:');
    const s = store.add({ name: 'api' });
    expect(store.delete('api')).toBe(true);
    expect(store.get(s.id)).toBeNull();
  });
});
