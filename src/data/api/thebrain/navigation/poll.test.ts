import { describe, it, expect, vi, beforeEach } from 'vitest';
import { pollUntil, defaultSleep } from './poll.js';

describe('pollUntil', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('returns true when the condition is true immediately', async () => {
    const condition = vi.fn().mockReturnValue(true);
    const result = await pollUntil(condition, {
      timeoutMs: 1000,
      intervalMs: 10,
      sleep: defaultSleep,
      label: 'x',
    });
    expect(result).toBe(true);
    expect(condition).toHaveBeenCalledTimes(1);
  });

  it('returns true once the condition becomes true', async () => {
    let calls = 0;
    const condition = () => {
      calls++;
      return calls >= 3;
    };
    const result = await pollUntil(condition, {
      timeoutMs: 1000,
      intervalMs: 10,
      sleep: defaultSleep,
      label: 'x',
    });
    expect(result).toBe(true);
    expect(calls).toBe(3);
  });

  it('returns false after the timeout elapses', async () => {
    const condition = vi.fn().mockReturnValue(false);
    const start = Date.now();
    const result = await pollUntil(condition, {
      timeoutMs: 60,
      intervalMs: 10,
      sleep: defaultSleep,
      label: 'x',
    });
    expect(result).toBe(false);
    expect(Date.now() - start).toBeGreaterThanOrEqual(50);
  });

  it('skips transient condition errors and keeps waiting', async () => {
    let calls = 0;
    const condition = () => {
      calls++;
      if (calls < 2) throw new Error('transient');
      return true;
    };
    const result = await pollUntil(condition, {
      timeoutMs: 1000,
      intervalMs: 10,
      sleep: defaultSleep,
      label: 'x',
    });
    expect(result).toBe(true);
    expect(calls).toBe(2);
    expect(console.warn).toHaveBeenCalled();
  });

  it('invokes sleep with intervalMs between polls', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    let calls = 0;
    const condition = () => {
      calls++;
      return calls >= 2;
    };
    const result = await pollUntil(condition, {
      timeoutMs: 1000,
      intervalMs: 7,
      sleep,
      label: 'x',
    });
    expect(result).toBe(true);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(7);
  });
});
