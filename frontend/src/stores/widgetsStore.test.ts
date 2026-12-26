import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '../lib/bridge';
import type { WidgetOptions, WidgetStatus } from '../types/widgets';
import { useWidgetsStore } from './widgetsStore';

vi.mock('../lib/bridge', () => ({ invoke: vi.fn() }));
const call = vi.mocked(invoke);

const status = (change: Partial<WidgetStatus> = {}) =>
  ({ running: false, options: { theme: 'auto', islands: ['status', 'pill', 'apps'] } as unknown as WidgetOptions, ...change }) as WidgetStatus;

describe('widgetsStore', () => {
  beforeEach(() => {
    call.mockReset();
    useWidgetsStore.setState({ status: status(), draft: {}, busy: null, error: null });
  });

  it('keeps a choice as a draft and forgets it when it is set back', () => {
    const { set } = useWidgetsStore.getState();
    set('theme', 'dark');
    set('islands', ['pill', 'status', 'apps']);
    expect(useWidgetsStore.getState().draft).toEqual({ theme: 'dark', islands: ['pill', 'status', 'apps'] });
    set('theme', 'auto');
    set('islands', ['status', 'pill', 'apps']);
    expect(useWidgetsStore.getState().draft).toEqual({});
  });

  it('applies pending choices before it turns the widgets on', async () => {
    call.mockResolvedValueOnce(status()).mockResolvedValueOnce(status({ running: true }));
    useWidgetsStore.getState().set('theme', 'light');
    await useWidgetsStore.getState().start(false);
    expect(call.mock.calls).toEqual([
      ['widgets_configure', { patch: { theme: 'light' } }],
      ['widgets_start', { trial: false }],
    ]);
    expect(useWidgetsStore.getState()).toMatchObject({ draft: {}, busy: null, error: null, status: { running: true } });
  });

  it('keeps the draft and shows the reason when applying fails', async () => {
    call.mockRejectedValueOnce(new Error('it did not start in time')).mockResolvedValue(status());
    useWidgetsStore.getState().set('theme', 'dark');
    await useWidgetsStore.getState().apply();
    expect(useWidgetsStore.getState()).toMatchObject({ draft: { theme: 'dark' }, busy: null, error: 'it did not start in time' });
  });

  it('does one thing at a time', async () => {
    useWidgetsStore.setState({ busy: 'start' });
    await useWidgetsStore.getState().stop();
    await useWidgetsStore.getState().refresh();
    expect(call).not.toHaveBeenCalled();
  });
});
