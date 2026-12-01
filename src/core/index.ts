export const CORE_VERSION = '0.1.0';

export interface CoreHealth {
  status: 'ok';
  version: string;
}

export function coreHealth(): CoreHealth {
  return { status: 'ok', version: CORE_VERSION };
}

export * from './schema.js';
export * from './store.js';
export * from './health.js';
export * from './nextAction.js';
