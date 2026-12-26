import { describe, it, expect } from 'vitest';
import { parseAppState } from './appState.js';

describe('parseAppState', () => {
  it('parses a well-formed payload', () => {
    const raw = {
      currentBrainId: 'brainA',
      activeThoughtId: 'thoughtA',
      tabs: [{ brainId: 'brainA', activeThoughtId: 'thoughtA', isActive: true }],
    };
    const parsed = parseAppState(raw);
    expect(parsed).not.toBeNull();
    if (parsed) {
      expect(parsed.tabs).toHaveLength(1);
      expect(parsed.currentBrainId).toBe('brainA');
      expect(parsed.activeThoughtId).toBe('thoughtA');
    }
  });

  it('returns null for non-object input', () => {
    expect(parseAppState(null)).toBeNull();
    expect(parseAppState(undefined)).toBeNull();
    expect(parseAppState('not an object')).toBeNull();
    expect(parseAppState(42)).toBeNull();
  });

  it('returns null when tabs is present but not an array', () => {
    expect(parseAppState({ tabs: 'not-an-array' })).toBeNull();
    expect(parseAppState({ tabs: 42 })).toBeNull();
    expect(parseAppState({ tabs: { brainId: 'x' } })).toBeNull();
  });

  it('treats tabs null/undefined as readable with no tabs', () => {
    const withNull = parseAppState({
      tabs: null,
      currentBrainId: 'brainA',
      activeThoughtId: 't',
    });
    expect(withNull).not.toBeNull();
    if (withNull) expect(withNull.tabs).toEqual([]);

    const withoutTabs = parseAppState({ currentBrainId: 'brainA', activeThoughtId: 't' });
    expect(withoutTabs).not.toBeNull();
    if (withoutTabs) expect(withoutTabs.tabs).toEqual([]);
  });

  it('filters out unusable tabs', () => {
    const parsed = parseAppState({
      tabs: [
        { brainId: 'brainA', activeThoughtId: 't1', isActive: true },
        { nope: 'no brainId' },
        null,
        'string',
        { brainId: 'brainB', activeThoughtId: 't2' },
      ],
    });
    expect(parsed).not.toBeNull();
    if (parsed) {
      expect(parsed.tabs).toHaveLength(2);
      expect(parsed.tabs.map((t) => t.brainId)).toEqual(['brainA', 'brainB']);
    }
  });
});
