import { AppWindow, RefreshCw, Search, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { invoke } from '../../lib/bridge';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions, WidgetProgram } from '../../types/widgets';
import { IconButton } from '../ui/Button';
import { Badge } from '../ui/Display';
import { GlassCard } from '../ui/GlassCard';
import { Switch } from '../ui/Switch';
import { GLASS_APPS, mergePrograms } from './catalog';
import { ChoiceRow, Row, Rows, SwitchRow } from './rows';

/** With more apps than this, there is a search. */
const SEARCH_FROM = 8;

/** A switch for each program that counts as "every other app". New ones have glass until they are switched off here. */
function Programs({ without }: { without: string[] }) {
  const set = useWidgetsStore((s) => s.set);
  const [known, setKnown] = useState<WidgetProgram[]>([]);
  const [query, setQuery] = useState('');
  const load = useCallback(() => {
    void invoke<WidgetProgram[]>('widgets_programs').then(setKnown).catch(() => {});
  }, []);
  const forget = (file: string) => void invoke<WidgetProgram[]>('widgets_forget_program', { file }).then(setKnown).catch(() => {});
  useEffect(() => {
    load();
    // Whoever opens a program comes back to see it running.
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);
  const all = mergePrograms(known, without);
  const words = query.trim().toLowerCase();
  const programs = all.filter(({ file, name }) => `${name} ${file}`.toLowerCase().includes(words));
  return (
    <div className="py-2.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-text">Which apps</p>
          <p className="text-[11.5px] leading-snug text-muted">Every app you have opened while All-in-One Utility was running, also in the tray. Switch off the ones that are to stay as they are. Games are never changed.</p>
        </div>
        <IconButton icon={RefreshCw} label="Look again" size={14} onClick={load} />
      </div>
      {all.length > SEARCH_FROM && (
        <div className="relative mt-2">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input className="field h-9 w-full pl-9 text-[12.5px]" value={query} placeholder="Search these apps" aria-label="Search these apps" onChange={(event) => setQuery(event.target.value)} />
        </div>
      )}
      <ul className="mt-2 flex max-h-72 flex-col divide-y divide-[var(--border)] overflow-y-auto rounded-[12px] px-3" style={{ background: 'var(--surface-sunken)' }} aria-label="Apps with glass">
        {programs.map(({ file, name, running }) => {
          const on = !without.includes(file);
          return (
            <li key={file} className="flex items-center gap-3 py-2">
              <AppWindow size={15} className={on ? 'shrink-0 text-accent' : 'shrink-0 text-faint'} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="truncate text-[12.5px] font-medium text-text">{name}</span>
                  <Badge tone={running ? 'good' : 'neutral'}>{running ? 'Running' : 'Closed'}</Badge>
                </p>
                <p className="truncate text-[11px] text-muted">{file}</p>
              </div>
              {!running && on && <IconButton icon={X} label={`Remove ${name} from this list`} size={13} onClick={() => forget(file)} />}
              <Switch label={`Glass for ${name}`} checked={on} onChange={() => set('glassExcept', on ? [...without, file] : without.filter((other) => other !== file))} />
            </li>
          );
        })}
        {programs.length === 0 && <li className="py-3 text-[12px] text-muted">{words ? `Nothing matches “${query.trim()}”.` : 'No other app has been open yet.'}</li>}
      </ul>
    </div>
  );
}

/** What the glass behind other windows does, or why there can be none now. */
function glassNote(options: WidgetOptions, windows10: boolean, running: boolean, transparency: boolean): string {
  if (windows10) return 'Needs Windows 11.';
  if (!transparency) return 'Transparency effects are off in Windows, so nothing can have glass. Switch them on under Visual effects, or in Windows Settings > Personalization > Colors.';
  if (options.glass === 'solid') return 'Choose Live or Wallpaper above to use it.';
  const what = 'The blurred glass of the widgets as the background of other windows. Nothing in those programs is changed. Games, full-screen windows and programs running as administrator are left alone.';
  return running ? what : `${what} It shows while the widgets are on.`;
}

export function GlassWindows({ options }: { options: WidgetOptions }) {
  const set = useWidgetsStore((s) => s.set);
  const running = useWidgetsStore((s) => s.status?.running ?? false);
  const windows10 = useWidgetsStore((s) => s.status?.support === 'windows10');
  const transparency = useWidgetsStore((s) => s.status?.transparency ?? true);
  const possible = !windows10 && transparency && options.glass !== 'solid';
  const chosen = options.glassApps;
  const toggle = (id: string) => set('glassApps', chosen.includes(id) ? chosen.filter((app) => app !== id) : [...chosen, id]);
  return (
    <GlassCard title="Windows with glass" subtitle={glassNote(options, windows10, running, transparency)}>
      <Rows>
        {possible && (
          <ChoiceRow
            options={options} name="glassText" title="Text on the glass"
            hint={
              {
                clear: 'Text comes first; only a hint of the glass is left.',
                balanced: 'The window you use is a little clearer than the ones behind it.',
                glass: 'As much glass as possible. Grey text gets harder to read.',
              }[options.glassText]
            }
            choices={[{ value: 'clear', label: 'Easy to read' }, { value: 'balanced', label: 'Balanced' }, { value: 'glass', label: 'More glass' }]}
          />
        )}
        {GLASS_APPS.map(({ id, label, hint, icon }) => (
          <Row key={id} icon={icon} title={label} {...(hint ? { hint } : {})}>
            <Switch label={`Glass for ${label}`} checked={possible && chosen.includes(id)} disabled={!possible} onChange={() => toggle(id)} />
          </Row>
        ))}
        {possible && chosen.includes('others') && <Programs without={options.glassExcept} />}
        {possible && <SwitchRow options={options} name="glassMotion" title="Springy opening" hint="New windows fade in and spring up like the panels of the bar." />}
      </Rows>
    </GlassCard>
  );
}
