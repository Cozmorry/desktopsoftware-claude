import { create } from 'zustand';
import { invoke } from '../lib/bridge';
import type { WidgetOptions, WidgetStatus } from '../types/widgets';

export type WidgetTask = 'download' | 'try' | 'start' | 'stop' | 'apply' | 'autostart' | 'uninstall';

interface WidgetsState {
  status: WidgetStatus | null;
  /** Choices not applied yet. The preview shows them right away. */
  draft: Partial<WidgetOptions>;
  busy: WidgetTask | null;
  error: string | null;
  refresh: () => Promise<void>;
  set: <K extends keyof WidgetOptions>(key: K, value: WidgetOptions[K]) => void;
  discard: () => void;
  apply: () => Promise<void>;
  /** Gets the program, to show its real widgets. */
  download: () => Promise<void>;
  /** `trial`: beside the taskbar. Pending choices are applied first. */
  start: (trial: boolean) => Promise<void>;
  stop: () => Promise<void>;
  setAutostart: (enabled: boolean) => Promise<void>;
  openSettings: () => Promise<void>;
  uninstall: () => Promise<void>;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** State of the Widgets section, shared by its pages and the sidebar card. */
export const useWidgetsStore = create<WidgetsState>((set, get) => {
  const run = async (task: WidgetTask, work: () => Promise<WidgetStatus>) => {
    if (get().busy) return;
    set({ busy: task, error: null });
    try {
      set({ status: await work() });
    } catch (error) {
      set({ error: messageOf(error) });
    } finally {
      set({ busy: null });
      // A failed step may still have changed something.
      if (get().error) void get().refresh();
    }
  };
  const applyDraft = async () => {
    const status = await invoke<WidgetStatus>('widgets_configure', { patch: get().draft });
    set({ status, draft: {} });
    return status;
  };
  return {
    status: null,
    draft: {},
    busy: null,
    error: null,
    refresh: async () => {
      if (get().busy) return;
      try {
        const status = await invoke<WidgetStatus>('widgets_status');
        // An answer from before a change that has started since is out of date.
        if (!get().busy) set({ status });
      } catch (error) {
        set({ error: messageOf(error) });
      }
    },
    set: (key, value) => {
      const draft = { ...get().draft, [key]: value };
      const saved = get().status?.options?.[key];
      if (JSON.stringify(saved) === JSON.stringify(value)) delete draft[key];
      set({ draft });
    },
    discard: () => set({ draft: {} }),
    apply: () => run('apply', applyDraft),
    download: () => run('download', () => invoke<WidgetStatus>('widgets_download')),
    start: (trial) =>
      run(trial ? 'try' : 'start', async () => {
        if (Object.keys(get().draft).length > 0) await applyDraft();
        return invoke<WidgetStatus>('widgets_start', { trial });
      }),
    stop: () => run('stop', () => invoke<WidgetStatus>('widgets_stop')),
    setAutostart: (enabled) => run('autostart', () => invoke<WidgetStatus>('widgets_autostart', { enabled })),
    openSettings: async () => {
      try {
        await invoke('widgets_open_settings');
      } catch (error) {
        set({ error: messageOf(error) });
      }
    },
    uninstall: () => run('uninstall', () => invoke<WidgetStatus>('widgets_uninstall')),
  };
});
