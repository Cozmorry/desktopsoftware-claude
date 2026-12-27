import { AppWindow, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn';
import { useUiStore } from '../../stores/uiStore';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { Button, IconButton } from '../ui/Button';
import { GlassCard } from '../ui/GlassCard';
import { SETTING_PAGES, visibleGroups } from './allSettings';
import type { Setting, SettingGroup } from './allSettings';
import { Row, Rows } from './rows';
import { WidgetsFrame } from './WidgetsFrame';

function SettingRow({ setting, options }: { setting: Setting; options: WidgetOptions }) {
  const { title, hint, wide } = setting;
  if (setting.when?.(options) === false) return <Row title={title} hint={setting.otherwise ?? ''} />;
  if (!wide) {
    return (
      <Row title={title} {...(hint ? { hint } : {})}>
        {setting.control(options)}
      </Row>
    );
  }
  return (
    <div>
      <Row title={title} {...(hint ? { hint } : {})} />
      <div className="pb-3">{setting.control(options)}</div>
    </div>
  );
}

function Group({ group, options }: { group: SettingGroup; options: WidgetOptions }) {
  // This one is a card itself.
  if (group.block && group.title === 'Windows with glass') return group.block(options);
  return (
    <GlassCard title={group.title}>
      {group.block?.(options)}
      {group.settings.length > 0 && (
        <Rows>
          {group.settings.map((setting) => (
            <SettingRow key={setting.title} setting={setting} options={options} />
          ))}
        </Rows>
      )}
    </GlassCard>
  );
}

/** What needs the widgets themselves: icons to pick from, accounts they have found. */
function OwnWindow() {
  const running = useWidgetsStore((s) => s.status?.running ?? false);
  const openSettings = useWidgetsStore((s) => s.openSettings);
  return (
    <GlassCard title="Only in the widgets' own window" subtitle="Which tray icons are on the bar, connecting Claude Code, and where each AI account is shown.">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" icon={AppWindow} onClick={() => void openSettings()} disabled={!running}>
          Open that window
        </Button>
        {!running && <span className="text-[12px] text-muted">Turn the widgets on first.</span>}
      </div>
    </GlassCard>
  );
}

function AllSettings({ options }: { options: WidgetOptions }) {
  const pending = useUiStore((s) => s.pendingSearch);
  const setPending = useUiStore((s) => s.setPendingSearch);
  const [page, setPage] = useState('general');
  const [query, setQuery] = useState('');
  // Found with the search of the app.
  useEffect(() => {
    if (pending === null) return;
    setQuery(pending);
    setPending(null);
  }, [pending, setPending]);
  const searching = query.trim() !== '';
  const groups = visibleGroups(options, page, query);
  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          className="field h-10 w-full pl-9 pr-10 text-[13.5px]" style={{ height: 40 }} value={query} placeholder="Search all widget settings" aria-label="Search all widget settings"
          onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && setQuery('')}
        />
        {searching && (
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2">
            <IconButton icon={X} label="Clear the search" size={14} onClick={() => setQuery('')} />
          </span>
        )}
      </div>
      <div role="tablist" aria-label="Pages of settings" className="flex flex-wrap gap-1.5">
        {SETTING_PAGES.map(({ id, label, icon: Icon }) => {
          const chosen = !searching && id === page;
          return (
            <button
              key={id} type="button" role="tab" aria-selected={chosen}
              onClick={() => {
                setPage(id);
                setQuery('');
              }}
              className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors', chosen ? 'border-accent text-text' : 'border-[var(--border)] text-muted hover:text-text')}
              style={{ background: chosen ? 'rgb(var(--accent-rgb) / 0.14)' : 'var(--surface-sunken)' }}
            >
              <Icon size={14} aria-hidden /> {label}
            </button>
          );
        })}
      </div>
      {groups.length > 0 ? (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {groups.map((group) => (
            <Group key={group.title} group={group} options={options} />
          ))}
        </div>
      ) : (
        <GlassCard>
          <p className="py-6 text-center text-[13px] text-muted">Nothing matches “{query.trim()}”.</p>
        </GlassCard>
      )}
      {!searching && <OwnWindow />}
    </div>
  );
}

export function WidgetAllPage() {
  return <WidgetsFrame>{(options) => <AllSettings options={options} />}</WidgetsFrame>;
}
