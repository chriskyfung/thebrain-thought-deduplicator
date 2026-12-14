import type { MatchFlags, MatchCriteria } from './pair.js';

export function matches(flags: MatchFlags, criteria: MatchCriteria): boolean {
  switch (criteria) {
    case 'same_label':
      return flags.same_label;
    case 'same_note':
      return flags.same_note;
    case 'same_graph':
      return flags.same_graph;
    case 'exact_all':
      return flags.exact_all;
    case 'subset_match':
      return flags.subset_match;
    case 'identical_name':
    default:
      return flags.identical_name;
  }
}
