import { describe, expect, it } from 'vitest';
import { env, parseEnv, DEFAULT_API_BASE_URL, LEGACY_API_BASE_URLS } from './env.js';

describe('env', () => {
  it('defaults VITE_API_BASE_URL to /api/v2', () => {
    expect(env.VITE_API_BASE_URL).toBe('/api/v2');
  });

  it('accepts relative /api (v1 fallback)', () => {
    expect(parseEnv({ VITE_API_BASE_URL: '/api' }).VITE_API_BASE_URL).toBe('/api');
  });

  it('accepts absolute URL (direct mode)', () => {
    expect(parseEnv({ VITE_API_BASE_URL: 'http://localhost:9999/api' }).VITE_API_BASE_URL).toBe(
      'http://localhost:9999/api'
    );
  });

  it('strips trailing slashes but keeps bare root', () => {
    expect(parseEnv({ VITE_API_BASE_URL: '/api/v2/' }).VITE_API_BASE_URL).toBe('/api/v2');
    expect(parseEnv({ VITE_API_BASE_URL: '/' }).VITE_API_BASE_URL).toBe('/');
  });

  it('rejects relative path without leading slash', () => {
    expect(() => parseEnv({ VITE_API_BASE_URL: 'api/v2' })).toThrow();
  });

  it('rejects non-URL bare token', () => {
    expect(() => parseEnv({ VITE_API_BASE_URL: 'not-a-url' })).toThrow();
  });

  it('exports the seed and legacy-base constants', () => {
    expect(DEFAULT_API_BASE_URL).toBe('/api/v2');
    expect(LEGACY_API_BASE_URLS).toEqual(['http://localhost:8001/api', 'http://localhost:8001']);
  });
});
