import { useEffect, useState } from 'react';
import { resolveMode, useSystemDark } from '../lib/appearance';
import { invoke } from '../lib/bridge';
import type { AppSettings } from '../types/models';
import { OverlayPlacement, OverlayReadout } from './OverlayReadout';
import { useLiveSnapshot } from './useLiveSnapshot';
import { useOverlaySettings } from './useOverlaySettings';

/**
 * The HUD window: a transparent, click-through layer over the whole primary
 * monitor (the shell sets that up). It only draws the readout.
 */
export function OverlayHud() {
  const { settings } = useOverlaySettings();
  const snapshot = useLiveSnapshot();
  const [app, setApp] = useState<AppSettings | null>(null);
  const systemDark = useSystemDark();

  // The font color "Accent" is the accent of the app, so the look is read
  // again whenever the overlay changes.
  useEffect(() => {
    invoke<AppSettings>('get_settings').then(setApp).catch(() => {});
  }, [settings]);
  useEffect(() => {
    if (!app) return;
    const root = document.documentElement;
    root.dataset.theme = app.theme;
    root.dataset.mode = resolveMode(app.mode, systemDark);
  }, [app, systemDark]);

  if (!settings) return null;
  return (
    <div className="fixed inset-0 overflow-hidden">
      <OverlayPlacement settings={settings}>
        <OverlayReadout settings={settings} snapshot={snapshot} />
      </OverlayPlacement>
    </div>
  );
}
