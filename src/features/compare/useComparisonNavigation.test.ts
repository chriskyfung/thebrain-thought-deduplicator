import { describe, it, expect } from 'vitest';
import { navigationToastFor } from './useComparisonNavigation.js';

const result = (
  action: 'already-active' | 'focused' | 'activated' | 'opened',
  foregroundRestored?: boolean
) => ({ ok: true, action, foregroundRestored }) as const;

describe('navigationToastFor', () => {
  it('already-active: info toast, ignores restore suffix', () => {
    const toast = navigationToastFor(
      result('already-active', true),
      'Artificial Intelligence',
      'Brain A'
    );
    expect(toast).toEqual({
      title: 'Already Active',
      message: 'Artificial Intelligence is already focused in Brain A.',
      type: 'info',
    });
  });

  it('focused: info toast with restore suffix when restored', () => {
    const toast = navigationToastFor(result('focused', true), 'Artificial Intelligence', 'Brain A');
    expect(toast.message).toContain(' — you are back on your original tab');
    expect(toast.type).toBe('info');
  });

  it('focused: info toast with could-not-restore suffix when restore failed', () => {
    const toast = navigationToastFor(
      result('focused', false),
      'Artificial Intelligence',
      'Brain B'
    );
    expect(toast.message).toContain(' — your previous tab could not be restored');
    expect(toast.type).toBe('info');
  });

  it('focused: no suffix when foregroundRestored is undefined', () => {
    const toast = navigationToastFor(result('focused'), 'Artificial Intelligence', 'Brain A');
    expect(toast.message).toBe(
      'Artificial Intelligence is already active in Brain A; switch to that tab to view it.'
    );
    expect(toast.type).toBe('info');
  });

  it('activated: success toast', () => {
    const toast = navigationToastFor(
      result('activated', true),
      'Artificial Intelligence',
      'Brain B'
    );
    expect(toast.title).toBe('Thought Activated');
    expect(toast.message).toBe(
      'Navigated to Artificial Intelligence in Brain B. — you are back on your original tab'
    );
    expect(toast.type).toBe('success');
  });

  it('opened: success toast', () => {
    const toast = navigationToastFor(result('opened', false), 'Artificial Intelligence', 'Brain A');
    expect(toast.title).toBe('Brain Opened');
    expect(toast.message).toBe(
      'Artificial Intelligence opened in Brain A and activated. — your previous tab could not be restored'
    );
    expect(toast.type).toBe('success');
  });

  it('unknown action: falls back to Thought Activated success toast', () => {
    const toast = navigationToastFor(
      result('weird' as 'already-active' | 'focused' | 'activated' | 'opened'),
      'Artificial Intelligence',
      'Brain A'
    );
    expect(toast.title).toBe('Thought Activated');
    expect(toast.message).toBe('Navigated to Artificial Intelligence in Brain A.');
    expect(toast.type).toBe('success');
  });
});
