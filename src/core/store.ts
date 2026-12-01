import Database from 'better-sqlite3';
import type { Service, ServiceInput } from './schema.js';
import { runHealthCheck, type HealthCheckResult } from './health.js';
import { validateServiceInput } from './schema.js';

export class ServiceStore {
  private db: Database.Database;

  constructor(path = ':memory:') {
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        port INTEGER,
        url TEXT,
        owner TEXT,
        why_held TEXT,
        health_type TEXT,
        health_target TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS health_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        target TEXT NOT NULL,
        ok INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        message TEXT,
        checked_at TEXT NOT NULL
      );
    `);
    // Migration: existing rows may have NULL/blank owner; mark them unassigned.
    this.db.prepare(`UPDATE services SET owner = 'unassigned' WHERE owner IS NULL OR TRIM(owner) = ''`).run();
  }

  close(): void { this.db.close(); }

  add(input: ServiceInput): Service {
    validateServiceInput(input);
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO services (name, port, url, owner, why_held, health_type, health_target, created_at, updated_at)
      VALUES (@name, @port, @url, @owner, @whyHeld, @healthType, @healthTarget, @now, @now)
    `);
    const info = stmt.run({
      name: input.name.trim(),
      port: input.port ?? null,
      url: input.url ?? null,
      owner: input.owner ?? null,
      whyHeld: input.whyHeld ?? null,
      healthType: input.healthType ?? null,
      healthTarget: input.healthTarget ?? null,
      now,
    });
    return this.get(Number(info.lastInsertRowid))!;
  }

  list(): Service[] {
    const rows = this.db.prepare('SELECT * FROM services ORDER BY name COLLATE NOCASE').all() as any[];
    return rows.map(rowToService);
  }

  get(idOrName: number | string): Service | null {
    const row = typeof idOrName === 'number'
      ? this.db.prepare('SELECT * FROM services WHERE id = ?').get(idOrName)
      : this.db.prepare('SELECT * FROM services WHERE name = ?').get(idOrName);
    return row ? rowToService(row) : null;
  }

  async check(service: Service, opts: { timeoutMs?: number } = {}): Promise<HealthCheckResult> {
    if (!service.healthType || !service.healthTarget) throw new Error(`Service "${service.name}" has no health check configured`);
    const r = await runHealthCheck(service.healthType, service.healthTarget, opts);
    const result: HealthCheckResult = {
      serviceId: service.id,
      serviceName: service.name,
      type: service.healthType,
      target: service.healthTarget,
      ok: r.ok,
      durationMs: r.durationMs,
      message: r.message,
      checkedAt: new Date().toISOString(),
    };
    this.recordHealthCheck(service.id, result);
    return result;
  }

  recordHealthCheck(serviceId: number, result: { type: string; target: string; ok: boolean; durationMs: number; message: string; checkedAt: string }): void {
    this.db.prepare(`
      INSERT INTO health_checks (service_id, type, target, ok, duration_ms, message, checked_at)
      VALUES (@serviceId, @type, @target, @ok, @durationMs, @message, @checkedAt)
    `).run({
      serviceId,
      type: result.type,
      target: result.target,
      ok: result.ok ? 1 : 0,
      durationMs: result.durationMs,
      message: result.message,
      checkedAt: result.checkedAt,
    });
  }

  latestHealthCheck(serviceId: number): any | null {
    const row = this.db.prepare('SELECT * FROM health_checks WHERE service_id = ? ORDER BY id DESC LIMIT 1').get(serviceId);
    return row ?? null;
  }

  listHealthChecks(serviceId: number, limit = 50): any[] {
    return this.db.prepare('SELECT * FROM health_checks WHERE service_id = ? ORDER BY id DESC LIMIT ?').all(serviceId, limit) as any[];
  }

  delete(idOrName: number | string): boolean {
    const res = typeof idOrName === 'number'
      ? this.db.prepare('DELETE FROM services WHERE id = ?').run(idOrName)
      : this.db.prepare('DELETE FROM services WHERE name = ?').run(idOrName);
    return res.changes > 0;
  }
}

function rowToService(row: any): Service {
  return {
    id: row.id,
    name: row.name,
    port: row.port,
    url: row.url,
    owner: row.owner,
    whyHeld: row.why_held,
    healthType: row.health_type,
    healthTarget: row.health_target,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Health check history is stored in a separate table; see health.ts for the runner.
