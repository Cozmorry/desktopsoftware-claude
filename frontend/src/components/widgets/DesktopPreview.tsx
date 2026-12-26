import { Bell, Bluetooth, ChevronRight, Inbox, ListTodo, Pause, Search, SkipBack, SkipForward, Sun, Timer, Volume2, Wifi } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import { useSystemDark } from '../../lib/appearance';
import { cn } from '../../lib/cn';
import { springSoft } from '../../lib/motion';
import { useMetricsStore } from '../../stores/metricsStore';
import type { WidgetOptions } from '../../types/widgets';
import { useWidgetsStore } from '../../stores/widgetsStore';
import { IslandPicture, RealGlass, RealPanel } from './RealWidgets';
import { islandInfo } from './catalog';
import { css, realBarWidth, u, useRendering } from './rendering';
import type { Rendering } from './rendering';
import { useWallpaper } from './useWallpaper';

const SIZE = { small: 0.88, normal: 1, large: 1.14, larger: 1.3 } as const;
/** Text size in % of the preview's width: with panels, and with the bar alone, which can be larger. */
const TEXT_CQW = { panels: 1.2, bar: 1.75 };
/** Rough width of each island in em; the rest show only an icon. */
const ISLAND_EM: Record<string, number> = { status: 10.5, pill: 9.6, apps: 11.5, cpu: 5.6, memory: 5.6 };

/** Shrinks the picture when a full bar would not fit into it. */
function textSize(options: WidgetOptions, panels: boolean): number {
  const bar = options.islands.reduce((sum, id) => sum + (ISLAND_EM[id] ?? 2.9) + 0.6, 0);
  return Math.min((panels ? TEXT_CQW.panels : TEXT_CQW.bar) * SIZE[options.size], 96 / bar);
}
const GLASS_ALPHA = { live: 0.62, wallpaper: 0.72, solid: 1 } as const;

type GlassStyle = CSSProperties & Record<`--${string}`, string>;

/** Accent and glass colours of the shown desktop, as local CSS variables. */
function colours(options: WidgetOptions, dark: boolean, wallpaperAccent: string | null): GlassStyle {
  const rgb = dark ? 'var(--widget-dark-rgb)' : 'var(--widget-light-rgb)';
  const text = dark ? 'var(--widget-dark-text)' : 'var(--widget-light-text)';
  const base = options.accent.startsWith('#') ? options.accent : options.accent === '' && wallpaperAccent ? wallpaperAccent : 'var(--accent)';
  // Lifted on dark glass and deepened on light glass, so it always stands out.
  const accent = `color-mix(in oklab, ${base} 72%, ${dark ? 'var(--widget-dark-text)' : 'var(--widget-light-text)'})`;
  return {
    '--w-text': text,
    '--w-dim': `color-mix(in srgb, ${text} 62%, transparent)`,
    '--w-fill': `color-mix(in srgb, ${text} 9%, transparent)`,
    '--w-line': `color-mix(in srgb, ${text} 14%, transparent)`,
    '--w-accent': accent,
    '--w-on-accent': dark ? 'var(--widget-light-text)' : 'var(--widget-dark-text)',
    '--w-glass': `rgb(${rgb} / ${GLASS_ALPHA[options.glass]})`,
    '--w-blur': options.glass === 'solid' ? '0px' : '1.4em',
  };
}

