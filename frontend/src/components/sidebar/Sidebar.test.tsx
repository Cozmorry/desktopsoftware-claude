import { fireEvent, render, screen } from '@testing-library/react';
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

  it('leads to all settings, whether the widgets run or not, and only in their section', () => {
    for (const running of [true, false]) {
      useUiStore.setState({ view: 'widgets', mode: 'widgets' });
      useWidgetsStore.setState({ status: { running } as WidgetStatus });
      const { unmount } = render(<Sidebar />);
      fireEvent.click(screen.getByRole('button', { name: 'All settings of the widgets' }));
      expect(useUiStore.getState().view).toBe('widgetAll');
      expect(invoke).not.toHaveBeenCalledWith('widgets_open_settings');
      unmount();
    }
    useUiStore.setState({ view: 'dashboard', mode: 'utility' });
    render(<Sidebar />);
    expect(screen.queryByText('All settings')).toBeNull();
  });
});
