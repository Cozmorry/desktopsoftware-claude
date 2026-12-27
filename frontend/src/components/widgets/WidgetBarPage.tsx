import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { springSoft } from '../../lib/motion';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { Button, IconButton } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { GlassCard } from '../ui/GlassCard';
import { Switch } from '../ui/Switch';
import { BarGlassStrength } from './controls';
import { ISLANDS, islandInfo, moveIsland, toggleIsland } from './catalog';
import { barFit, smaller } from './fit';
import { ChoiceRow, Row, Rows, SwitchRow } from './rows';
import { ScreenPicker } from './ScreenPicker';
import { Note, WidgetSettings } from './WidgetsFrame';

/** What is on the bar in its order, then what could be. */
export function Islands({ options }: { options: WidgetOptions }) {
  const order = options.islands;
  const set = useWidgetsStore((s) => s.set);
  const tray = useWidgetsStore((s) => s.status?.trayIcons ?? 0);
  /** Switched on, but there is no room for it yet. */
  const [asking, setAsking] = useState<string | null>(null);
  const fit = (islands: string[]) => barFit(islands, tray, options, window.screen.width);
  const now = fit(order);
  const next = fit(asking ? toggleIsland(order, asking) : order);
  const change = (id: string) => {
    const wanted = toggleIsland(order, id);
    const size = options.shrink ? now.size : 1;
    if (!order.includes(id) && (fit(wanted).size < size || fit(wanted).full)) setAsking(id);
    else set('islands', wanted);
  };
  const name = asking ? islandInfo(asking).label : '';
  const off = ISLANDS.filter((island) => !order.includes(island.id)).map((island) => island.id);
  return (
    <>
      {now.size < 1 && !options.shrink && (
        <div className="mb-3">
          <Note tone="warn">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span className="min-w-[200px] flex-1">The bar is too full for this screen, so some widgets or app icons are left out.</span>
              <Button size="sm" variant="secondary" onClick={() => set('shrink', true)}>Make it fit</Button>
            </div>
          </Note>
        </div>
      )}
      {now.size < 1 && options.shrink && (
        <p className="mb-2 text-[12px] text-muted">
          {now.full ? 'Even at the smallest size not everything fits. Switch something off to see all of it.' : `Everything is ${smaller(now.size)} smaller, so that all of it fits.`}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-[var(--border)]">
        {[...order, ...off].map((id) => {
          const { icon: Icon, label, hint, fixed } = islandInfo(id);
          const index = order.indexOf(id);
          const on = index >= 0;
          return (
            <motion.li key={id} layout transition={springSoft} className="flex items-center gap-3 py-2">
              <Icon size={17} className={on ? 'shrink-0 text-accent' : 'shrink-0 text-faint'} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className={on ? 'text-[13px] font-medium text-text' : 'text-[13px] font-medium text-muted'}>{label}</p>
                <p className="truncate text-[11.5px] text-muted">{hint}</p>
              </div>
              {on && (
                <span className="flex">
                  <IconButton icon={ArrowLeft} label={`Move ${label} left`} size={14} disabled={index === 0} onClick={() => set('islands', moveIsland(order, index, -1))} />
                  <IconButton icon={ArrowRight} label={`Move ${label} right`} size={14} disabled={index === order.length - 1} onClick={() => set('islands', moveIsland(order, index, 1))} />
                </span>
              )}
              {fixed ? (
                <span className="grid w-[38px] place-items-center text-faint" title="Always on the bar">
                  <Lock size={14} aria-label="Always on the bar" />
                </span>
              ) : (
                <Switch label={`Show ${label}`} checked={on} onChange={() => change(id)} />
              )}
            </motion.li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={asking !== null}
        title={`No room for ${name}`}
        confirmLabel={next.full ? 'Turn on anyway' : 'Make everything smaller'}
        cancelLabel="Leave it off"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) set('islands', toggleIsland(order, asking));
          set('shrink', true);
          setAsking(null);
        }}
        body={
          next.full
            ? `The bar is full. Even at the smallest size there isn’t room for ${name} on this screen, so something at the end of the bar would be left out.`
            : `With ${name} the bar is wider than this screen. To fit it, everything on the bar and the panels that open from it get ${smaller(next.size)} smaller than normal. They grow back when you switch something off.`
        }
      />
    </>
  );
}

function IconSize({ value }: { value: number }) {
  const set = useWidgetsStore((s) => s.set);
  return (
    <Row title="App icons" hint="From 16 to 32 pixels.">
      <label className="flex items-center gap-3">
        <input
          type="range" min={16} max={32} value={value} aria-label="Size of app icons"
          onChange={(event) => set('iconSize', Number(event.target.value))}
          className="h-1.5 w-32 cursor-pointer accent-[var(--accent)]"
        />
        <span className="tabular w-6 text-right text-[12.5px] font-semibold text-text">{Math.round(value)}</span>
      </label>
    </Row>
  );
}

function Controls({ options }: { options: WidgetOptions }) {
  const several = useWidgetsStore((s) => (s.status?.screens.length ?? 0) > 1);
  return (
    <>
      {several && (
        <GlassCard title="Screens" subtitle="Choose where the bar appears. The other screens keep the Windows taskbar." className="lg:col-span-2">
          <ScreenPicker options={options} />
        </GlassCard>
      )}
      <GlassCard title="On the bar" subtitle="From left to right. You can also drag them on the bar itself.">
        <Islands options={options} />
      </GlassCard>
      <GlassCard title="Background of the bar" subtitle="A strip of blurred glass behind all widgets. You also find it by right-clicking the bar.">
        <Rows>
          <ChoiceRow
            options={options} name="barGlass" title="Glass behind the whole bar"
            hint={{ maximised: 'Appears while an app is maximised.', open: 'Appears while any window is open on that screen.', always: 'Always there, like the taskbar of Windows.', never: 'Only the widgets themselves are glass.' }[options.barGlass]}
            choices={[{ value: 'maximised', label: 'Maximised' }, { value: 'open', label: 'Window open' }, { value: 'always', label: 'Always' }, { value: 'never', label: 'Never' }]}
          />
          {options.barGlass !== 'never' && (
            <Row title="Strength of that glass" hint="Less lets more of the wallpaper through.">
              <BarGlassStrength options={options} />
            </Row>
          )}
        </Rows>
      </GlassCard>
      <GlassCard title="Place and behaviour">
        <Rows>
          <ChoiceRow options={options} name="edge" title="Place on the screen" choices={[{ value: 'bottom', label: 'Bottom' }, { value: 'top', label: 'Top' }]} />
          <ChoiceRow
            options={options} name="startAt" title="Start opens"
            hint={{ apps: 'Above the app icons.', pill: 'Out of the clock pill, wherever that is on the bar.', left: 'At the left of the screen.', middle: 'In the middle of the screen.', right: 'At the right of the screen.' }[options.startAt]}
            choices={[{ value: 'apps', label: 'Apps' }, { value: 'pill', label: 'Pill' }, { value: 'left', label: 'Left' }, { value: 'middle', label: 'Middle' }, { value: 'right', label: 'Right' }]}
          />
          <ChoiceRow
            options={options} name="hide" title="Hide by itself" hint="Touch the edge of the screen to bring it back."
            choices={[{ value: 'never', label: 'Never' }, { value: 'covered', label: 'When covered' }, { value: 'always', label: 'Always' }]}
          />
          <SwitchRow options={options} name="appsInMiddle" title="Keep the apps in the middle" hint="Always in the middle of the screen. When one side is full, the widgets at its end move to the other side." />
          <SwitchRow options={options} name="shrink" title="Make room for all widgets" hint="Everything gets a little smaller when the bar is full. Otherwise some of it is left out." />
          <SwitchRow options={options} name="trayAuto" title="Show new tray icons by themselves" hint="Apps in the background come to the bar on their own. Switch one off in quick settings and it stays off." />
          <IconSize value={options.iconSize} />
          <SwitchRow options={options} name="magnify" title="Icons grow under the pointer" />
          <SwitchRow options={options} name="floatingPanels" title="Floating panels" hint="Panels open above the bar, so nothing on it moves." />
        </Rows>
      </GlassCard>
    </>
  );
}

export function WidgetBarPage() {
  return <WidgetSettings preview="bar">{(options) => <Controls options={options} />}</WidgetSettings>;
}
