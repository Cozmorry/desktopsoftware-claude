import { KeyboardReadout } from '../keyboard/KeyboardReadout';
import type { KeyboardSettings } from '../keyboard/types';
import { usePresses } from '../keyboard/usePresses';
import { OverlayPlacement } from './OverlayReadout';

/** The keys on the screen, in the same window as the statistics. */
export function KeyboardHud({ settings, letters }: { settings: KeyboardSettings; letters: Record<number, string> }) {
  const store = usePresses('overlay');
  return (
    <OverlayPlacement settings={settings}>
      <KeyboardReadout settings={settings} letters={letters} store={store} />
    </OverlayPlacement>
  );
}
