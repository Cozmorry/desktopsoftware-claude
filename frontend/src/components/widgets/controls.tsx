import { MapPin, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { invoke } from '../../lib/bridge';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions, WidgetTown } from '../../types/widgets';
import { Button, IconButton } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import type { SegmentOption } from '../ui/SegmentedControl';
import { Switch } from '../ui/Switch';
import type { KeysOf } from './rows';

export function Toggle({ options, name, label }: { options: WidgetOptions; name: KeysOf<boolean>; label: string }) {
  const set = useWidgetsStore((s) => s.set);
  return <Switch label={label} checked={options[name]} onChange={() => set(name, !options[name])} />;
}

/** Options with one value out of a few. */
export type ChoiceName = {
  [K in keyof WidgetOptions]: WidgetOptions[K] extends string | number ? K : never;
}[keyof WidgetOptions];

export function Choice<K extends ChoiceName>({ options, name, label, choices }: { options: WidgetOptions; name: K; label: string; choices: SegmentOption<WidgetOptions[K] & (string | number)>[] }) {
  const set = useWidgetsStore((s) => s.set);
  return <SegmentedControl label={label} options={choices} value={options[name] as WidgetOptions[K] & (string | number)} onChange={(value) => set(name, value)} />;
}

const LANGUAGES: [string, string][] = [
  ['auto', 'Like Windows'], ['en', 'English'], ['cs', 'Čeština'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français'], ['hu', 'Magyar'], ['it', 'Italiano'],
  ['ja', '日本語'], ['ko', '한국어'], ['pl', 'Polski'], ['pt', 'Português'], ['ru', 'Русский'], ['tr', 'Türkçe'], ['vi', 'Tiếng Việt'], ['zh-cn', '简体中文'], ['zh-tw', '繁體中文'],
];

/** The language of the widgets. */
export function Language({ value }: { value: string }) {
  const set = useWidgetsStore((s) => s.set);
  return (
    <select className="field w-52" aria-label="Language" value={value} onChange={(event) => set('language', event.target.value)}>
      {LANGUAGES.map(([code, name]) => (
        <option key={code} value={code}>{name}</option>
      ))}
    </select>
  );
}

/** A line of text that takes effect when it is left, or with Enter. */
export function TextControl({ options, name, label, placeholder, clean = (text) => text.trim() }: { options: WidgetOptions; name: Extract<KeysOf<string>, 'name' | 'font' | 'github'>; label: string; placeholder: string; clean?: (text: string) => string }) {
  const set = useWidgetsStore((s) => s.set);
  const saved = options[name];
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  const keep = () => {
    const next = clean(text);
    setText(next);
    if (next !== saved) set(name, next);
  };
  return (
    <input
      className="field w-52" value={text} placeholder={placeholder} aria-label={label} maxLength={120} spellCheck={false}
      onChange={(event) => setText(event.target.value)} onBlur={keep}
      onKeyDown={(event) => {
        if (event.key === 'Enter') keep();
        if (event.key === 'Escape') setText(saved);
      }}
    />
  );
}

/** A slider with its value beside it. */
export function SliderControl({ options, name, label, min, max, step, show }: {
  options: WidgetOptions; name: KeysOf<number>; label: string; min: number; max: number; step: number; show: (value: number) => string;
}) {
  const set = useWidgetsStore((s) => s.set);
  return (
    <label className="flex items-center gap-3">
      <input
        type="range" min={min} max={max} step={step} value={options[name]} aria-label={label}
        onChange={(event) => set(name, Number(event.target.value))}
        className="h-1.5 w-36 cursor-pointer accent-[var(--accent)]"
      />
      <span className="tabular w-14 text-right text-[12.5px] font-semibold text-text">{show(options[name])}</span>
    </label>
  );
}

/** How dark the shadow of the bar and the panels is. */
export function ShadowStrength({ options }: { options: WidgetOptions }) {
  return <SliderControl options={options} name="shadowStrength" label="Strength of the shadow" min={0} max={1.5} step={0.01} show={(strength) => `${Math.round(strength * 100)} %`} />;
}

/** How strong the glass behind the whole bar is. */
export function BarGlassStrength({ options }: { options: WidgetOptions }) {
  return <SliderControl options={options} name="barGlassStrength" label="Strength of that glass" min={0.15} max={1} step={0.01} show={(strength) => `${Math.round(strength * 100)} %`} />;
}

type ListName = 'calendars' | 'aiSources' | 'hiddenApps' | 'muted';

/** Entries that can be removed and, with `add`, new ones typed in. */
export function ListControl({ options, name, label, add }: {
  options: WidgetOptions; name: ListName; label: string; add?: { placeholder: string; valid: (text: string) => boolean; wrong: string; clean?: (text: string) => string };
}) {
  const set = useWidgetsStore((s) => s.set);
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  const list = options[name];
  const keep = () => {
    const entry = add?.clean?.(text) ?? text.trim();
    if (!entry) return;
    if (!add?.valid(entry)) {
      setWrong(true);
      return;
    }
    if (!list.includes(entry)) set(name, [...list, entry]);
    setText('');
  };
  return (
    <div className="flex w-full flex-col gap-2">
      {list.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label={label}>
          {list.map((entry) => (
            <li key={entry} className="flex items-center gap-2 rounded-[10px] py-1 pl-3 pr-1" style={{ background: 'var(--surface-sunken)' }}>
              <span className="min-w-0 flex-1 truncate text-[12px] text-text" title={entry}>{entry}</span>
              <IconButton icon={X} label={`Remove ${entry}`} size={13} onClick={() => set(name, list.filter((other) => other !== entry))} />
            </li>
          ))}
        </ul>
      )}
      {add ? (
        <>
          <div className="flex gap-2">
            <input
              className="field min-w-0 flex-1" value={text} placeholder={add.placeholder} aria-label={label} spellCheck={false}
              onChange={(event) => {
                setText(event.target.value);
                setWrong(false);
              }}
              onKeyDown={(event) => event.key === 'Enter' && keep()}
            />
            <Button size="sm" variant="secondary" icon={Plus} onClick={keep} disabled={!text.trim()}>Add</Button>
          </div>
          {wrong && <p role="alert" className="text-[11.5px] text-bad">{add.wrong}</p>}
        </>
      ) : (
        list.length === 0 && <p className="text-[12px] text-muted">None.</p>
      )}
    </div>
  );
}

