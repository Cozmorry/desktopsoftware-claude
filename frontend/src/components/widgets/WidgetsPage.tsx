import { Download, ExternalLink, Laptop, Monitor, Play, Power, Settings2, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { invoke } from '../../lib/bridge';
import { formatBytes } from '../../lib/format';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions, WidgetStatus } from '../../types/widgets';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusDot } from '../ui/Display';
import { GlassCard } from '../ui/GlassCard';
import { Switch } from '../ui/Switch';
import { partsFor, supportWarning } from './catalog';
import { DesktopPreview } from './DesktopPreview';
import { useRendering } from './rendering';
import { WidgetGallery } from './WidgetGallery';
import { Row, Rows } from './rows';
import { Note, WidgetsFrame } from './WidgetsFrame';

const SOURCE = 'https://github.com/fursonek/smooth';

function stateOf(status: WidgetStatus): { title: string; text: string; tone: 'good' | 'accent' | 'warn' } {
  if (status.trial) return { title: 'You’re trying the widgets', text: 'They run beside your taskbar and take no keys. Nothing is installed.', tone: 'accent' };
  if (status.running && !status.installed) return { title: 'Widgets are on', text: 'This copy of Smooth wasn’t installed by the app. Turn it off here, or change it in its own settings.', tone: 'good' };
  if (status.running) return { title: 'Widgets are on', text: 'Click the pill in the middle of the bar for the home panel, or press the Windows key for Start.', tone: 'good' };
  return { title: 'Widgets are off', text: 'Swap the taskbar and Start for a floating glass bar in the colours of your wallpaper.', tone: 'warn' };
}

/** The preview is a drawing until the program is here to paint the real one. */
function ShowReal({ status }: { status: WidgetStatus }) {
  const { busy, download } = useWidgetsStore();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="min-w-[240px] flex-1 text-[12.5px] text-muted">This is a simple drawing. See the real widgets on your wallpaper before you turn anything on.</p>
      <Button size="sm" variant="secondary" icon={Download} onClick={() => void download()} loading={busy === 'download'} disabled={busy !== null && busy !== 'download'}>
        Show the real widgets ({formatBytes(status.downloadBytes)})
      </Button>
    </div>
  );
}

function Hero({ status, options }: { status: WidgetStatus; options: WidgetOptions }) {
  const { busy, start, stop, openSettings } = useWidgetsStore();
  const [confirming, setConfirming] = useState(false);
  const state = stateOf(status);
  const warning = supportWarning(status);
  const blocked = status.support === 'none';
  const turnOn = () => (status.installed ? void start(false) : setConfirming(true));
  return (
    <GlassCard>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h2 className="flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight text-text">
            {status.running && <StatusDot tone={state.tone} />}
            {state.title}
          </h2>
          <p className="mt-0.5 max-w-[68ch] text-[12.5px] text-muted">{state.text}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status.running ? (
            <>
              <Button variant="secondary" icon={Settings2} onClick={() => void openSettings()} disabled={busy !== null}>
                All settings
              </Button>
              <Button variant={status.trial ? 'secondary' : 'primary'} icon={Power} onClick={() => void stop()} loading={busy === 'stop'} disabled={busy !== null && busy !== 'stop'}>
                {status.trial ? 'Stop trying' : 'Turn off'}
              </Button>
              {status.trial && (
                <Button variant="primary" icon={Power} onClick={turnOn} loading={busy === 'start'} disabled={busy !== null && busy !== 'start'}>
                  Keep them
                </Button>
              )}
            </>
          ) : (
            <>
              {!status.installed && (
                <Button variant="secondary" icon={Play} onClick={() => void start(true)} loading={busy === 'try'} disabled={blocked || (busy !== null && busy !== 'try')}>
                  Try first
                </Button>
              )}
              <Button variant="primary" icon={Power} onClick={turnOn} loading={busy === 'start'} disabled={blocked || (busy !== null && busy !== 'start')}>
                Turn on
              </Button>
            </>
          )}
        </div>
      </div>
      {warning && (
        <div className="mb-4">
          <Note tone={blocked ? 'bad' : 'warn'}>{warning}</Note>
        </div>
      )}
      <DesktopPreview options={options} />
      {!status.downloaded && !blocked && <ShowReal status={status} />}
      <ConfirmDialog
        open={confirming}
        title="Turn on the widgets?"
        confirmLabel="Turn on"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void start(false);
        }}
        body={
          <span className="flex flex-col gap-2">
            <span>They take the place of the Windows taskbar, Start, Alt + Tab, Win + V and quick settings until you turn them off. No system file is changed.</span>
            <span>
              The widgets are Smooth {status.offeredVersion}, a separate open-source program.{' '}
              {status.trial ? 'It gets installed for your user.' : `The app downloads it from GitHub (${formatBytes(status.downloadBytes)}), checks that it is the published file and installs it for your user.`}
            </span>
            {warning && <span className="font-medium text-warn">{warning}</span>}
          </span>
        }
      />
    </GlassCard>
  );
}

