import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  PRE_DEMO_CONFIG_KEY,
  savePreDemoSnapshot,
  restorePreDemoSnapshot,
  clearPreDemoSnapshot,
} from './demoSnapshot.js';

const snapshot = {
  baseUrl: 'http://localhost:11522',
  apiKey: 'key',
  brainA: { id: 'brain-a', label: 'Brain A' },
  brainB: { id: 'brain-b', label: 'Brain B' },
};

describe('demoSnapshot', () => {
  beforeEach(() => {
    sessionStorage.removeItem(PRE_DEMO_CONFIG_KEY);
  });

  afterEach(() => {
    sessionStorage.removeItem(PRE_DEMO_CONFIG_KEY);
  });

  it('round-trips a config through sessionStorage', () => {
    savePreDemoSnapshot(snapshot);
    expect(restorePreDemoSnapshot()).toEqual(snapshot);
    expect(sessionStorage.getItem(PRE_DEMO_CONFIG_KEY)).toBe(JSON.stringify(snapshot));
  });

  it('returns null when no snapshot exists', () => {
    expect(restorePreDemoSnapshot()).toBeNull();
  });

  it('returns null for malformed JSON', () => {
    sessionStorage.setItem(PRE_DEMO_CONFIG_KEY, 'not-json');
    expect(restorePreDemoSnapshot()).toBeNull();
  });

  it('returns null for schema-invalid snapshot', () => {
    sessionStorage.setItem(
      PRE_DEMO_CONFIG_KEY,
      JSON.stringify({ brainA: { id: null as unknown as string, label: '' } })
    );
    expect(restorePreDemoSnapshot()).toBeNull();
  });

  it('clears the snapshot', () => {
    savePreDemoSnapshot(snapshot);
    clearPreDemoSnapshot();
    expect(sessionStorage.getItem(PRE_DEMO_CONFIG_KEY)).toBeNull();
    expect(restorePreDemoSnapshot()).toBeNull();
  });
});
