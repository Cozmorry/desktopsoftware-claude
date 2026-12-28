import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEffect, useState } from 'react';
import { resolveMode, useSystemDark } from '../lib/appearance';
import { insideTauri, invoke } from '../lib/bridge';
import type { HudScreen } from '../keyboard/types';
import { useKeyboardSettings } from '../keyboard/useKeyboardSettings';
import { useScreenAnswer } from '../keyboard/useScreens';
import type { AppSettings } from '../types/models';
import { KeyboardHud } from './KeyboardHud';
import { OverlayPlacement, OverlayReadout } from './OverlayReadout';
import { useLiveSnapshot } from './useLiveSnapshot';
import { useOverlaySettings } from './useOverlaySettings';

/**
 * A HUD window: a transparent, click-through layer over a whole monitor (the
 * shell sets that up). The one on the main monitor draws the statistics, the
 * keys, or both; the ones on other monitors draw the keys.
 */
export function OverlayHud() {
  const { settings } = useOverlaySettings();
  const snapshot = useLiveSnapshot();
  const keyboard = useKeyboardSettings(true);
  const label = insideTauri ? getCurrentWindow().label : 'overlay';
  const main = label === 'overlay';
  const screen = useScreenAnswer<HudScreen>('keyboard_screen');
  const [app, setApp] = useState<AppSettings | null>(null);
  const systemDark = useSystemDark();

  // The font color "Accent" is the accent of the app, so the look is read
  // again whenever the overlay changes.
  useEffect(() => {
    invoke<AppSettings>('get_settings').then(setApp).catch(() => {});
  }, [settings, keyboard.settings?.enabled, keyboard.settings?.pressedColor]);
  useEffect(() => {
    if (!app) return;
    const root = document.documentElement;
    root.dataset.theme = app.theme;
    root.dataset.mode = resolveMode(app.mode, systemDark);
    root.dataset.motion = app.motionLevel;
  }, [app, systemDark]);

  return (
    <div className="fixed inset-0 overflow-hidden">
      {main && settings?.enabled && (
        <OverlayPlacement settings={settings}>
          <OverlayReadout settings={settings} snapshot={snapshot} />
        </OverlayPlacement>
      )}
      {keyboard.settings?.enabled && (screen?.keys ?? main) && (
        <KeyboardHud settings={keyboard.settings} letters={keyboard.letters} label={label} area={screen?.area} />
      )}
    </div>
  );
}
