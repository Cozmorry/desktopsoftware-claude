import { AlertTriangle, Check, Info, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { springSoft } from '../../lib/motion';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Display';
import { GlassCard } from '../ui/GlassCard';
import { DesktopPreview } from './DesktopPreview';
import { WidgetTile } from './WidgetTile';
import { countChanges } from './catalog';
import { useRendering } from './rendering';
import { useWidgetOptions, useWidgetRefresh } from './useWidgets';

/** A message in the page: `bad` for a failure, `warn` for a caution. */
export function Note({ tone, children }: { tone: 'bad' | 'warn'; children: ReactNode }) {
  const Icon = tone === 'bad' ? AlertTriangle : Info;
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'note'}
      className="flex items-start gap-3 rounded-[var(--r-md)] border px-4 py-3 text-[12.5px] text-text"
      style={{ borderColor: `rgb(var(--${tone}-rgb) / 0.35)`, background: `rgb(var(--${tone}-rgb) / 0.08)` }}
    >
      <Icon size={16} className="mt-0.5 shrink-0" style={{ color: `var(--${tone})` }} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** Stays in view while choices wait to be applied. */
function ApplyBar() {
  const draft = useWidgetsStore((s) => s.draft);
  const busy = useWidgetsStore((s) => s.busy);
  const running = useWidgetsStore((s) => s.status?.running ?? false);
  const apply = useWidgetsStore((s) => s.apply);
  const discard = useWidgetsStore((s) => s.discard);
  const pending = Object.keys(draft).length > 0;
  return (
    <AnimatePresence>
      {pending && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0, transition: springSoft }}
          exit={{ opacity: 0, y: 24, transition: { duration: 0.14 } }}
          className="glass-raised sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-[16px] px-4 py-3"
          // Denser than other raised glass: the page scrolls right under it.
          style={{ background: 'rgb(var(--glass-rgb) / 0.97)' }}
          role="status"
        >
          <p className="min-w-0 flex-1 text-[12.5px] text-muted">
            <span className="font-semibold text-text">{countChanges(draft)} not applied.</span>{' '}
            {running ? 'The bar goes away for a second while it restarts.' : 'Used the next time you turn the widgets on.'}
          </p>
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={discard} disabled={busy !== null}>
            Discard
          </Button>
          <Button size="sm" variant="primary" icon={Check} onClick={() => void apply()} loading={busy === 'apply'} disabled={busy !== null && busy !== 'apply'}>
            {busy === 'apply' ? 'Applying…' : 'Apply'}
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Shared by all pages: loading, failures and the apply bar. */
export function WidgetsFrame({ children }: { children: (options: WidgetOptions) => ReactNode }) {
  useWidgetRefresh();
  const status = useWidgetsStore((s) => s.status);
  const error = useWidgetsStore((s) => s.error);
  const options = useWidgetOptions();
  return (
    <div className="flex flex-col gap-4">
      {error && <Note tone="bad">{error}</Note>}
      {status?.optionsError && <Note tone="bad">{status.optionsError}. Open the widget settings once to repair it.</Note>}
      {options ? children(options) : !error && !status?.optionsError && (
        <GlassCard>
          <Skeleton className="aspect-video w-full" />
        </GlassCard>
      )}
      <ApplyBar />
    </div>
  );
}

function HomePreview({ options }: { options: WidgetOptions }) {
  const rendering = useRendering(options);
  return rendering ? <WidgetTile view="home" rendering={rendering} options={options} /> : <DesktopPreview options={options} />;
}

/**
 * A settings page with its live preview: the bar across the page above the
 * controls, the whole desktop or the home panel beside them.
 */
export function WidgetSettings({ preview, children }: { preview: 'desktop' | 'bar' | 'home'; children: (options: WidgetOptions) => ReactNode }) {
  const bar = preview === 'bar';
  return (
    <WidgetsFrame>
      {(options) => (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
          <GlassCard title="Preview" subtitle="Your wallpaper, with every choice right away." className={bar ? 'xl:col-span-12' : 'xl:col-span-6'}>
            {preview === 'home' ? <HomePreview options={options} /> : <DesktopPreview options={options} panels={!bar} />}
          </GlassCard>
          <div className={bar ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:col-span-12' : 'flex flex-col gap-4 xl:col-span-6'}>{children(options)}</div>
        </div>
      )}
    </WidgetsFrame>
  );
}
