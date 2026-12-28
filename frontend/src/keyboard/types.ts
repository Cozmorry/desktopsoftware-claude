export type KeyboardSize = 'small' | 'standard' | 'large';
export type KeyboardStyle = 'glass' | 'outline';
export type PressedColor = 'accent' | 'white' | 'green' | 'cyan' | 'yellow';
export type KeyLegends = 'symbols' | 'names';

/** Mirrors `KeyboardSettings` in crates/app/src/keyboard/mod.rs. */
export interface KeyboardSettings {
  enabled: boolean;
  /** Scan codes of the keys shown (see keys.ts). */
  keys: number[];
  mouse: boolean;
  sideButtons: boolean;
  wheel: boolean;
  /** Position as a percentage of the screen, 0 = left / top. */
  x: number;
  y: number;
  size: KeyboardSize;
  /** Opacity of the glass, 0-100. */
  opacity: number;
  style: KeyboardStyle;
  pressedColor: PressedColor;
  legends: KeyLegends;
}

/** Mirrors `Input` in crates/app/src/keyboard/parse.rs. */
export interface KeyboardInput {
  down: number[];
  tapped: number[];
}

export const KEYBOARD_SETTINGS_EVENT = 'keyboard://settings';
export const KEYBOARD_INPUT_EVENT = 'keyboard://input';

/** Mouse buttons and wheel ticks, numbered above every scan code (as in Rust). */
export const MOUSE = {
  left: 0xf001,
  right: 0xf002,
  middle: 0xf003,
  x1: 0xf004,
  x2: 0xf005,
  wheelUp: 0xf006,
  wheelDown: 0xf007,
} as const;
