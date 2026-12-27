import { create } from 'zustand';
import { invoke } from '../lib/bridge';
import type { WidgetOptions, WidgetStatus } from '../types/widgets';

export type WidgetTask = 'try' | 'start' | 'stop' | 'autostart' | 'repair';

/** Changes made in quick succession (a slider, a few switches) go together. */
const GATHER_MS = 200;

interface WidgetsState {
  status: WidgetStatus | null;
  /** Choices on their way to the widgets. The pages show them already. */
  pending: Partial<WidgetOptions>;
  busy: WidgetTask | null;
  error: string | null;
  refresh: () => Promise<void>;
  /** Changes a setting; running widgets show it at once. */
  set: <K extends keyof WidgetOptions>(key: K, value: WidgetOptions[K]) => void;
  /** `trial`: beside the taskbar. */
  start: (trial: boolean) => Promise<void>;
  stop: () => Promise<void>;
  setAutostart: (enabled: boolean) => Promise<void>;
  openSettings: () => Promise<void>;
  /** Keeps a settings file that can't be read and starts with a new one. */
  repair: () => Promise<void>;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** State of the Widgets section, shared by its pages and the sidebar card. */
export const useWidgetsStore = create<WidgetsState>((set, get) => {
  let timer: number | undefined;
  let sending: Promise<void> | null = null;
  /** The message on screen is about reading the state, so a good answer clears it. */
  let unread = false;

  const send = async () => {
    const patch = get().pending;
    if (Object.keys(patch).length === 0) return;
    try {
      const status = await invoke<WidgetStatus>('widgets_configure', { patch });
      // What was chosen again in the meantime is still on its way.
      const left = Object.entries(get().pending).filter(([key, value]) => patch[key as keyof WidgetOptions] !== value);
      set({ status, pending: Object.fromEntries(left) });
    } catch (error) {
      // Back to what is really in effect, but not for what was chosen since.
      const left = Object.entries(get().pending).filter(([key, value]) => patch[key as keyof WidgetOptions] !== value);
      unread = false;
      set({ pending: Object.fromEntries(left), error: messageOf(error) });
    }
  };
  /** Sends what is pending, after what is being sent. */
  const flush = async () => {
    window.clearTimeout(timer);
    while (sending) await sending;
    sending = send().finally(() => {
      sending = null;
    });
    await sending;
  };

  const run = async (task: WidgetTask, work: () => Promise<WidgetStatus>) => {
    if (get().busy) return;
    set({ busy: task, error: null });
    try {
      await flush();
      set({ status: await work() });
    } catch (error) {
      set({ error: messageOf(error) });
    } finally {
      set({ busy: null });
      // A failed step may still have changed something.
      if (get().error) void get().refresh();
    }
  };

  return {
    status: null,
    pending: {},
    busy: null,
    error: null,
    refresh: async () => {
      if (get().busy || sending) return;
      try {
        const status = await invoke<WidgetStatus>('widgets_status');
        // An answer from before a change that has started since is out of date.
        if (!get().busy && !sending) set(unread ? { status, error: null } : { status });
        unread = false;
      } catch (error) {
        unread = true;
        set({ error: messageOf(error) });
      }
    },
    set: (key, value) => {
      set({ pending: { ...get().pending, [key]: value }, error: null });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void flush(), GATHER_MS);
    },
    start: (trial) => run(trial ? 'try' : 'start', () => invoke<WidgetStatus>('widgets_start', { trial })),
    stop: () => run('stop', () => invoke<WidgetStatus>('widgets_stop')),
    setAutostart: (enabled) => run('autostart', () => invoke<WidgetStatus>('widgets_autostart', { enabled })),
    repair: () => run('repair', () => invoke<WidgetStatus>('widgets_repair')),
    openSettings: async () => {
      try {
        await invoke('widgets_open_settings');
      } catch (error) {
        set({ error: messageOf(error) });
      }
    },
  };
});
