import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ConfigModal } from './ConfigModal';
import { server } from '@/data/mocks/node.js';
import { MOCK_BRAINS } from '@/data/mocks/fixtures.js';
import { useConfigStore } from '@/state/configStore';
import { showNotification } from '@/lib/toast';

vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

const defaultConfig = {
  baseUrl: 'http://localhost:8001/api',
  apiKey: '',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

beforeEach(() => {
  useConfigStore.setState({ config: defaultConfig, availableBrains: [] });
  vi.clearAllMocks();
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  server.close();
});

const renderModal = (open = true) => render(<ConfigModal open={open} onClose={vi.fn()} />);

describe('ConfigModal', () => {
  it('renders without a Fetch Brains button, with Save Settings instead', () => {
    renderModal();
    expect(screen.queryByRole('button', { name: 'Fetch Brains' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Save Settings' })).toBeDefined();
    expect(screen.getByText(/Brains are discovered automatically when you save/)).toBeDefined();
  });

  it('saving triggers loadBrains, closes modal, and shows success toast', async () => {
    const onClose = vi.fn();
    render(<ConfigModal open onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
    await waitFor(() => {
      expect(useConfigStore.getState().availableBrains.length).toBe(MOCK_BRAINS.length);
    });
    expect(onClose).toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledWith(
      'Settings Saved',
      expect.stringContaining('brains refreshed'),
      'success'
    );
  });

  it('persists config and closes even when brain discovery fails', async () => {
    // Unreachable host forces loadBrains to reject; config must still save.
    useConfigStore.setState({
      config: { ...defaultConfig, baseUrl: 'http://localhost:9999/api' },
    });
    const onClose = vi.fn();
    render(<ConfigModal open onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
    await waitFor(() => {
      expect(showNotification).toHaveBeenCalledWith(
        'Settings Saved',
        expect.stringContaining('brain discovery failed'),
        'error'
      );
    });
    expect(onClose).toHaveBeenCalled();
    expect(useConfigStore.getState().config.baseUrl).toBe('http://localhost:9999/api');
  });
});
