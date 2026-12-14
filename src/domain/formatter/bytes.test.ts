import { describe, it, expect } from 'vitest';
import { formatBytes, parseBytes } from './bytes.js';

describe('formatBytes', () => {
  const cases = [
    [0, '0 B'],
    [500, '500 B'],
    [1023, '1023 B'],
    [1024, '1.0 KB'],
    [1536, '1.5 KB'],
    [1024 * 1024 - 1, '1024.0 KB'],
    [1024 * 1024, '1.0 MB'],
    [116651, '113.9 KB'], // Real API example: 116651 bytes
    [2508800, '2.4 MB'], // Mock fixture equivalent
    [145408, '142.0 KB'], // Mock fixture equivalent
    [1024 ** 3, '1.0 GB'],
    [1024 ** 4, '1.0 TB'],
  ] as const;

  it.each(cases)('formats %d bytes as %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });

  it('supports custom precision', () => {
    expect(formatBytes(1536, { precision: 0 })).toBe('2 KB');
    expect(formatBytes(1536, { precision: 2 })).toBe('1.50 KB');
  });

  it('handles edge cases', () => {
    expect(formatBytes(-1)).toBe('0 B');
    expect(formatBytes(NaN)).toBe('0 B');
    expect(formatBytes(Infinity)).toBe('0 B');
  });
});

describe('parseBytes', () => {
  it('parses formatted strings back to bytes', () => {
    expect(parseBytes('2.4 MB')).toBe(2516582); // 2.4 * 1024^2
    expect(parseBytes('113.9 KB')).toBe(116634); // ~116651 (rounding)
    expect(parseBytes('500 B')).toBe(500);
  });

  it('returns null for invalid formats', () => {
    expect(parseBytes('invalid')).toBeNull();
    expect(parseBytes('2.4')).toBeNull();
    expect(parseBytes('')).toBeNull();
  });
});
