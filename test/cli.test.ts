import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from '../src/cli/cli.js';

let dir: string;
let db: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'sl-cli-')); db = join(dir, 'test.db'); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('CLI', () => {
  it('add then list shows the service', async () => {
    const add = await runCli(['add', '--name', 'api', '--owner', 'alice', '--port', '8080', '--db', db]);
    expect(add.code).toBe(0);
    expect(add.stdout).toContain('Added service "api"');
    const list = await runCli(['list', '--db', db]);
    expect(list.code).toBe(0);
    expect(list.stdout).toContain('api');
    expect(list.stdout).toContain('alice');
  });

  it('add rejects missing owner', async () => {
    const r = await runCli(['add', '--name', 'api', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/owner/i);
  });

  it('status prints summary', async () => {
    await runCli(['add', '--name', 'api', '--owner', 'alice', '--db', db]);
    const r = await runCli(['status', '--db', db]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Summary:');
  });

  it('check reports failure for unconfigured service', async () => {
    await runCli(['add', '--name', 'api', '--owner', 'alice', '--db', db]);
    const r = await runCli(['check', 'api', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/no health check/i);
  });

  it('check runs a command check and exits 0', async () => {
    await runCli(['add', '--name', 'api', '--owner', 'alice', '--health-type', 'command', '--health-target', 'true', '--db', db]);
    const r = await runCli(['check', 'api', '--db', db]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('PASS');
  });

  it('unknown command exits 2', async () => {
    const r = await runCli(['bogus', '--db', db]);
    expect(r.code).toBe(2);
  });
});

describe('CLI unknown flags', () => {
  it('list --bogus exits 2 with usage hint', async () => {
    const r = await runCli(['list', '--bogus', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/Unknown flag/i);
    expect(r.stderr).toMatch(/Usage:/i);
  });

  it('add --bogus exits 2 with usage hint', async () => {
    const r = await runCli(['add', '--name', 'api', '--owner', 'alice', '--bogus', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/Unknown flag/i);
  });
});

describe('CLI status distinct from list', () => {
  it('status prints summary counts and top next action', async () => {
    await runCli(['add', '--name', 'api', '--owner', 'alice', '--db', db]);
    const r = await runCli(['status', '--db', db]);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/Summary: \d+ critical/);
    expect(r.stdout).toMatch(/Top next action:/);
  });
});

describe('CLI usage hints on errors', () => {
  it('check <unknown> prints usage hint', async () => {
    const r = await runCli(['check', 'nope', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/not found/i);
    expect(r.stderr).toMatch(/Usage: serviceledger check/i);
  });

  it('add missing owner prints usage hint', async () => {
    const r = await runCli(['add', '--name', 'api', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/--owner is required/i);
    expect(r.stderr).toMatch(/Usage: serviceledger add/i);
  });

  it('unknown command prints usage hint', async () => {
    const r = await runCli(['bogus', '--db', db]);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/Usage:/i);
  });
});
