import { ALL_KEYS, type KeyDef } from './keys';

/** A chosen key at its place in the overlay, in key units. */
export interface PlacedKey {
  key: KeyDef;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The widest empty strip left between two groups of keys. */
const GAP_X = 0.5;
const GAP_Y = 0.25;

const NUMBER_ROW = 1.25;
const BOTTOM_ROW = 5.25;
/** Keys left of this are the typing block. */
const MAIN_END = 15;
const SPACE = 0x39;
const ESCAPE = 0x01;
const GRAVE = 0x29;
const SPACE_WIDTH = 6.25;
const SPACE_MIN = 2;

/** How far everything from `start` on moves back, to shorten empty strips to `gap`. */
function closer(spans: [start: number, size: number][], gap: number): (at: number) => number {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const cuts: [from: number, by: number][] = [];
  let end = 0;
  let first = true;
  for (const [start, size] of sorted) {
    // Nothing is left of the first key; later only long gaps are shortened.
    const allowed = first ? 0 : gap;
    if (start - end > allowed) cuts.push([start, start - end - allowed]);
    end = Math.max(end, start + size);
    first = false;
  }
  return (at) => at - cuts.reduce((sum, [from, by]) => (at >= from ? sum + by : sum), 0);
}

/** Escape moves down beside 1 when nothing else would be in its row. */
function dropEscape(keys: PlacedKey[]) {
  const escape = keys.find((placed) => placed.key.scan === ESCAPE);
  const alone = !keys.some((placed) => placed.y === 0 && placed !== escape);
  const digits = keys.some((placed) => placed.y === NUMBER_ROW && placed.x < MAIN_END);
  const free = !keys.some((placed) => placed.key.scan === GRAVE);
  if (escape && alone && digits && free) escape.y = NUMBER_ROW;
}

/**
 * The bottom row has keys people leave out (Windows), and a space bar that
 * reaches far past a left half. Modifiers sit side by side, and the space bar
 * ends where the other keys end.
 */
function tidyBottomRow(keys: PlacedKey[]) {
  const space = keys.find((placed) => placed.key.scan === SPACE);
  if (!space) return;
  const row = keys.filter((placed) => placed.y === BOTTOM_ROW && placed.x < MAIN_END);
  const left = row.filter((placed) => placed.x < space.x).sort((a, b) => a.x - b.x);
  const right = row.some((placed) => placed.x > space.x);
  let at = left[0]?.x;
  for (const placed of left) {
    placed.x = at!;
    at = at! + placed.w;
  }
  const end = space.x + space.w;
  space.x = at ?? space.x;
  if (right) {
    space.w = end - space.x;
    return;
  }
  const others = keys.filter((placed) => placed !== space && placed.y !== BOTTOM_ROW && placed.x < MAIN_END);
  const reach = others.length ? Math.max(...others.map((placed) => placed.x + placed.w)) - space.x : SPACE_WIDTH;
  space.w = Math.min(SPACE_WIDTH, Math.max(SPACE_MIN, reach));
}

/** The chosen keys at their real places, with empty rows and columns closed up. */
export function layoutKeys(codes: readonly number[]): { keys: PlacedKey[]; width: number; height: number } {
  const chosen = new Set(codes);
  const keys: PlacedKey[] = ALL_KEYS.filter((key) => chosen.has(key.scan)).map((key) => ({ key, x: key.x, y: key.y, w: key.w, h: key.h }));
  dropEscape(keys);
  tidyBottomRow(keys);
  const moveX = closer(keys.map((placed) => [placed.x, placed.w]), GAP_X);
  const moveY = closer(keys.map((placed) => [placed.y, placed.h]), GAP_Y);
  const placed = keys.map((key) => ({ ...key, x: moveX(key.x), y: moveY(key.y) }));
  return {
    keys: placed,
    width: Math.max(0, ...placed.map((key) => key.x + key.w)),
    height: Math.max(0, ...placed.map((key) => key.y + key.h)),
  };
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/** The key an arrow key goes to on the drawing of the whole keyboard. */
export function neighbour(scan: number, direction: Direction): number {
  const from = ALL_KEYS.find((key) => key.scan === scan);
  if (!from) return scan;
  const centre = (key: KeyDef) => ({ x: key.x + key.w / 2, y: key.y + key.h / 2 });
  const a = centre(from);
  const sideways = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  let best = scan;
  let score = Infinity;
  for (const key of ALL_KEYS) {
    if (key === from) continue;
    const b = centre(key);
    const along = (sideways ? b.x - a.x : b.y - a.y) * sign;
    const across = Math.abs(sideways ? b.y - a.y : b.x - a.x);
    // Sideways stays in the row.
    if (along <= 0.1 || (sideways && !(key.y < from.y + from.h && from.y < key.y + key.h))) continue;
    // Up and down take the next row first, then the nearest key in it.
    const next = sideways ? along : along * 10 + across;
    if (next < score) {
      score = next;
      best = key.scan;
    }
  }
  return best;
}
