import { describe, it, expect } from 'vitest';
import { matches } from './criteria.js';
import type { MatchCriteria } from './pair.js';

describe('matches', () => {
  const baseFlags = {
    identical_name: true,
    same_label: false,
    same_note: false,
    same_graph: false,
    exact_all: false,
    subset_match: false,
    a_subset_of_b: false,
    b_subset_of_a: false,
  };

  it('identical_name returns true when flag is true', () => {
    expect(matches({ ...baseFlags, identical_name: true }, 'identical_name')).toBe(true);
  });

  it('same_label returns flag value', () => {
    expect(matches({ ...baseFlags, same_label: true }, 'same_label')).toBe(true);
    expect(matches({ ...baseFlags, same_label: false }, 'same_label')).toBe(false);
  });

  it('same_note returns flag value', () => {
    expect(matches({ ...baseFlags, same_note: true }, 'same_note')).toBe(true);
    expect(matches({ ...baseFlags, same_note: false }, 'same_note')).toBe(false);
  });

  it('same_graph returns flag value', () => {
    expect(matches({ ...baseFlags, same_graph: true }, 'same_graph')).toBe(true);
    expect(matches({ ...baseFlags, same_graph: false }, 'same_graph')).toBe(false);
  });

  it('exact_all returns flag value', () => {
    expect(matches({ ...baseFlags, exact_all: true }, 'exact_all')).toBe(true);
    expect(matches({ ...baseFlags, exact_all: false }, 'exact_all')).toBe(false);
  });

  it('subset_match returns flag value', () => {
    expect(matches({ ...baseFlags, subset_match: true }, 'subset_match')).toBe(true);
    expect(matches({ ...baseFlags, subset_match: false }, 'subset_match')).toBe(false);
  });

  it('defaults to identical_name for unknown criteria', () => {
    expect(
      matches({ ...baseFlags, identical_name: true }, 'unknown' as unknown as MatchCriteria)
    ).toBe(true);
  });
});
