import { describe, it, expect } from 'vitest';
import { errorMessage } from './errorMessage.js';

describe('errorMessage', () => {
  it('returns Error.message for Error instances', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage(new TypeError('bad type'))).toBe('bad type');
  });

  it('returns an empty string for an Error with no message', () => {
    expect(errorMessage(new Error())).toBe('');
  });

  it('stringifies non-Error thrown values as a fallback', () => {
    expect(errorMessage('string error')).toBe('string error');
    expect(errorMessage(42)).toBe('42');
    expect(errorMessage(null)).toBe('null');
    expect(errorMessage(undefined)).toBe('undefined');
    // Plain objects stringify via String(), matching the previous inline idiom.
    expect(errorMessage({ foo: 'bar' })).toBe('[object Object]');
  });
});