function Glass({ children, radius, style }: { children: ReactNode; radius: string; style?: CSSProperties }) {
  return (
    <div
      style={{
        background: 'var(--w-glass)',
        backdropFilter: 'blur(var(--w-blur)) saturate(1.4)',
        border: '1px solid var(--w-line)',
        borderRadius: radius,
        color: 'var(--w-text)',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

const line = (width: string, strong = false): CSSProperties => ({
  display: 'block', width, height: '0.42em', borderRadius: '1em', background: strong ? 'var(--w-dim)' : 'var(--w-line)',
});

function useClock(): Date {
  // The metrics tick every second or so; that is often enough for a clock.
  const at = useMetricsStore((s) => s.latest?.capturedAtMs);
  return at ? new Date(at) : new Date();
}

function Island({ id, options }: { id: string; options: WidgetOptions }) {
  const cpu = useMetricsStore((s) => s.latest?.cpu.usagePercent);
  const memory = useMetricsStore((s) => s.latest?.memory.usagePercent);
  const now = useClock();
  const { icon: Icon } = islandInfo(id);
  let content: ReactNode = <Icon size="1.15em" aria-hidden />;
  if (id === 'cpu' || id === 'memory') {
    const value = id === 'cpu' ? cpu : memory;
    content = (
      <>
        <Icon size="1.15em" aria-hidden />
        {value !== undefined && <b className="tabular">{Math.round(value)}%</b>}
      </>
    );
  } else if (id === 'status') {
    content = (
      <>
        <Wifi size="1em" aria-hidden />
        <Volume2 size="1em" aria-hidden />
        <b className="tabular">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b>
      </>
    );
  } else if (id === 'pill') {
    content = (
      <>
        <span style={{ width: '1.5em', height: '1.5em', borderRadius: '0.45em', background: 'var(--w-accent)' }} />
        <span style={{ display: 'grid', gap: '0.25em' }}>
          <i style={line('4.4em', true)} />
          <i style={line('2.8em')} />
        </span>
      </>
    );
  } else if (id === 'apps') {
    const size = `${(options.iconSize / 26) * 1.55}em`;
    content = ['--cat-documents', '--cat-images', '--cat-code', '--cat-disk', '--cat-video'].map((colour) => (
      <span key={colour} style={{ width: size, height: size, borderRadius: '28%', background: `var(${colour})` }} />
    ));
  }
  return (
    <motion.div layout transition={springSoft} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }}>
      <Glass radius="99em" style={{ display: 'flex', alignItems: 'center', gap: '0.55em', height: '2.7em', padding: '0 0.85em', whiteSpace: 'nowrap' }}>
        {content}
      </Glass>
    </motion.div>
  );
}

/** The panels that open from the bar, and their widths together. */
const PANELS = ['quick', 'home', 'start'];
const PANELS_WIDTH = 1640;

/** Size of a painted pixel, in % of the preview's width; 0.052 is life size. */
function pixelSize(rendering: Rendering, options: WidgetOptions, panels: boolean): number {
  const wanted = (panels ? 0.97 : 1.25) * SIZE[options.size];
  const room = 1860 / Math.max(realBarWidth(rendering, options.islands), panels ? PANELS_WIDTH : 0);
  return (Math.min(wanted, room) * 100) / 1920;
}

/** Smooth's own colours for the islands it has no picture of. */
function paintedColours({ layers: { palette } }: Rendering): GlassStyle {
  return { '--w-text': css(palette.text), '--w-dim': css(palette.dim), '--w-accent': css(palette.accent) };
}

function RealIsland({ id, options, rendering, battery }: { id: string; options: WidgetOptions; rendering: Rendering; battery: boolean }) {
  const { icon: Icon } = islandInfo(id);
  return (
    <motion.div layout transition={springSoft} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }}>
      <RealGlass rendering={rendering} options={options} radius={23}>
        {rendering.layers[`bar/${id}`] ? (
          <IslandPicture rendering={rendering} options={options} id={id} battery={battery} />
        ) : (
          <span style={{ display: 'grid', placeItems: 'center', height: u(40), width: u(46), color: 'var(--w-text)' }}>
            <Icon size={u(18)} aria-hidden />
          </span>
        )}
      </RealGlass>
    </motion.div>
  );
}

