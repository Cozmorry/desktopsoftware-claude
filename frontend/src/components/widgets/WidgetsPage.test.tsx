import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '../../lib/bridge';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetStatus } from '../../types/widgets';
import { supportWarning } from './catalog';
import { WidgetsPage } from './WidgetsPage';

vi.mock('../../lib/bridge', () => ({ invoke: vi.fn(), insideTauri: false, bridgeAvailable: true }));
const call = vi.mocked(invoke);

const base: WidgetStatus = {
  support: 'full', windowsBuild: 26100, hasBattery: false, downloaded: false, installed: false, version: null, offeredVersion: '0.5.0', downloadBytes: 3_563_520,
  running: false, trial: false, taskbarHidden: false, startWithWindows: false, optionsError: null,
  options: {
    theme: 'dark', glass: 'live', accent: '', motion: 'springy', size: 'normal', edge: 'bottom', hide: 'never', iconSize: 26,
    allScreens: true, floatingPanels: false, magnify: true, islands: ['cpu', 'status', 'pill', 'apps'],
    music: true, timer: true, stash: true, todo: true, notifications: true, calendar: true,
    replaceTaskbar: true, winKey: true, altTab: true, clipboardKey: true, clipboardHistory: true, updateChecks: true,
  },
};

function open(change: Partial<WidgetStatus> = {}) {
  const status = { ...base, ...change };
  call.mockImplementation(async (command) => {
    if (command === 'widgets_status') return status;
    if (command === 'widgets_start') return { ...status, running: true, installed: true };
    if (command === 'window_wallpaper') return { image: null, color: null };
    return status;
  });
  useWidgetsStore.setState({ status, draft: {}, busy: null, error: null });
  render(<WidgetsPage />);
}
const started = () => call.mock.calls.filter(([command]) => command === 'widgets_start');

describe('WidgetsPage', () => {
  beforeEach(() => {
    window.matchMedia ??= vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    call.mockReset();
  });

  it('asks before it replaces the taskbar for the first time', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(started()).toEqual([]);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Smooth 0.5.0');
    fireEvent.click(Array.from(dialog.querySelectorAll('button')).find((button) => button.textContent === 'Turn on')!);
    await waitFor(() => expect(started()).toEqual([['widgets_start', { trial: false }]]));
    expect(await screen.findByText('Widgets are on')).toBeInTheDocument();
  });

  it('starts a trial without a question, since it changes nothing', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Try first' }));
    await waitFor(() => expect(started()).toEqual([['widgets_start', { trial: true }]]));
  });

  it('can always bring back a hidden taskbar', async () => {
    open({ installed: true, taskbarHidden: true });
    fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
    await waitFor(() => expect(call).toHaveBeenCalledWith('widgets_stop'));
  });

  it('names the battery only on a laptop', () => {
    open();
    expect(screen.getByText(/It has no battery/)).toBeInTheDocument();
    expect(screen.queryByText(/battery and power saving\.$/)).toBeNull();
    cleanup();
    open({ hasBattery: true });
    expect(screen.getByText(/The bar shows its battery/)).toBeInTheDocument();
    expect(screen.getByText(/brightness, battery and power saving/)).toBeInTheDocument();
  });

  it('warns on Windows 10 and blocks only where it cannot run', () => {
    expect(supportWarning({ support: 'full' })).toBeNull();
    expect(supportWarning({ support: 'windows10' })).toContain('Windows 11');
    open({ support: 'none' });
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeDisabled();
  });
});
