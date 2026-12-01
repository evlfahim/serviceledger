import { describe, it, expect } from 'vitest';
import { computeNextAction, nextActionFor } from '../src/core/nextAction.js';
import type { Service } from '../src/core/schema.js';

function svc(overrides: Partial<Service> = {}): Service {
  return {
    id: 1,
    name: 'api',
    port: 3000,
    url: null,
    owner: 'alice',
    whyHeld: 'needed for staging',
    healthType: 'http',
    healthTarget: 'http://127.0.0.1:3000/health',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

const now = new Date('2026-12-02T12:00:00Z');

describe('computeNextAction', () => {
  it('flags failing health as critical', () => {
    const a = computeNextAction(svc(), { ok: false, checkedAt: '2026-12-02T10:00:00Z', message: 'HTTP 500' }, { now });
    expect(a.priority).toBe('critical');
    expect(a.action).toContain('api');
    expect(a.reason).toContain('HTTP 500');
  });

  it('flags missing owner as warning', () => {
    const a = computeNextAction(svc({ owner: '' }), null, { now });
    expect(a.priority).toBe('warning');
    expect(a.action).toContain('owner');
  });

  it('flags unassigned owner as warning', () => {
    const a = computeNextAction(svc({ owner: 'unassigned' }), null, { now });
    expect(a.priority).toBe('warning');
  });

  it('flags stale why-held as info', () => {
    const old = new Date(now.getTime() - 45 * 86400000).toISOString();
    const a = computeNextAction(svc({ updatedAt: old }), null, { now });
    expect(a.priority).toBe('info');
    expect(a.reason).toContain('days old');
  });

  it('flags missing why-held as info', () => {
    const a = computeNextAction(svc({ whyHeld: null }), null, { now });
    expect(a.priority).toBe('info');
    expect(a.reason).toContain('why-held');
  });

  it('returns ok when healthy, owned, fresh why-held', () => {
    const a = computeNextAction(svc(), { ok: true, checkedAt: now.toISOString(), message: 'HTTP 200' }, { now });
    expect(a.priority).toBe('ok');
  });

  it('failing health beats missing owner', () => {
    const a = computeNextAction(svc({ owner: '' }), { ok: false, checkedAt: now.toISOString(), message: 'down' }, { now });
    expect(a.priority).toBe('critical');
  });

  it('nextActionFor delegates', () => {
    const a = nextActionFor(svc(), null, { now });
    expect(a).toBeDefined();
  });
});