function QuickSettings() {
  return (
    <Glass radius="1.5em" style={{ width: '17em', padding: '0.9em', display: 'grid', gap: '0.55em' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5em' }}>
        {[Wifi, Bluetooth].map((Icon, index) => (
          <span key={index} style={{ display: 'flex', alignItems: 'center', gap: '0.5em', padding: '0.5em', borderRadius: '0.9em', background: 'var(--w-fill)' }}>
            <span style={{ display: 'grid', placeItems: 'center', width: '1.9em', height: '1.9em', borderRadius: '99em', background: 'var(--w-accent)', color: 'var(--w-on-accent)' }}>
              <Icon size="1em" aria-hidden />
            </span>
            <i style={line('2.6em', true)} />
          </span>
        ))}
      </div>
      {([[Sun, '70%'], [Volume2, '52%']] as const).map(([Icon, width], index) => (
        <span key={index} style={{ position: 'relative', height: '1.7em', borderRadius: '99em', background: 'var(--w-fill)', overflow: 'hidden' }}>
          <span style={{ position: 'absolute', inset: 0, width, borderRadius: '99em', background: 'var(--w-accent)', color: 'var(--w-on-accent)', display: 'flex', alignItems: 'center', paddingLeft: '0.6em' }}>
            <Icon size="1em" aria-hidden />
          </span>
        </span>
      ))}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45em' }}>
        {Array.from({ length: 8 }, (_, index) => (
          <span key={index} style={{ height: '2.6em', borderRadius: '0.8em', background: index === 2 ? 'var(--w-accent)' : 'var(--w-fill)' }} />
        ))}
      </div>
    </Glass>
  );
}

function HomePanel({ options }: { options: WidgetOptions }) {
  const now = useClock();
  const tabs = [options.stash && Inbox, options.todo && ListTodo, options.notifications && Bell].filter((icon) => icon !== false);
  // The week of today, from Monday.
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return day;
  });
  const block = { background: 'var(--w-fill)', borderRadius: '1em', padding: '0.7em' };
  return (
    <Glass radius="1.6em" style={{ width: '23em', padding: '1.1em', display: 'grid', gap: '0.7em' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>
          <b style={{ display: 'block' }}>Good {now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening'}</b>
          <span style={{ color: 'var(--w-dim)', fontSize: '0.8em' }}>{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
        </span>
        <b className="tabular" style={{ fontSize: '1.7em' }}>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b>
      </div>
      <AnimatePresence initial={false}>
        {options.music && (
          <motion.div key="music" layout exit={{ opacity: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ ...block, display: 'flex', gap: '0.8em', alignItems: 'center' }}>
            <span style={{ width: '4em', height: '4em', borderRadius: '0.8em', background: 'linear-gradient(140deg, var(--w-accent), var(--w-line))' }} />
            <span style={{ flex: 1, display: 'grid', gap: '0.5em' }}>
              <i style={line('60%', true)} />
              <span style={{ height: '0.25em', borderRadius: '1em', background: 'linear-gradient(90deg, var(--w-accent) 40%, var(--w-line) 40%)' }} />
              <span style={{ display: 'flex', justifyContent: 'center', gap: '0.8em' }}>
                <SkipBack size="1em" aria-hidden />
                <Pause size="1em" aria-hidden />
                <SkipForward size="1em" aria-hidden />
              </span>
            </span>
          </motion.div>
        )}
        {options.timer && (
          <motion.div key="timer" layout exit={{ opacity: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ ...block, padding: '0.5em 0.6em', display: 'flex', alignItems: 'center', gap: '0.5em' }}>
            <Timer size="1em" aria-hidden />
            <span style={{ flex: 1, color: 'var(--w-dim)' }}>Timer</span>
            <span style={{ background: 'var(--w-accent)', color: 'var(--w-on-accent)', borderRadius: '0.7em', padding: '0.25em 0.8em', fontWeight: 600 }}>Focus 25</span>
          </motion.div>
        )}
        {tabs.length > 0 && (
          <motion.div key="lists" layout exit={{ opacity: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: '0.55em' }}>
            <span style={{ ...block, padding: '0.25em', display: 'flex', gap: '0.25em' }}>
              {tabs.map((Icon, index) => (
                <span key={index} style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '0.35em', borderRadius: '0.8em', background: index === 0 ? 'var(--w-line)' : undefined }}>
                  <Icon size="1em" aria-hidden />
                </span>
              ))}
            </span>
            {['58%', '72%'].map((width) => (
              <span key={width} style={{ display: 'flex', alignItems: 'center', gap: '0.6em' }}>
                <span style={{ width: '1.7em', height: '1.7em', borderRadius: '0.5em', background: 'var(--w-fill)' }} />
                <i style={line(width, true)} />
              </span>
            ))}
          </motion.div>
        )}
        {options.calendar && (
          <motion.div key="calendar" layout exit={{ opacity: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center' }}>
            {week.map((day) => {
              const today = day.getDate() === now.getDate();
              return (
                <span key={day.getTime()} className="tabular" style={{ padding: '0.35em 0', borderRadius: '0.7em', fontWeight: 600, background: today ? 'var(--w-accent)' : undefined, color: today ? 'var(--w-on-accent)' : undefined }}>
                  {day.getDate()}
                </span>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </Glass>
  );
}

function StartPanel() {
  const apps = ['--cat-documents', '--cat-images', '--cat-code', '--cat-disk', '--cat-video', '--cat-programs', '--cat-audio', '--cat-archives', '--cat-other', '--cat-system'];
  return (
    <Glass radius="1.5em" style={{ width: '22em', padding: '1em', display: 'grid', gap: '0.9em' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.6em', background: 'var(--w-fill)', borderRadius: '0.9em', padding: '0.6em 0.8em', color: 'var(--w-dim)' }}>
        <Search size="1em" aria-hidden /> Search apps and files
      </span>
      <span style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.9em', justifyItems: 'center' }}>
        {apps.map((colour) => (
          <span key={colour} style={{ display: 'grid', gap: '0.4em', justifyItems: 'center' }}>
            <span style={{ width: '2.3em', height: '2.3em', borderRadius: '28%', background: `var(${colour})` }} />
            <i style={line('2em')} />
          </span>
        ))}
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.6em' }}>
        <span style={{ width: '1.9em', height: '1.9em', borderRadius: '99em', background: 'var(--w-accent)' }} />
        <i style={{ ...line('5em', true), marginRight: 'auto' }} />
        <ChevronRight size="1em" aria-hidden />
      </span>
    </Glass>
  );
}

/**
 * A small desktop with the chosen look: your wallpaper, the islands in their
 * order and the panels that open from them, painted by Smooth itself. Until it
 * is downloaded, a drawing with live values stands in. Everything is sized
 * relative to the preview's width.
 */
export function DesktopPreview({ options, panels = true }: { options: WidgetOptions; panels?: boolean }) {
  const systemDark = useSystemDark();
  const wallpaper = useWallpaper();
  const rendering = useRendering(options);
  const battery = useWidgetsStore((s) => s.status?.hasBattery ?? false);
  const dark = options.theme === 'auto' ? systemDark : options.theme === 'dark';
  const top = options.edge === 'top';
  const taskbar = !options.replaceTaskbar;
  return (
    <div
      role="img"
      aria-label={`Preview of the desktop with the bar at the ${options.edge}`}
      className={cn('relative w-full select-none overflow-hidden rounded-[16px] border border-[var(--glass-border)]', panels ? 'aspect-video' : 'aspect-[16/4]')}
      style={{ ...colours(options, dark, wallpaper.accent), ...(rendering ? paintedColours(rendering) : {}), containerType: 'inline-size', background: 'var(--mesh)' }}
    >
      {(wallpaper.image || wallpaper.color) && (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundColor: wallpaper.color ?? undefined, backgroundImage: wallpaper.image ? `url("${wallpaper.image}")` : undefined }}
        />
      )}
      <div
        className="absolute inset-0 flex"
        style={{ '--u': rendering ? `${pixelSize(rendering, options, panels)}cqw` : undefined, fontSize: `${textSize(options, panels)}cqw`, lineHeight: 1.25, flexDirection: top ? 'column-reverse' : 'column' } as CSSProperties}
      >
        <div className="flex min-h-0 flex-1 justify-center" style={{ alignItems: top ? 'flex-start' : 'flex-end', gap: rendering ? u(48) : SIZE[options.size] > 1 ? '0.6em' : '3em', padding: rendering ? u(10) : '0.9em' }}>
          {panels && rendering && PANELS.filter((name) => name !== 'start' || options.winKey).map((name) => <RealPanel key={name} name={name} rendering={rendering} options={options} battery={battery} />)}
          {panels && !rendering && (
            <>
              <QuickSettings />
              <HomePanel options={options} />
              {options.winKey && <StartPanel />}
            </>
          )}
        </div>
        <div
          className="flex justify-center transition-[opacity,transform] duration-300"
          style={{
            gap: rendering ? u(8) : '0.6em', padding: rendering ? `${u(10)} 0` : '0.5em 0',
            // A bar that hides peeks over the edge.
            opacity: options.hide === 'always' ? 0.45 : 1,
            transform: options.hide === 'always' ? `translateY(${top ? '-55%' : '55%'})` : undefined,
          }}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {options.islands.map((id) =>
              rendering ? <RealIsland key={id} id={id} options={options} rendering={rendering} battery={battery} /> : <Island key={id} id={id} options={options} />,
            )}
          </AnimatePresence>
        </div>
        {taskbar && !top && <WindowsTaskbar />}
      </div>
      {taskbar && top && (
        <div className="absolute inset-x-0 bottom-0" style={{ fontSize: `${TEXT_CQW.panels}cqw` }}>
          <WindowsTaskbar />
        </div>
      )}
    </div>
  );
}

/** The ordinary taskbar, when the bar doesn't take its place. */
function WindowsTaskbar() {
  return (
    <div className="flex items-center justify-center" style={{ height: '2.6em', gap: '0.8em', background: 'rgb(var(--widget-taskbar-rgb) / 0.9)' }}>
      {Array.from({ length: 6 }, (_, index) => (
        <span key={index} style={{ width: '1.3em', height: '1.3em', borderRadius: '0.3em', background: 'var(--w-line)' }} />
      ))}
    </div>
  );
}
