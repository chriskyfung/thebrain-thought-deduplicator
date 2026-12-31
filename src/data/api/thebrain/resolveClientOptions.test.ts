import { describe, it, expect } from 'vitest';
import { resolveClientOptions } from './resolveClientOptions.js';
import { DEMO_BASE_URL } from '@/data/mocks/demoBase.js';

const realConfig = {
  baseUrl: 'http://[IP_ADDRESS]:9999/api',
  apiKey: 'sentinel-real-key',
};

describe('resolveClientOptions', () => {
  it('demo mode → DEMO_BASE_URL with empty apiKey, ignoring real config', () => {
    const out = resolveClientOptions({
      isDemoActive: true,
      config: realConfig,
    });
    expect(out.baseUrl).toBe(DEMO_BASE_URL);
    expect(out.apiKey).toBe('');
  });

  it('non-demo → real config verbatim', () => {
    const out = resolveClientOptions({
      isDemoActive: false,
      config: realConfig,
    });
    expect(out.baseUrl).toBe(realConfig.baseUrl);
    expect(out.apiKey).toBe(realConfig.apiKey);
  });

  it('demo mode + full override → override wins', () => {
    const out = resolveClientOptions({
      isDemoActive: true,
      config: realConfig,
      override: { baseUrl: 'http://custom.example/api', apiKey: 'override-key' },
    });
    expect(out.baseUrl).toBe('http://custom.example/api');
    expect(out.apiKey).toBe('override-key');
  });

  it('demo mode + baseUrl-only override still strips real apiKey', () => {
    const out = resolveClientOptions({
      isDemoActive: true,
      config: realConfig,
      override: { baseUrl: 'http://custom.example/api' },
    });
    expect(out.baseUrl).toBe('http://custom.example/api');
    expect(out.apiKey).toBe('');
  });

  it('non-demo + partial override falls back per-field to config', () => {
    const out = resolveClientOptions({
      isDemoActive: false,
      config: realConfig,
      override: { apiKey: 'partial-key' },
    });
    expect(out.baseUrl).toBe(realConfig.baseUrl);
    expect(out.apiKey).toBe('partial-key');
  });
});
