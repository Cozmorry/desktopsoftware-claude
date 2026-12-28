import { Monitor } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { OverlayPlacement } from '../overlay/OverlayReadout';
import { KeyboardReadout } from './KeyboardReadout';
import type { PressStore } from './press';
import type { KeyboardSettings } from './types';

const clamp = (value: number) => Math.round(Math.min(100, Math.max(0, value)));

/**
 * The screen in small: the keys exactly where and how they are on the real
 * one. Drag them, or focus them and use the arrow keys.
 */
export function KeyboardPreview({
  settings,
  letters,
  store,
  onMove,
}: {
  settings: KeyboardSettings;
  letters: Record<number, string>;
  store: PressStore;
  onMove: (x: number, y: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  /** Where the keys are while being dragged, before it is saved. */
  const [drag, setDrag] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const screen = { width: window.screen.width || 1920, height: window.screen.height || 1080 };
  const scale = width / screen.width;

  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth || 640));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const shown = drag ? { ...settings, x: drag.x, y: drag.y } : settings;

  const grab = (event: React.PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ x: settings.x, y: settings.y, dx: event.clientX - rect.left, dy: event.clientY - rect.top });
  };
  const move = (event: React.PointerEvent<HTMLElement>) => {
    const screenBox = box.current?.getBoundingClientRect();
    if (!drag || !screenBox) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const free = { x: screenBox.width - rect.width, y: screenBox.height - rect.height };
    setDrag({
      ...drag,
      x: free.x > 0 ? clamp(((event.clientX - screenBox.left - drag.dx) / free.x) * 100) : drag.x,
      y: free.y > 0 ? clamp(((event.clientY - screenBox.top - drag.dy) / free.y) * 100) : drag.y,
    });
  };
  const drop = () => {
    if (!drag) return;
    setDrag(null);
    if (drag.x !== settings.x || drag.y !== settings.y) onMove(drag.x, drag.y);
  };
  const nudge = (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 10 : 1;
    const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const delta = by[event.key];
    if (!delta) return;
    event.preventDefault();
    onMove(clamp(settings.x + delta[0]), clamp(settings.y + delta[1]));
  };

  return (
    <div
      ref={box}
      className="relative w-full overflow-hidden rounded-[14px] border border-[var(--glass-border)]"
      style={{ aspectRatio: `${screen.width} / ${screen.height}`, background: 'linear-gradient(135deg, rgb(var(--accent-rgb) / 0.18), rgb(0 0 0 / 0.55) 45%, rgb(0 0 0 / 0.75))' }}
    >
      <Monitor size={56} strokeWidth={1} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--hud-white)] opacity-10" aria-hidden />
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: screen.width, height: screen.height, transform: `scale(${scale})` }}>
        <OverlayPlacement settings={shown}>
          <div
            tabIndex={0}
            role="group"
            aria-label={`Keys on the screen, ${shown.x}% across and ${shown.y}% down. Drag, or use the arrow keys to move.`}
            className="cursor-grab touch-none rounded-[8px] active:cursor-grabbing"
            onPointerDown={grab}
            onPointerMove={move}
            onPointerUp={drop}
            onPointerCancel={drop}
            onKeyDown={nudge}
          >
            <KeyboardReadout settings={shown} letters={letters} store={store} />
          </div>
        </OverlayPlacement>
      </div>
    </div>
  );
}
