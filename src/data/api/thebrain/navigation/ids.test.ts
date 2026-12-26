import { describe, it, expect } from 'vitest';
import { idsEqual, normalizeId } from './ids.js';

describe('idsEqual', () => {
  it('treats null/undefined as not equal to anything, including each other', () => {
    expect(idsEqual(null, null)).toBe(false);
    expect(idsEqual(undefined, undefined)).toBe(false);
    expect(idsEqual(null, 'brainA')).toBe(false);
    expect(idsEqual('brainA', undefined)).toBe(false);
    expect(idsEqual(null, undefined)).toBe(false);
  });

  it('is case- and whitespace-insensitive for strings', () => {
    expect(idsEqual('BrainA', 'braina')).toBe(true);
    expect(idsEqual('  BrainA  ', 'braina')).toBe(true);
    expect(idsEqual('BRAIN-A', 'brain-a')).toBe(true);
    expect(idsEqual('brainA', 'brainB')).toBe(false);
    expect(idsEqual('', '')).toBe(true);
  });
});

describe('normalizeId', () => {
  it('normalizes to a lowercase, trimmed string', () => {
    expect(normalizeId('  BrainA  ')).toBe('braina');
    expect(normalizeId('BRAIN-A')).toBe('brain-a');
  });

  it('maps null/undefined to an empty string', () => {
    expect(normalizeId(null)).toBe('');
    expect(normalizeId(undefined)).toBe('');
  });
});
