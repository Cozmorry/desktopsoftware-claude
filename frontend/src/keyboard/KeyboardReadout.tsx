import { memo, useMemo, type CSSProperties } from 'react';
import { legend } from './keys';
import { PRESSED, UNIT } from './looks';
import { layoutKeys, type PlacedKey } from './layout';
import { MouseDrawing } from './MouseDrawing';
import type { PressStore } from './press';
import { useLit } from './usePresses';
import type { KeyboardSettings } from './types';

const Key = memo(function Key({ placed, text, store }: { placed: PlacedKey; text: string; store: PressStore }) {
  const lit = useLit(store, placed.key.scan);
  return (
    <div
      className="kb-cell"
      style={{
        left: `calc(var(--u) * ${placed.x})`,
        top: `calc(var(--u) * ${placed.y})`,
        width: `calc(var(--u) * ${placed.w})`,
        height: `calc(var(--u) * ${placed.h})`,
      }}
    >
      <div className="kb-key" data-key={placed.key.scan} data-down={lit} data-long={text.length > 2}>
        <span>{text}</span>
      </div>
    </div>
  );
});

/**
 * The keys and the mouse as they are drawn over the screen. Used by the real
 * overlay and by the preview, so the preview is exact.
 */
export function KeyboardReadout({ settings, letters, store }: { settings: KeyboardSettings; letters: Record<number, string>; store: PressStore }) {
  const layout = useMemo(() => layoutKeys(settings.keys), [settings.keys]);
  const unit = UNIT[settings.size];
  const keys = layout.keys.length > 0;
  if (!keys && !settings.mouse) return null;
  // The mouse keeps its shape beside one row of keys and beside six.
  const mouseUnits = keys ? Math.min(4.5, Math.max(3.4, layout.height)) : 4;
  const pressed = PRESSED[settings.pressedColor];
  const style = {
    '--u': `${unit}px`,
    '--kb-a': settings.opacity / 100,
    '--kb-press': pressed.fill,
    '--kb-press-ink': pressed.ink,
  } as CSSProperties;
  return (
    <div className="kb-overlay" data-style={settings.style} style={style}>
      {keys && (
        <div className="relative" style={{ width: unit * layout.width, height: unit * layout.height }}>
          {layout.keys.map((placed) => (
            <Key key={placed.key.scan} placed={placed} text={legend(placed.key, letters, settings.legends === 'symbols')} store={store} />
          ))}
        </div>
      )}
      {settings.mouse && <MouseDrawing height={unit * mouseUnits} wheel={settings.wheel} sideButtons={settings.sideButtons} store={store} />}
    </div>
  );
}
