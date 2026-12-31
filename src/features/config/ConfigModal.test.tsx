import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ConfigModal } from './ConfigModal';
import { server } from '@/data/mocks/node.js';
import { MOCK_BRAINS } from '@/data/mocks/fixtures.js';
import { useConfigStore } from '@/state/configStore';
import { useUIStore } from '@/state/uiStore';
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
  useUIStore.setState({ isDemoActive: false });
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

  it('resyncs draft inputs from store when reopened and discards unsaved edits', () => {
    const { rerender } = render(<ConfigModal open={false} onClose={vi.fn()} />);

    act(() => {
      useConfigStore.setState({
        config: { ...defaultConfig, baseUrl: '/api/v2', apiKey: 'secret-token' },
      });
    });

    rerender(<ConfigModal open onClose={vi.fn()} />);
    const baseUrlInput = screen.getByPlaceholderText('/api/v2') as HTMLInputElement;
    const apiKeyInput = screen.getByPlaceholderText(
      'Enter Bearer token if required...'
    ) as HTMLInputElement;
    expect(baseUrlInput.value).toBe('/api/v2');
    expect(apiKeyInput.value).toBe('secret-token');

    // Type unsaved edits, close, and reopen — drafts should revert to stored config.
    fireEvent.change(baseUrlInput, { target: { value: 'http://unsaved.local/api' } });
    fireEvent.change(apiKeyInput, { target: { value: 'unsaved-key' } });
    expect(baseUrlInput.value).toBe('http://unsaved.local/api');

    rerender(<ConfigModal open={false} onClose={vi.fn()} />);
    rerender(<ConfigModal open onClose={vi.fn()} />);

    expect((screen.getByPlaceholderText('/api/v2') as HTMLInputElement).value).toBe('/api/v2');
    expect(
      (screen.getByPlaceholderText('Enter Bearer token if required...') as HTMLInputElement).value
    ).toBe('secret-token');
  });

  it('disables Save/Test and inputs while demo mode is active', () => {
    useUIStore.setState({ isDemoActive: true });
    renderModal();

    const saveBtn = screen.getByRole('button', { name: 'Save Settings' });
    const testBtn = screen.getByRole('button', { name: 'Test Endpoint' });
    const baseUrlInput = screen.getByPlaceholderText('/api/v2') as HTMLInputElement;
    const apiKeyInput = screen.getByPlaceholderText(
      'Enter Bearer token if required...'
    ) as HTMLInputElement;

    expect(saveBtn.hasAttribute('disabled')).toBe(true);
    expect(testBtn.hasAttribute('disabled')).toBe(true);
    expect(baseUrlInput.disabled).toBe(true);
    expect(apiKeyInput.disabled).toBe(true);
    expect(screen.getByText(/Demo mode is active/)).toBeDefined();
  });
});
