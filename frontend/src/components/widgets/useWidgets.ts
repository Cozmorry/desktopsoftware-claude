import { useEffect, useMemo } from 'react';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';

const REFRESH_MS = 4000;

/**
 * Keeps the state fresh while a Widgets page is open: the widgets can also be
 * turned off, changed or removed from their own menus.
 */
export function useWidgetRefresh() {
  const refresh = useWidgetsStore((s) => s.refresh);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);
}

/** Saved settings with the pending choices on top. */
export function useWidgetOptions(): WidgetOptions | null {
  const saved = useWidgetsStore((s) => s.status?.options ?? null);
  const draft = useWidgetsStore((s) => s.draft);
  return useMemo(() => (saved ? { ...saved, ...draft } : null), [saved, draft]);
}
