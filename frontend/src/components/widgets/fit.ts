import type { WidgetOptions } from '../../types/widgets';

/** No smaller than that, or it could not be read. */
export const LEAST_FIT = 0.7;

export const SIZE = { small: 0.88, normal: 1, large: 1.14, larger: 1.3 } as const;

/** Usual widths of the islands; the same as in the widgets (smooth_core::layout::bar_needs). */
const WIDTHS: Record<string, number> = {
  status: 230, pill: 190, apps: 388, memory: 134, cpu: 135, disk: 134, network: 168, github: 192, 'screen-time': 144, ai: 40, wallpaper: 40, 'show-desktop': 40,
};

/** How much room a full bar takes. `tray` is the number of pinned tray icons. */
export function barNeeds(islands: string[], tray: number): number {
  const widths = islands.filter((id) => id !== 'tray' || tray > 0).map((id) => (id === 'tray' ? 12 + 32 * tray : (WIDTHS[id] ?? 140)));
  return widths.reduce((sum, width) => sum + width + 8, 8);
}

export interface Fit {
  /** The size at which everything fits, 1 if it does as it is. */
  size: number;
  /** Not even the smallest size is enough. */
  full: boolean;
}

/** `width`: of the screen, in the pixels a page has. */
export function barFit(islands: string[], tray: number, options: Pick<WidgetOptions, 'size'>, width: number): Fit {
  const wanted = Math.floor((width / SIZE[options.size] / barNeeds(islands, tray)) * 100) / 100;
  return { size: Math.min(1, Math.max(LEAST_FIT, wanted)), full: wanted < LEAST_FIT };
}

/** "11%" for a size of 0.89. */
export const smaller = (size: number) => `${Math.round((1 - size) * 100)}%`;
