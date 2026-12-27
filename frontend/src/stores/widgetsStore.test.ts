import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '../lib/bridge';
import type { WidgetOptions, WidgetStatus } from '../types/widgets';
import { useWidgetsStore } from './widgetsStore';

vi.mock('../lib/bridge', () => ({ invoke: vi.fn() }));
const call = vi.mocked(invoke);
const store = () => useWidgetsStore.getState();

const status = (change: Partial<WidgetStatus> = {}) => ({ running: false, options: { theme: 'auto' } as WidgetOptions, ...change }) as WidgetStatus;

describe('widgetsStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    call.mockReset();
    useWidgetsStore.setState({ status: status(), pending: {}, busy: null, error: null });
  });
  afterEach(() => vi.useRealTimers());

  it('shows a choice at once and sends quick changes together', async () => {
    const applied = status({ options: { theme: 'dark', edge: 'top' } as WidgetOptions });
    call.mockResolvedValue(applied);
    store().set('theme', 'dark');
    store().set('edge', 'top');
    expect(store().pending).toEqual({ theme: 'dark', edge: 'top' });
    expect(call).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(call.mock.calls).toEqual([['widgets_configure', { patch: { theme: 'dark', edge: 'top' } }]]);
    expect(store()).toMatchObject({ pending: {}, status: applied });
  });

  it('keeps a choice that was made while the last one was on its way', async () => {
    let answer: (value: WidgetStatus) => void = () => {};
    call.mockReturnValueOnce(new Promise<WidgetStatus>((resolve) => (answer = resolve))).mockResolvedValue(status());
    store().set('iconSize', 20);
    await vi.advanceTimersByTimeAsync(250);
    store().set('iconSize', 24);
    answer(status());
    await vi.advanceTimersByTimeAsync(0);
    expect(store().pending).toEqual({ iconSize: 24 });
    await vi.runAllTimersAsync();
    expect(call).toHaveBeenLastCalledWith('widgets_configure', { patch: { iconSize: 24 } });
    expect(store().pending).toEqual({});
  });

  it('goes back to what is in effect when a change fails, and says why', async () => {
    call.mockRejectedValue(new Error('the widgets don’t answer'));
    store().set('theme', 'dark');
    await vi.runAllTimersAsync();
    expect(store()).toMatchObject({ pending: {}, error: 'the widgets don’t answer' });
  });

  it('keeps what was chosen after a change that fails', async () => {
    let fail: (reason: Error) => void = () => {};
    call.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    store().set('theme', 'dark');
    await vi.advanceTimersByTimeAsync(250);
    store().set('iconSize', 20);
    fail(new Error('no answer'));
    await vi.advanceTimersByTimeAsync(0);
    expect(store().pending).toEqual({ iconSize: 20 });
  });

  it('forgets that the state could not be read once it can', async () => {
    call.mockRejectedValueOnce(new Error('busy'));
    await store().refresh();
    expect(store().error).toBe('busy');
    call.mockResolvedValue(status());
    await store().refresh();
    expect(store().error).toBeNull();
  });

  it('sends pending choices before it turns the widgets on', async () => {
    call.mockResolvedValue(status({ running: true }));
    store().set('theme', 'light');
    await store().start(false);
    expect(call.mock.calls.map(([command]) => command)).toEqual(['widgets_configure', 'widgets_start']);
    expect(store()).toMatchObject({ busy: null, status: { running: true } });
  });

  it('does one thing at a time', async () => {
    useWidgetsStore.setState({ busy: 'start' });
    await store().stop();
    await store().refresh();
    expect(call).not.toHaveBeenCalled();
  });
});
