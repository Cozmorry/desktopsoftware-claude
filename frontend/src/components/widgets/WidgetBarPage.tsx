import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { springSoft } from '../../lib/motion';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { IconButton } from '../ui/Button';
import { GlassCard } from '../ui/GlassCard';
import { Switch } from '../ui/Switch';
import { ISLANDS, islandInfo, moveIsland, toggleIsland } from './catalog';
import { ChoiceRow, Row, Rows, SwitchRow } from './rows';
import { WidgetSettings } from './WidgetsFrame';

/** What is on the bar in its order, then what could be. */
export function Islands({ order }: { order: string[] }) {
  const set = useWidgetsStore((s) => s.set);
  const off = ISLANDS.filter((island) => !order.includes(island.id)).map((island) => island.id);
  return (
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
              <Switch label={`Show ${label}`} checked={on} onChange={() => set('islands', toggleIsland(order, id))} />
            )}
          </motion.li>
        );
      })}
    </ul>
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
  return (
    <>
      <GlassCard title="On the bar" subtitle="From left to right. You can also drag them on the bar itself.">
        <Islands order={options.islands} />
      </GlassCard>
      <GlassCard title="Place and behaviour">
        <Rows>
          <ChoiceRow options={options} name="edge" title="Place on the screen" choices={[{ value: 'bottom', label: 'Bottom' }, { value: 'top', label: 'Top' }]} />
          <ChoiceRow
            options={options} name="barGlass" title="Glass behind the whole bar"
            hint={{ maximised: 'Appears while a window is maximised, like the taskbar of Windows.', always: 'Always there, like the taskbar of Windows.', never: 'Only the widgets themselves are glass.' }[options.barGlass]}
            choices={[{ value: 'maximised', label: 'Maximised' }, { value: 'always', label: 'Always' }, { value: 'never', label: 'Never' }]}
          />
          <ChoiceRow
            options={options} name="startAt" title="Start opens"
            hint={{ apps: 'Above the app icons.', pill: 'Out of the clock pill, wherever that is on the bar.', left: 'At the left of the screen.', middle: 'In the middle of the screen.', right: 'At the right of the screen.' }[options.startAt]}
            choices={[{ value: 'apps', label: 'Apps' }, { value: 'pill', label: 'Pill' }, { value: 'left', label: 'Left' }, { value: 'middle', label: 'Middle' }, { value: 'right', label: 'Right' }]}
          />
          <ChoiceRow
            options={options} name="hide" title="Hide by itself" hint="Touch the edge of the screen to bring it back."
            choices={[{ value: 'never', label: 'Never' }, { value: 'covered', label: 'When covered' }, { value: 'always', label: 'Always' }]}
          />
          <SwitchRow options={options} name="appsInMiddle" title="Keep the apps in the middle" hint="The rest of the bar grows to the left and right of them." />
          <IconSize value={options.iconSize} />
          <SwitchRow options={options} name="magnify" title="Icons grow under the pointer" />
          <SwitchRow options={options} name="floatingPanels" title="Floating panels" hint="Panels open above the bar, so nothing on it moves." />
          <SwitchRow options={options} name="allScreens" title="On every screen" />
        </Rows>
      </GlassCard>
    </>
  );
}

export function WidgetBarPage() {
  return <WidgetSettings preview="bar">{(options) => <Controls options={options} />}</WidgetSettings>;
}
