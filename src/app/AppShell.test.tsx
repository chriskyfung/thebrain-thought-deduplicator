import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppShell } from './AppShell';
import { useUIStore } from '@/state/uiStore';
import { useScanStore } from '@/state/scanStore';

vi.mock('@tanstack/react-query-devtools', () => ({
  ReactQueryDevtools: () => null,
}));

beforeEach(() => {
  useUIStore.setState({
    configModalOpen: false,
    compareModalOpen: false,
    mergeModalOpen: false,
    mergePairId: null,
    confirmModalOpen: false,
    activePairId: null,
    mobileSidebarOpen: false,
  });
  useScanStore.getState().reset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AppShell scan panel toggle', () => {
  it('renders a toggle button that opens and closes the mobile sidebar', () => {
    act(() => {
      render(<AppShell>children</AppShell>);
    });

    const toggle = screen.getByRole('button', { name: 'Open scan settings' });
    expect(toggle).toBeDefined();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('scan-panel');

    act(() => {
      fireEvent.click(toggle);
    });
    expect(useUIStore.getState().mobileSidebarOpen).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Close scan settings' })).toBeDefined();

    act(() => {
      fireEvent.click(toggle);
    });
    expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('announces in-progress scan percentage in the toggle label', () => {
    act(() => {
      useScanStore.getState().setScanning(true);
      useScanStore.getState().setProgress(42, 'Scanning…');
    });

    render(<AppShell>children</AppShell>);

    const toggle = screen.getByRole('button', {
      name: /Open scan settings, scan in progress 42%/,
    });
    expect(toggle).toBeDefined();
  });

  it('renders children inside main', () => {
    render(<AppShell>shell children</AppShell>);
    expect(screen.getByText('shell children')).toBeDefined();
  });

  it('keeps the original h-16 header height', () => {
    render(<AppShell>children</AppShell>);
    const header = document.querySelector('header');
    expect(header!.classList.contains('h-16')).toBe(true);
  });

  it('keeps "Close scan settings" as the base label when open and scanning', () => {
    act(() => {
      useScanStore.getState().setScanning(true);
      useScanStore.getState().setProgress(42, 'Scanning…');
      useUIStore.getState().setMobileSidebarOpen(true);
    });

    render(<AppShell>children</AppShell>);

    const toggle = screen.getByRole('button', {
      name: /Close scan settings, scan in progress 42%/,
    });
    expect(toggle).toBeDefined();
  });

  it('does not render a progress bar when not scanning', () => {
    render(<AppShell>children</AppShell>);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('renders a progress bar with aria-valuenow when scanning', () => {
    act(() => {
      useScanStore.getState().setScanning(true);
      useScanStore.getState().setProgress(75, 'Inspecting…');
    });

    render(<AppShell>children</AppShell>);

    const progressBar = screen.getByRole('progressbar', { name: 'Scan progress' });
    expect(progressBar.getAttribute('aria-valuenow')).toBe('75');
    expect(progressBar.getAttribute('aria-valuemin')).toBe('0');
    expect(progressBar.getAttribute('aria-valuemax')).toBe('100');
  });
});
