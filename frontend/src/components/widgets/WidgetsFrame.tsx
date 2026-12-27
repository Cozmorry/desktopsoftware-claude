import { AlertTriangle, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Display';
import { GlassCard } from '../ui/GlassCard';
import { DesktopPreview } from './DesktopPreview';
import { WidgetTile } from './WidgetTile';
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

/** Shared by all pages: loading and failures. */
export function WidgetsFrame({ children }: { children: (options: WidgetOptions) => ReactNode }) {
  useWidgetRefresh();
  const status = useWidgetsStore((s) => s.status);
  const error = useWidgetsStore((s) => s.error);
  const busy = useWidgetsStore((s) => s.busy);
  const repair = useWidgetsStore((s) => s.repair);
  const options = useWidgetOptions();
  return (
    <div className="flex flex-col gap-4">
      {error && <Note tone="bad">{error}</Note>}
      {status?.optionsError && (
        <Note tone="bad">
          <p>The settings of the widgets can’t be read. Start with new ones to use them again. The old file is kept as config.broken.toml.</p>
          <p className="mt-1 text-[11.5px] text-muted">{status.optionsError}</p>
          <div className="mt-2.5">
            <Button size="sm" variant="primary" loading={busy === 'repair'} disabled={busy !== null && busy !== 'repair'} onClick={() => void repair()}>
              Start with new settings
            </Button>
          </div>
        </Note>
      )}
      {options ? children(options) : !error && !status?.optionsError && (
        <GlassCard>
          <Skeleton className="aspect-video w-full" />
        </GlassCard>
      )}
    </div>
  );
}

function HomePreview({ options }: { options: WidgetOptions }) {
  const { rendering } = useRendering(options);
  return rendering ? <WidgetTile view="home" rendering={rendering} options={options} /> : <Skeleton className="aspect-square w-full" />;
}

/**
 * A settings page with its live preview: the bar across the page above the
 * controls, the whole desktop or the home panel beside them.
 */
export function WidgetSettings({ preview, children }: { preview: 'desktop' | 'bar' | 'home'; children: (options: WidgetOptions) => ReactNode }) {
  const bar = preview === 'bar';
  const running = useWidgetsStore((s) => s.status?.running ?? false);
  return (
    <WidgetsFrame>
      {(options) => (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
          <GlassCard title="Preview" subtitle={running ? 'Your desktop changes right away, too.' : 'On your wallpaper. Used when you turn the widgets on.'} className={bar ? 'xl:col-span-12' : 'xl:sticky xl:top-0 xl:col-span-6'}>
            {preview === 'home' ? <HomePreview options={options} /> : <DesktopPreview options={options} panels={!bar} />}
          </GlassCard>
          <div className={bar ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:col-span-12' : 'flex flex-col gap-4 xl:col-span-6'}>{children(options)}</div>
        </div>
      )}
    </WidgetsFrame>
  );
}
