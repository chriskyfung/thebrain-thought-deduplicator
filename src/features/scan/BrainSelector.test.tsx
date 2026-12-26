import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrainSelector } from './BrainSelector.js';

const availableBrains = [
  { id: 'brain-1', name: 'Brain One' },
  { id: 'brain-2', name: 'Brain Two' },
];

const renderSelector = (props: Partial<Parameters<typeof BrainSelector>[0]> = {}) => {
  const onChange = vi.fn();
  const onFetch = vi.fn();
  const utils = render(
    <BrainSelector
      side="A"
      brain={{ id: 'brain-1', label: 'Brain One' }}
      orphan={null}
      availableBrains={availableBrains}
      onChange={onChange}
      onFetch={onFetch}
      {...props}
    />
  );
  return { ...utils, onChange, onFetch };
};

describe('BrainSelector', () => {
  it('renders the side label and placeholder option', () => {
    renderSelector({ side: 'A' });
    expect(screen.getByText('Brain A (Left)')).toBeDefined();
    expect(screen.getByRole('option', { name: 'Select Brain A...' })).toBeDefined();
  });

  it('renders Brain B label and placeholder option', () => {
    renderSelector({ side: 'B' });
    expect(screen.getByText('Brain B (Right)')).toBeDefined();
    expect(screen.getByRole('option', { name: 'Select Brain B...' })).toBeDefined();
  });

  it('renders the current brain as the selected option', () => {
    renderSelector({ brain: { id: 'brain-2', label: 'Brain Two' } });
    const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    expect(select).toBeDefined();
    expect(select.value).toBe('brain-2');
  });

  it('renders the orphan option when the brain is absent from the catalogue', () => {
    renderSelector({
      brain: { id: 'orphan-x', label: 'Orphan X' },
      orphan: { id: 'orphan-x', label: 'Orphan X' },
      availableBrains: [],
    });
    expect(screen.getByRole('option', { name: 'Orphan X' })).toBeDefined();
  });

  it('does not render an orphan option when orphan is null', () => {
    renderSelector({ orphan: null, availableBrains: [] });
    const selects = screen.getAllByRole('combobox') as HTMLSelectElement[];
    expect(selects[0]!).toBeDefined();
    expect(selects[0]!.value).toBe('');
  });

  it('renders available brains as options', () => {
    renderSelector({ availableBrains, orphan: null });
    expect(screen.getByRole('option', { name: 'Brain One' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Brain Two' })).toBeDefined();
  });

  it('calls onChange when a different brain is selected', () => {
    const { onChange } = renderSelector({ orphan: null });
    const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    expect(select).toBeDefined();
    fireEvent.change(select, { target: { value: 'brain-2' } });
    expect(onChange).toHaveBeenCalledWith('brain-2');
  });

  it('calls onFetch when the fetch button is clicked', () => {
    const { onFetch } = renderSelector();
    const btn = screen.getByRole('button', { name: /Fetch Brains/ });
    expect(btn).toBeDefined();
    fireEvent.click(btn);
    expect(onFetch).toHaveBeenCalled();
  });
});