function Controls({ status }: { status: WidgetStatus }) {
  const { busy, stop, setAutostart, uninstall } = useWidgetsStore();
  return (
    <GlassCard title="Control" className="lg:col-span-5">
      <Rows>
        <Row title="Start with Windows" hint={status.installed ? 'The bar is there right after you sign in.' : 'Available once the widgets are turned on.'}>
          <Switch label="Start with Windows" checked={status.startWithWindows} disabled={!status.installed || busy !== null} onChange={() => void setAutostart(!status.startWithWindows)} />
        </Row>
        <Row title="Taskbar missing?" hint="Ends the widgets and brings the Windows taskbar back. It normally returns by itself.">
          <Button size="sm" variant="secondary" icon={Undo2} onClick={() => void stop()} disabled={busy !== null || !(status.running || status.taskbarHidden)}>
            Bring it back
          </Button>
        </Row>
        <Row
          title={`Smooth ${status.version ?? status.offeredVersion}`}
          hint="Made by its own authors under the GPL-3.0 license. It never runs as administrator."
        >
          <span className="flex gap-1">
            <Button size="sm" variant="ghost" icon={ExternalLink} onClick={() => void invoke('file_open', { path: SOURCE }).catch(() => {})}>
              Source
            </Button>
            {status.installed && (
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => void uninstall()} disabled={busy !== null}>
                Uninstall
              </Button>
            )}
          </span>
        </Row>
      </Rows>
    </GlassCard>
  );
}

function Overview({ status, options }: { status: WidgetStatus; options: WidgetOptions }) {
  const rendering = useRendering(options);
  const Device = status.hasBattery ? Laptop : Monitor;
  return (
    <>
      <Hero status={status} options={options} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <GlassCard title="What you get" className="lg:col-span-7">
          <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {partsFor(status.hasBattery)
              .slice(0, 6)
              .map(({ view, name, what }) => (
                <li key={view}>
                  <p className="text-[13px] font-medium text-text">{name}</p>
                  <p className="text-[12px] leading-snug text-muted">{what}</p>
                </li>
              ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 border-t border-[var(--border)] pt-3 text-[12px] text-muted">
            <Device size={14} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Works on Windows 11 and, with limits, on Windows 10.{' '}
              {status.windowsBuild && `This ${status.hasBattery ? 'laptop' : 'desktop PC'} has ${status.windowsBuild >= 22000 ? 'Windows 11' : 'Windows 10'}, build ${status.windowsBuild}. `}
              {status.hasBattery ? 'The bar shows its battery.' : 'It has no battery, so the widgets don’t show one.'}
            </span>
          </p>
        </GlassCard>
        <Controls status={status} />
      </div>
      {rendering && <WidgetGallery rendering={rendering} options={options} />}
    </>
  );
}

export function WidgetsPage() {
  const status = useWidgetsStore((s) => s.status);
  return <WidgetsFrame>{(options) => status && <Overview status={status} options={options} />}</WidgetsFrame>;
}
