import type { WidgetOptions } from '../../types/widgets';
import { together } from './groups';

/** No smaller than that, or it could not be read. */
export const LEAST_FIT = 0.7;

export const SIZE = { small: 0.88, normal: 1, large: 1.14, larger: 1.3 } as const;

/** Usual widths of the islands; the same as in the widgets (smooth_core::layout). */
const WIDTHS: Record<string, number> = {
  status: 230, pill: 190, apps: 388, memory: 134, cpu: 135, disk: 134, network: 168, github: 192, 'screen-time': 144, ai: 40, wallpaper: 40, 'show-desktop': 40, 'task-manager': 72, batteries: 150, voice: 40, search: 40, downloads: 230, steam: 98,
};

/** What islands take next to each other, with the gap after each. `tray` is the number of pinned tray icons. */
function side(islands: string[], tray: number): number {
  const widths = islands.filter((id) => id !== 'tray' || tray > 0).map((id) => (id === 'tray' ? 12 + 32 * tray : (WIDTHS[id] ?? 140)));
  return widths.reduce((sum, width) => sum + width + 8, 0);
}

function sides(islands: string[], tray: number): [number, number] {
  const apps = islands.indexOf('apps');
  return [side(islands.slice(0, apps), tray), side(islands.slice(apps + 1), tray)];
}

/** With the apps in the middle of the screen, both sides get as much as the longer one needs. */
const centredNeeds = (islands: string[], tray: number) => 388 + 2 * (Math.max(...sides(islands, tray)) + 8);

/**
 * The order in which the islands are shown on a screen of this width, with the
 * apps in the middle: what has no room on its side goes over to the end of the
 * other one, the outermost first. `together`: two of them are in one pill,
 * which goes as a whole or not at all.
 */
export function balanced(islands: string[], tray: number, width: number, together: (a: string, b: string) => boolean = () => false): string[] {
  let order = islands;
  while (order.includes('apps') && centredNeeds(order, tray) > width) {
    const apps = order.indexOf('apps');
    const [before, after] = sides(order, tray);
    const left = before >= after;
    // The button for the desktop keeps its corner.
    const end = order.length - (order.at(-1) === 'show-desktop' ? 1 : 0);
    const from = left ? Array.from({ length: apps }, (_, k) => k) : Array.from({ length: end - apps - 1 }, (_, k) => end - 1 - k);
    const now = centredNeeds(order, tray);
    const next = from
      .map((k) => {
        const block = order.filter((id) => id === order[k] || together(id, order[k]!));
        if (block.includes('apps') || order.indexOf(block.at(-1)!) >= end) return order;
        const rest = order.filter((id) => !block.includes(id));
        rest.splice(left ? end - block.length : 0, 0, ...block);
        return rest;
      })
      .find((candidate) => centredNeeds(candidate, tray) < now);
    if (!next) break;
    order = next;
  }
  return order;
}

export interface Fit {
  /** The size at which everything fits, 1 if it does as it is. */
  size: number;
  /** Not even the smallest size is enough. */
  full: boolean;
}

/** `width`: of the screen, in the pixels a page has. */
export function barFit(islands: string[], tray: number, options: Pick<WidgetOptions, 'size' | 'appsInMiddle' | 'combine' | 'groups'>, width: number): Fit {
  const room = width / SIZE[options.size];
  // Downloads are only there now and then, and the bar does not change its size for them.
  islands = islands.filter((id) => id !== 'downloads');
  const needs = options.appsInMiddle ? centredNeeds(balanced(islands, tray, room, together(options)), tray) : side(islands, tray) + 8;
  const wanted = needs <= room ? 1 : Math.floor((room / needs) * 100) / 100;
  return { size: Math.max(LEAST_FIT, wanted), full: wanted < LEAST_FIT };
}

/** "11%" for a size of 0.89. */
export const smaller = (size: number) => `${Math.round((1 - size) * 100)}%`;
