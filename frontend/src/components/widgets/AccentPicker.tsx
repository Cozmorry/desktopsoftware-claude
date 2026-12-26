import { Check, Image, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn';
import { useWidgetsStore } from '../../stores/widgetsStore';

const SWATCHES = { midnight: 'Green', cyan: 'Cyan', blue: 'Blue', violet: 'Violet', ember: 'Red', amber: 'Amber', lime: 'Lime' };

interface Swatch {
  label: string;
  colour: string;
}

/** The app's own accent colours, read from the design tokens. */
function useSwatches(): Swatch[] {
  const [swatches, setSwatches] = useState<Swatch[]>([]);
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    setSwatches(
      Object.entries(SWATCHES)
        .map(([name, label]) => ({ label, colour: style.getPropertyValue(`--swatch-${name}`).trim() }))
        .filter(({ colour }) => /^#[0-9a-f]{6}$/i.test(colour)),
    );
  }, []);
  return swatches;
}

/** The colour of buttons and charts: from the wallpaper, from Windows, or one of these. */
export function AccentPicker({ value }: { value: string }) {
  const set = useWidgetsStore((s) => s.set);
  const swatches = useSwatches();
  const own = value.startsWith('#') && !swatches.some(({ colour }) => colour.toLowerCase() === value.toLowerCase());
  const chip = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors';
  const chosen = 'border-accent text-text';
  const other = 'border-[var(--border)] text-muted hover:text-text';
  return (
    <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap items-center gap-2">
      <button type="button" role="radio" aria-checked={value === ''} className={cn(chip, value === '' ? chosen : other)} onClick={() => set('accent', '')}>
        <Image size={13} aria-hidden /> Wallpaper
      </button>
      <button type="button" role="radio" aria-checked={value === 'windows'} className={cn(chip, value === 'windows' ? chosen : other)} onClick={() => set('accent', 'windows')}>
        <Monitor size={13} aria-hidden /> Windows
      </button>
      {[...swatches, ...(own ? [{ label: 'Your own colour', colour: value }] : [])].map(({ label, colour }) => {
        const selected = colour.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={colour}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            onClick={() => set('accent', colour)}
            className="grid h-8 w-8 place-items-center rounded-full"
            style={{ background: colour, outline: selected ? '2px solid var(--text)' : undefined, outlineOffset: 2 }}
          >
            {selected && <Check size={14} style={{ color: 'var(--on-bad)' }} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
