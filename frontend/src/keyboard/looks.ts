import type { KeyboardSettings, PressedColor } from './types';

/** Pixels of one key unit, the space between keys included. */
export const UNIT: Record<KeyboardSettings['size'], number> = { small: 30, standard: 38, large: 48 };

/** Fill and text of a pressed key. */
export const PRESSED: Record<PressedColor, { fill: string; ink: string }> = {
  accent: { fill: 'var(--a-light)', ink: 'var(--hud-white)' },
  white: { fill: 'var(--hud-white)', ink: 'var(--kb-ink-dark)' },
  green: { fill: 'var(--hud-green)', ink: 'var(--kb-ink-dark)' },
  cyan: { fill: 'var(--hud-cyan)', ink: 'var(--kb-ink-dark)' },
  yellow: { fill: 'var(--hud-yellow)', ink: 'var(--kb-ink-dark)' },
};