/** The town the weather is for, found by its name. */
export function TownControl({ options }: { options: WidgetOptions }) {
  const set = useWidgetsStore((s) => s.set);
  const [text, setText] = useState('');
  const [towns, setTowns] = useState<WidgetTown[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (options.town) {
    const { name, region } = options.town;
    return (
      <span className="flex items-center gap-2 text-[12.5px] text-text">
        <MapPin size={14} className="text-accent" aria-hidden />
        {region ? `${name}, ${region}` : name}
        <IconButton icon={X} label={`Remove ${name}`} size={13} onClick={() => set('town', null)} />
      </span>
    );
  }
  const look = async () => {
    setBusy(true);
    setError(null);
    try {
      setTowns(await invoke<WidgetTown[]>('widgets_towns', { name: text.trim() }));
    } catch (failure) {
      setTowns(null);
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex gap-2">
        <input
          className="field min-w-0 flex-1" value={text} placeholder="Name of your town" aria-label="Town" onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && text.trim().length > 1 && void look()}
        />
        <Button size="sm" variant="secondary" icon={Search} loading={busy} disabled={text.trim().length < 2} onClick={() => void look()}>Search</Button>
      </div>
      {error && <p role="alert" className="text-[11.5px] text-bad">{error}</p>}
      {towns?.length === 0 && <p className="text-[12px] text-muted">No town of that name.</p>}
      {towns && towns.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Towns found">
          {towns.map((town) => (
            <li key={`${town.lat},${town.lon}`}>
              <button type="button" onClick={() => set('town', town)} className="w-full rounded-[10px] px-3 py-1.5 text-left text-[12.5px] text-text transition-colors hover:bg-[var(--hover)]">
                {town.name} <span className="text-muted">{town.region}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
