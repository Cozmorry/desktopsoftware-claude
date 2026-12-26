import { Check, FolderOpen, Image, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { GlassCard } from '../ui/GlassCard';
import { Switch } from '../ui/Switch';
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

/** Why File Explorer can't have glass now, or what it does. */
function explorerHint(options: WidgetOptions, windows10: boolean, running: boolean): string {
  if (windows10) return 'Needs Windows 11.';
  if (options.glass === 'solid') return 'Choose Live or Wallpaper above to use it.';
  const what = 'Its windows get the same blurred glass as the widgets. File Explorer itself is not changed, and it is back to normal when you turn this or the widgets off.';
  return running ? what : `${what} It shows while the widgets are on.`;
}

function ExplorerGlass({ options }: { options: WidgetOptions }) {
  const set = useWidgetsStore((s) => s.set);
  const running = useWidgetsStore((s) => s.status?.running ?? false);
  const windows10 = useWidgetsStore((s) => s.status?.support === 'windows10');
  const possible = !windows10 && options.glass !== 'solid';
  return (
    <GlassCard title="File Explorer">
      <Rows>
        <Row icon={FolderOpen} title="Glass background" hint={explorerHint(options, windows10, running)}>
          <Switch label="Glass background for File Explorer" checked={options.explorerGlass && possible} disabled={!possible} onChange={() => set('explorerGlass', !options.explorerGlass)} />
        </Row>
        {options.explorerGlass && possible && <SwitchRow options={options} name="explorerMotion" title="Springy opening" hint="New windows fade in and spring up like the panels of the bar." />}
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
      <ExplorerGlass options={options} />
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
