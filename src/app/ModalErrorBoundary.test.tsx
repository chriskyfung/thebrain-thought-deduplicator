import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModalErrorBoundary, ModalLoadingFallback } from './ModalErrorBoundary';

function ThrowingChild(): never {
  throw new Error('Chunk load failed');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ModalErrorBoundary', () => {
  it('renders children when no error is thrown', () => {
    render(
      <ModalErrorBoundary onClose={vi.fn()}>
        <div role="dialog">Loaded dialog</div>
      </ModalErrorBoundary>
    );

    expect(screen.getByRole('dialog').textContent).toContain('Loaded dialog');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('catches child errors, renders alertdialog fallback, and wires Close and Reload', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = vi.fn();
    const onReload = vi.fn();

    render(
      <ModalErrorBoundary onClose={onClose} onReload={onReload}>
        <ThrowingChild />
      </ModalErrorBoundary>
    );

    const alert = screen.getByRole('alertdialog');
    expect(alert.textContent).toContain('Failed to load dialog');

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(onReload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape key in the error fallback', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = vi.fn();

    render(
      <ModalErrorBoundary onClose={onClose}>
        <ThrowingChild />
      </ModalErrorBoundary>
    );

    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ModalLoadingFallback', () => {
  it('renders an accessible status indicator with custom label', () => {
    render(<ModalLoadingFallback label="Loading settings…" />);

    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Loading settings…');
  });
});
