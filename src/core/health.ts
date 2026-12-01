import { exec } from 'node:child_process';
import net from 'node:net';
import type { HealthCheckType } from './schema.js';

export interface HealthCheckResult {
  serviceId: number;
  serviceName: string;
  type: HealthCheckType;
  target: string;
  ok: boolean;
  durationMs: number;
  message: string;
  checkedAt: string;
}

export interface HealthCheckOptions {
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT = 5000;

export async function runHealthCheck(
  type: HealthCheckType,
  target: string,
  opts: HealthCheckOptions = {},
): Promise<{ ok: boolean; durationMs: number; message: string }> {
  const timeout = opts.timeoutMs ?? DEFAULT_TIMEOUT;
  const start = Date.now();
  try {
    let message = '';
    if (type === 'http') message = await checkHttp(target, timeout);
    else if (type === 'tcp') message = await checkTcp(target, timeout);
    else message = await checkCommand(target, timeout);
    return { ok: true, durationMs: Date.now() - start, message };
  } catch (err: any) {
    return { ok: false, durationMs: Date.now() - start, message: err?.message ?? String(err) };
  }
}

async function checkHttp(url: string, timeout: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: 'manual' });
    if (res.status >= 200 && res.status < 400) return `HTTP ${res.status}`;
    throw new Error(`HTTP ${res.status}`);
  } finally {
    clearTimeout(timer);
  }
}

function checkTcp(target: string, timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const { host, port } = parseHostPort(target);
    const socket = new net.Socket();
    let done = false;
    const finish = (err?: Error, msg?: string) => {
      if (done) return;
      done = true;
      socket.destroy();
      if (err) reject(err); else resolve(msg!);
    };
    const timer = setTimeout(() => finish(new Error(`TCP connect timed out after ${timeout}ms`)), timeout);
    socket.setTimeout(timeout);
    socket.once('connect', () => { clearTimeout(timer); finish(undefined, `TCP connected to ${host}:${port}`); });
    socket.once('timeout', () => { clearTimeout(timer); finish(new Error(`TCP connect timed out after ${timeout}ms`)); });
    socket.once('error', (err) => { clearTimeout(timer); finish(err); });
    socket.connect(port, host);
  });
}

function parseHostPort(target: string): { host: string; port: number } {
  // Accept "host:port" or a URL like http://host:port/path
  if (target.includes('://')) {
    const u = new URL(target);
    return { host: u.hostname, port: Number(u.port) || (u.protocol === 'https:' ? 443 : 80) };
  }
  const idx = target.lastIndexOf(':');
  if (idx === -1) throw new Error(`TCP target must be host:port, got "${target}"`);
  const host = target.slice(0, idx);
  const port = Number(target.slice(idx + 1));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid TCP target "${target}"`);
  return { host, port };
}

function checkCommand(command: string, timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    exec(command, { timeout, shell: '/bin/sh' }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`Command failed (${err.code ?? 'error'}): ${(stderr || stdout || err.message).toString().trim().slice(0, 500)}`));
      } else {
        resolve(`Command exited 0: ${stdout.toString().trim().slice(0, 200)}`.trim());
      }
    });
  });
}
