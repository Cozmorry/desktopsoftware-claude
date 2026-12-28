import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '../lib/bridge';
import { messageOf } from '../lib/errors';
import { onBackendEvent } from '../lib/events';
import { KEYBOARD_SETTINGS_EVENT, type KeyboardSettings } from './types';

/**
 * Keyboard overlay settings, shared by the HUD, the Keyboard page and the
 * overlay controls, and the letters of the user's keyboard layout.
 */
export function useKeyboardSettings() {
  const [settings, setSettings] = useState<KeyboardSettings | null>(null);
  const [letters, setLetters] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<KeyboardSettings | null>(null);
  latest.current = settings;

  useEffect(() => {
    invoke<KeyboardSettings>('keyboard_get').then(setSettings).catch(() => {});
    invoke<Record<number, string>>('keyboard_labels').then((found) => setLetters(found ?? {})).catch(() => {});
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void onBackendEvent<KeyboardSettings>(KEYBOARD_SETTINGS_EVENT, setSettings).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const update = useCallback(async (patch: Partial<KeyboardSettings>) => {
    const current = latest.current;
    if (!current) return;
    const next = { ...current, ...patch };
    latest.current = next; // Two quick changes build on each other.
    setSettings(next);
    try {
      await invoke<KeyboardSettings>('keyboard_set', { settings: next });
      setError(null);
    } catch (refused) {
      setSettings(current);
      setError(messageOf(refused));
    }
  }, []);

  return { settings, letters, update, error };
}
