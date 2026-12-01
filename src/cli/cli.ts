#!/usr/bin/env node
import { ServiceStore } from '../core/store.js';
import { computeNextAction } from '../core/nextAction.js';
import type { HealthCheckType } from '../core/schema.js';

export interface CliResult { code: number; stdout: string; stderr: string }

const DEFAULT_DB = process.env.SERVICELEDGER_DB ?? 'serviceledger.db';

function parseFlags(args: string[]): { positional: string[]; flags: Record<string, string | boolean> } {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) { flags[key] = next; i++; }
      else flags[key] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}

function dbPath(flags: Record<string, string | boolean>): string {
  return typeof flags.db === 'string' ? flags.db : DEFAULT_DB;
}

function fmtService(s: any, next: any): string {
  const lines = [
    `${s.name}  [${s.healthType ?? 'no-check'}]`,
    `  owner: ${s.owner ?? '(none)'}`,
    `  why-held: ${s.whyHeld ?? '(none)'}`,
    `  port: ${s.port ?? '-'}  url: ${s.url ?? '-'}`,
    `  next: [${next.priority}] ${next.action} — ${next.reason}`,
  ];
  return lines.join('\n');
}

function usageFor(cmd: string | undefined): string {
  switch (cmd) {
    case 'add': return 'Usage: serviceledger add --name N --owner O [--port P] [--url U] [--why-held R] [--health-type http|tcp|command] [--health-target T] [--db <path>]';
    case 'list': return 'Usage: serviceledger list [--db <path>]';
    case 'status': return 'Usage: serviceledger status [--db <path>]';
    case 'check': return 'Usage: serviceledger check <name> [--db <path>]';
    default: return 'Usage: serviceledger <command> [options] (add|list|check|status)';
  }
}

export async function runCli(argv: string[], env: NodeJS.ProcessEnv = process.env): Promise<CliResult> {
  const out: string[] = [];
  const err: string[] = [];
  const log = (s: string) => out.push(s);
  const error = (s: string) => err.push(s);
  const { positional, flags } = parseFlags(argv);
  const cmd = positional[0];

  try {
  const ALLOWED: Record<string, string[]> = {
      add: ['name', 'owner', 'port', 'url', 'why-held', 'health-type', 'health-target', 'db', 'help'],
      list: ['db', 'help'],
      status: ['db', 'help'],
      check: ['db', 'help'],
    };
    if (cmd && ALLOWED[cmd]) {
      const allowed = ALLOWED[cmd];
      const unknown = Object.keys(flags).filter((k) => !allowed.includes(k));
      if (unknown.length) {
        throw new Error(`Unknown flag(s): ${unknown.map((k) => '--' + k).join(', ')}`);
      }
    }
    if (!cmd || cmd === 'help' || flags.help) {
      log('Usage: serviceledger <command> [options]\n\nCommands:\n  add --name N --owner O [--port P] [--url U] [--why-held R] [--health-type http|tcp|command] [--health-target T]\n  list\n  check <name>\n  status\n\nOptions: --db <path> (default ./serviceledger.db or $SERVICELEDGER_DB)');
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    const store = new ServiceStore(dbPath(flags));
    try {
      if (cmd === 'add') {
        const name = flags.name as string | undefined;
        const owner = flags.owner as string | undefined;
        if (!name) throw new Error('--name is required');
        if (!owner) throw new Error('--owner is required');
        const port = flags.port !== undefined ? Number(flags.port) : null;
        const svc = store.add({
          name,
          owner,
          port: port === null || Number.isNaN(port) ? null : port,
          url: (flags.url as string) ?? null,
          whyHeld: (flags['why-held'] as string) ?? null,
          healthType: (flags['health-type'] as HealthCheckType) ?? null,
          healthTarget: (flags['health-target'] as string) ?? null,
        });
        log(`Added service "${svc.name}" (id ${svc.id})`);
      } else if (cmd === 'list' || cmd === 'status') {
        const services = store.list();
        if (services.length === 0) { log('No services registered.'); }
        else {
          for (const s of services) {
            const latest = store.latestHealthCheck(s.id);
            const next = computeNextAction(s, latest ? { ok: !!latest.ok, checkedAt: latest.checked_at, message: latest.message ?? '' } : null);
            log(fmtService(s, next));
          }
          if (cmd === 'status') {
            const counts = { critical: 0, warning: 0, info: 0, ok: 0 } as Record<string, number>;
            const ranked: { s: any; next: any }[] = [];
            for (const s of services) {
              const latest = store.latestHealthCheck(s.id);
              const next = computeNextAction(s, latest ? { ok: !!latest.ok, checkedAt: latest.checked_at, message: latest.message ?? '' } : null);
              counts[next.priority]++;
              ranked.push({ s, next });
            }
            const order = { critical: 0, warning: 1, info: 2, ok: 3 } as Record<string, number>;
            ranked.sort((a, b) => order[a.next.priority] - order[b.next.priority]);
            log(`\nSummary: ${counts.critical} critical, ${counts.warning} warning, ${counts.info} info, ${counts.ok} ok (${services.length} total)`);
            const top = ranked[0];
            if (top && top.next.priority !== 'ok') {
              log(`Top next action: ${top.s.name} — ${top.next.action} — ${top.next.reason}`);
            } else {
              log('Top next action: none — all services healthy');
            }
          }
        }
      } else if (cmd === 'check') {
        const name = positional[1];
        if (!name) throw new Error('check requires a service name');
        const svc = store.get(name);
        if (!svc) throw new Error(`Service "${name}" not found`);
        const result = await store.check(svc);
        log(`${svc.name}: ${result.ok ? 'PASS' : 'FAIL'} (${result.durationMs}ms) ${result.message}`);
        return { code: result.ok ? 0 : 1, stdout: out.join('\n'), stderr: err.join('\n') };
      } else {
        throw new Error(`Unknown command "${cmd}"`);
      }
    } finally {
      store.close();
    }
    return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
  } catch (e: any) {
    error(e?.message ?? String(e));
    error(usageFor(cmd));
    return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
  }
}
