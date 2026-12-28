import type { KeyboardSettings } from './types';

/** Pixels of one key unit at 100 %, the space between keys included. */
export const UNIT = 38;
export const SIZE_MIN = 50;
export const SIZE_MAX = 250;
/** Width of the mouse drawing by its height. */
export const MOUSE_ASPECT = 0.64;

/** The mouse's height in key units: its shape beside one row and beside six. */
export function mouseUnits(layout: { height: number; width: number }): number {
  return layout.width > 0 ? Math.min(4.5, Math.max(3.4, layout.height)) : 4;
}

export interface Sizes {
  /** Pixels of one key unit. */
  key: number;
  /** The same for the mouse. */
  mouse: number;
}

/**
 * The key units of the keys and of the mouse, made smaller where they would
 * not fit into `room`.
 */
export function sizes(settings: KeyboardSettings, layout: { width: number; height: number }, room?: { width: number; height: number }): Sizes {
  const key = (UNIT * settings.size) / 100;
  const mouse = settings.sameSize ? key : (UNIT * settings.mouseSize) / 100;
  if (!room) return { key, mouse };
  // As in keyboard.css: 0.1 of a unit around, 0.6 between keys and mouse.
  const keys = { width: layout.width ? key * (layout.width + 0.2) : 0, height: layout.width ? key * (layout.height + 0.2) : 0 };
  const drawn = settings.mouse ? { width: mouse * mouseUnits(layout) * MOUSE_ASPECT, height: mouse * mouseUnits(layout) } : { width: 0, height: 0 };
  const fit = (width: number, height: number) => Math.min(1, width ? room.width / width : 1, height ? room.height / height : 1);
  if (settings.separate) {
    return { key: key * fit(keys.width, keys.height), mouse: mouse * fit(drawn.width, drawn.height) };
  }
  const gap = keys.width && drawn.width ? key * 0.6 : 0;
  const scale = fit(keys.width + gap + drawn.width, Math.max(keys.height, drawn.height));
  return { key: key * scale, mouse: mouse * scale };
}
