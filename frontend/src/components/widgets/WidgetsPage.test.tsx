import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '../../lib/bridge';
import { WIDGET_DEFAULTS } from '../../lib/widgetDefaults';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetStatus } from '../../types/widgets';
import { supportWarning } from './catalog';
import { WidgetsPage } from './WidgetsPage';

vi.mock('../../lib/bridge', () => ({ invoke: vi.fn(), insideTauri: false, bridgeAvailable: true }));
const call = vi.mocked(invoke);

const base: WidgetStatus = {
  support: 'full', windowsBuild: 26100, hasBattery: false, available: true, smoothVersion: '0.6.0',
  running: false, trial: false, transparency: true, taskbarHidden: false, startWithWindows: false, trayIcons: 0, screens: [], optionsError: null,
  options: { ...WIDGET_DEFAULTS, theme: 'dark', islands: ['cpu', 'status', 'pill', 'apps'] },
};

function open(change: Partial<WidgetStatus> = {}) {
  const status = { ...base, ...change };
  call.mockImplementation(async (command) => {
    if (command === 'widgets_start') return { ...status, running: true };
    if (command === 'window_wallpaper') return { image: null, color: null };
    if (command === 'widgets_render') throw new Error('not in this test');
    return status;
  });
  useWidgetsStore.setState({ status, pending: {}, busy: null, error: null });
  render(<WidgetsPage />);
}
const started = () => call.mock.calls.filter(([command]) => command === 'widgets_start');
const press = (name: string, within: ParentNode = document) =>
  fireEvent.click(Array.from(within.querySelectorAll('button')).find((button) => button.textContent === name)!);

describe('WidgetsPage', () => {
  beforeEach(() => {
    window.matchMedia ??= vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    call.mockReset();
    localStorage.clear();
  });

  it('asks once before it replaces the taskbar', async () => {
    open();
    press('Turn on');
    expect(started()).toEqual([]);
    press('Turn on', await screen.findByRole('dialog'));
    await waitFor(() => expect(started()).toEqual([['widgets_start', { trial: false }]]));
    expect(await screen.findByText('Widgets are on')).toBeInTheDocument();
    cleanup();
    call.mockReset();
    open();
    press('Turn on');
    await waitFor(() => expect(started()).toHaveLength(1));
  });

  it('starts a trial without a question, since it replaces nothing', async () => {
    open();
    press('Try beside the taskbar');
    await waitFor(() => expect(started()).toEqual([['widgets_start', { trial: true }]]));
  });

  it('says so at the top when the taskbar was left hidden', async () => {
    open({ taskbarHidden: true });
    press('Bring it back now');
    await waitFor(() => expect(call).toHaveBeenCalledWith('widgets_stop'));
    cleanup();
    open({ taskbarHidden: true, running: true });
    expect(screen.queryByText('Bring it back now')).toBeNull();
  });

  it('can always bring back a hidden taskbar', async () => {
    open({ taskbarHidden: true });
    press('Bring it back');
    await waitFor(() => expect(call).toHaveBeenCalledWith('widgets_stop'));
  });

  it('says what the widgets leave out on a desktop PC', () => {
    open();
    expect(screen.getByText(/leave battery and power saving out/)).toBeInTheDocument();
    cleanup();
    open({ hasBattery: true });
    expect(screen.getByText(/show its battery and power saving/)).toBeInTheDocument();
  });

  it('warns on Windows 10 and blocks where it cannot run', () => {
    expect(supportWarning({ support: 'full' })).toBeNull();
    expect(supportWarning({ support: 'windows10' })).toContain('Windows 11');
    open({ support: 'none' });
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeDisabled();
    cleanup();
    open({ available: false });
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeDisabled();
    expect(screen.getByText(/missing from the app’s folder/)).toBeInTheDocument();
  });
});
