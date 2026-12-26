import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '../../lib/bridge';
import { useUiStore } from '../../stores/uiStore';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetStatus } from '../../types/widgets';
import { Sidebar } from './Sidebar';

vi.mock('../../lib/bridge', () => ({ invoke: vi.fn(async () => null), insideTauri: false, bridgeAvailable: false }));

describe('Widgets sidebar', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockClear();
    useUiStore.setState({ view: 'widgets', mode: 'widgets' });
  });

  it('opens all settings of running widgets', async () => {
    useWidgetsStore.setState({ status: { running: true } as WidgetStatus });
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Open all widget settings' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('widgets_open_settings'));
  });

  it('leads to the switch while they are off, and stays out of the other sections', () => {
    useWidgetsStore.setState({ status: { running: false } as WidgetStatus });
    const { unmount } = render(<Sidebar />);
    useUiStore.setState({ view: 'widgetLook', mode: 'widgets' });
    fireEvent.click(screen.getByRole('button', { name: /turn the widgets on first/ }));
    expect(useUiStore.getState().view).toBe('widgets');
    expect(invoke).not.toHaveBeenCalledWith('widgets_open_settings');
    unmount();
    useUiStore.setState({ view: 'dashboard', mode: 'utility' });
    render(<Sidebar />);
    expect(screen.queryByText('All settings')).toBeNull();
  });
});
