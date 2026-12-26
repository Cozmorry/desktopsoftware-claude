import { Check, Image, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { GlassCard } from '../ui/GlassCard';
import { Switch } from '../ui/Switch';
import { GLASS_APPS } from './catalog';
import { ChoiceRow, Row, Rows, SwitchRow } from './rows';
import { WidgetSettings } from './WidgetsFrame';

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

function AccentPicker({ value }: { value: string }) {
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

/** What the glass behind other windows does, or why there can be none now. */
function glassNote(options: WidgetOptions, windows10: boolean, running: boolean): string {
  if (windows10) return 'Needs Windows 11.';
  if (options.glass === 'solid') return 'Choose Live or Wallpaper above to use it.';
  const what = 'The blurred glass of the widgets as the background of other windows. Nothing in those programs is changed. Games, full-screen windows and programs running as administrator are left alone.';
  return running ? what : `${what} It shows while the widgets are on.`;
}

function GlassWindows({ options }: { options: WidgetOptions }) {
  const set = useWidgetsStore((s) => s.set);
  const running = useWidgetsStore((s) => s.status?.running ?? false);
  const windows10 = useWidgetsStore((s) => s.status?.support === 'windows10');
  const possible = !windows10 && options.glass !== 'solid';
  const chosen = options.glassApps;
  const toggle = (id: string) => set('glassApps', chosen.includes(id) ? chosen.filter((app) => app !== id) : [...chosen, id]);
  return (
    <GlassCard title="Windows with glass" subtitle={glassNote(options, windows10, running)}>
      <Rows>
        {GLASS_APPS.map(({ id, label, hint, icon }) => (
          <Row key={id} icon={icon} title={label} {...(hint ? { hint } : {})}>
            <Switch label={`Glass for ${label}`} checked={possible && chosen.includes(id)} disabled={!possible} onChange={() => toggle(id)} />
          </Row>
        ))}
        {possible && chosen.length > 0 && <SwitchRow options={options} name="glassMotion" title="Springy opening" hint="New windows fade in and spring up like the panels of the bar." />}
      </Rows>
    </GlassCard>
  );
}

function Controls({ options }: { options: WidgetOptions }) {
  const battery = useWidgetsStore((s) => s.status?.hasBattery ?? false);
  return (
    <>
      <GlassCard title="Colours">
        <Rows>
          <ChoiceRow
            options={options} name="theme" title="Theme"
            choices={[{ value: 'auto', label: 'Like Windows' }, { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
          />
          <Row title="Accent" hint="Wallpaper picks a colour from your picture and follows it when it changes.">
            <AccentPicker value={options.accent} />
          </Row>
          <ChoiceRow
            options={options} name="glass" title="Glass"
            hint={
              { live: 'Blurs the windows behind it. Windows 11 only.', wallpaper: `Shows your blurred wallpaper. Lighter on the graphics card${battery ? ' and the battery' : ''}.`, solid: 'No transparency.' }[options.glass]
            }
            choices={[{ value: 'live', label: 'Live' }, { value: 'wallpaper', label: 'Wallpaper' }, { value: 'solid', label: 'Solid' }]}
          />
        </Rows>
      </GlassCard>
      <GlassWindows options={options} />
      <GlassCard title="Size and movement">
        <Rows>
          <ChoiceRow
            options={options} name="size" title="Size of everything"
            choices={[{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }, { value: 'larger', label: 'Larger' }]}
          />
          <ChoiceRow
            options={options} name="motion" title="Movement"
            hint="Nothing moves when Windows is set to show no animations."
            choices={[{ value: 'springy', label: 'Springy' }, { value: 'calm', label: 'Calm' }]}
          />
        </Rows>
      </GlassCard>
    </>
  );
}

export function WidgetLookPage() {
  return <WidgetSettings preview="desktop">{(options) => <Controls options={options} />}</WidgetSettings>;
}
