export type HealthCheckType = 'http' | 'tcp' | 'command';

export interface Service {
  id: number;
  name: string;
  port: number | null;
  url: string | null;
  owner: string | null;
  whyHeld: string | null;
  healthType: HealthCheckType | null;
  healthTarget: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceInput {
  name: string;
  port?: number | null;
  url?: string | null;
  owner?: string | null;
  whyHeld?: string | null;
  healthType?: HealthCheckType | null;
  healthTarget?: string | null;
}

export function validateServiceInput(input: ServiceInput): asserts input is ServiceInput & { name: string } {
  if (!input || typeof input !== 'object') throw new Error('Service input must be an object');
  if (typeof input.name !== 'string' || input.name.trim() === '') throw new Error('Service name is required');
  if (input.port !== undefined && input.port !== null) {
    if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) throw new Error('Port must be an integer between 1 and 65535');
  }
  if (input.url !== undefined && input.url !== null && input.url !== '') {
    try { new URL(input.url); } catch { throw new Error('URL must be a valid URL'); }
  }
  if (input.healthType !== undefined && input.healthType !== null) {
    if (!['http', 'tcp', 'command'].includes(input.healthType)) throw new Error('healthType must be http, tcp or command');
  }
  if (typeof input.owner !== 'string' || input.owner.trim() === '') throw new Error('Owner is required');
  if (input.whyHeld !== undefined && input.whyHeld !== null && typeof input.whyHeld !== 'string') throw new Error('whyHeld must be a string');
}
