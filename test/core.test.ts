import { describe, it, expect } from 'vitest';
import { coreHealth, CORE_VERSION } from '../src/core/index.js';

describe('core', () => {
  it('reports ok health', () => {
    expect(coreHealth()).toEqual({ status: 'ok', version: CORE_VERSION });
  });
});
