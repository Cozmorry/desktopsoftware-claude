import { useEffect, useState } from 'react';
import { resolveMode, useSystemDark } from '../lib/appearance';
import { invoke } from '../lib/bridge';
import { useKeyboardSettings } from '../keyboard/useKeyboardSettings';
import type { AppSettings } from '../types/models';
import { KeyboardHud } from './KeyboardHud';
import { OverlayPlacement, OverlayReadout } from './OverlayReadout';
import { useLiveSnapshot } from './useLiveSnapshot';
import { useOverlaySettings } from './useOverlaySettings';

/**
 * The HUD window: a transparent, click-through layer over the whole primary
 * monitor (the shell sets that up). It draws the readout, the keys, or both.
 */
export function OverlayHud() {
  const { settings } = useOverlaySettings();
  const snapshot = useLiveSnapshot();
  const keyboard = useKeyboardSettings();
  const [app, setApp] = useState<AppSettings | null>(null);
  const systemDark = useSystemDark();

  // The font color "Accent" is the accent of the app, so the look is read
  // again whenever the overlay changes.
  useEffect(() => {
    invoke<AppSettings>('get_settings').then(setApp).catch(() => {});
  }, [settings, keyboard.settings]);
  useEffect(() => {
    if (!app) return;
    const root = document.documentElement;
    root.dataset.theme = app.theme;
    root.dataset.mode = resolveMode(app.mode, systemDark);
    root.dataset.motion = app.motionLevel;
  }, [app, systemDark]);

  return (
    <div className="fixed inset-0 overflow-hidden">
      {settings?.enabled && (
        <OverlayPlacement settings={settings}>
          <OverlayReadout settings={settings} snapshot={snapshot} />
        </OverlayPlacement>
      )}
      {keyboard.settings?.enabled && <KeyboardHud settings={keyboard.settings} letters={keyboard.letters} />}
    </div>
  );
}
