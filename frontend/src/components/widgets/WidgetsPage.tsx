import { ExternalLink, Laptop, Monitor, Play, Power, Settings2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { openLink } from '../../lib/links';
import { useUiStore } from '../../stores/uiStore';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions, WidgetStatus } from '../../types/widgets';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusDot } from '../ui/Display';
import { GlassCard } from '../ui/GlassCard';
import { supportWarning } from './catalog';
import { DesktopPreview } from './DesktopPreview';
import { useRendering } from './rendering';
import { Row, Rows } from './rows';
import { WidgetGallery } from './WidgetGallery';
import { WidgetsLogo } from './WidgetsLogo';
import { Note, WidgetsFrame } from './WidgetsFrame';

const SOURCE = 'https://github.com/rafatahmed210907/desktopsoftware-claude/tree/main/vendor/smooth';
/** Set once the user has agreed to swap the taskbar; it isn't asked again. */
const AGREED = 'widgets-agreed';

function stateOf(status: WidgetStatus): { title: string; text: string } {
  if (status.trial) return { title: 'You’re trying the widgets', text: 'They run beside your taskbar and take no keys.' };
  if (status.running) return { title: 'Widgets are on', text: 'Click the pill in the middle of the bar for the home panel, or press the Windows key for Start.' };
  return { title: 'Widgets are off', text: 'Swap the taskbar and Start for a floating glass bar in the colours of your wallpaper.' };
}

function Hero({ status, options }: { status: WidgetStatus; options: WidgetOptions }) {
  const { busy, start, stop } = useWidgetsStore();
  const navigate = useUiStore((s) => s.navigate);
  const [asking, setAsking] = useState(false);
  const { title, text } = stateOf(status);
  const warning = supportWarning(status);
  const blocked = status.support === 'none' || !status.available;
  const turnOn = () => (localStorage.getItem(AGREED) ? void start(false) : setAsking(true));
  const idle = (task: typeof busy) => busy !== null && busy !== task;
  return (
    <GlassCard>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <WidgetsLogo size={52} />
        <div className="min-w-[240px] flex-1">
          <h2 className="flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight text-text">
            {status.running && <StatusDot tone={status.trial ? 'accent' : 'good'} />}
            {title}
          </h2>
          <p className="mt-0.5 max-w-[68ch] text-[12.5px] text-muted">{text}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status.running ? (
            <Button variant="secondary" icon={Settings2} onClick={() => navigate('widgetAll')}>
              All settings
            </Button>
          ) : (
            <Button variant="secondary" icon={Play} onClick={() => void start(true)} loading={busy === 'try'} disabled={blocked || idle('try')}>
              Try beside the taskbar
            </Button>
          )}
          {status.running && (
            <Button variant={status.trial ? 'secondary' : 'primary'} icon={Power} onClick={() => void stop()} loading={busy === 'stop'} disabled={idle('stop')}>
              {status.trial ? 'Stop trying' : 'Turn off'}
            </Button>
          )}
          {(!status.running || status.trial) && (
            <Button variant="primary" icon={Power} onClick={turnOn} loading={busy === 'start'} disabled={blocked || idle('start')}>
              Turn on
            </Button>
          )}
        </div>
      </div>
      {!status.available && (
        <div className="mb-4">
          <Note tone="bad">The widgets program is missing from the app’s folder. Install the app again to get it back.</Note>
        </div>
      )}
      {warning && (
        <div className="mb-4">
          <Note tone={status.support === 'none' ? 'bad' : 'warn'}>{warning}</Note>
        </div>
      )}
      {status.taskbarHidden && !status.running && (
        <div className="mb-4">
          <Note tone="warn">
            <span className="flex flex-wrap items-center gap-3">
              The Windows taskbar is still hidden.
              <Button size="sm" variant="secondary" icon={Undo2} onClick={() => void stop()} disabled={busy !== null}>
                Bring it back now
              </Button>
            </span>
          </Note>
        </div>
      )}
      <DesktopPreview options={options} />
      <ConfirmDialog
        open={asking}
        title="Turn on the widgets?"
        confirmLabel="Turn on"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          localStorage.setItem(AGREED, '1');
          setAsking(false);
          void start(false);
        }}
        body={
          <span className="flex flex-col gap-2">
            <span>They take the place of the Windows taskbar, Start, Alt + Tab, Win + V and quick settings until you turn them off.</span>
            <span>No system file is changed, and the taskbar comes back when you turn them off.</span>
            {warning && <span className="font-medium text-warn">{warning}</span>}
          </span>
        }
      />
    </GlassCard>
  );
}

function Controls({ status }: { status: WidgetStatus }) {
  const { busy, stop } = useWidgetsStore();
  const Device = status.hasBattery ? Laptop : Monitor;
  const windows = (status.windowsBuild ?? 0) >= 22000 ? 'Windows 11' : 'Windows 10';
  return (
    <GlassCard>
      <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
        <Rows>
          <Row title="Taskbar missing?" hint="Ends the widgets and brings the Windows taskbar back. It normally returns by itself.">
            <Button size="sm" variant="secondary" icon={Undo2} onClick={() => void stop()} disabled={busy !== null || !(status.running || status.taskbarHidden)}>
              Bring it back
            </Button>
          </Row>
        </Rows>
        <Rows>
          <Row
            icon={Device}
            title={`This ${status.hasBattery ? 'laptop' : 'desktop PC'} has ${windows}${status.windowsBuild ? `, build ${status.windowsBuild}` : ''}`}
            hint={status.hasBattery ? 'The widgets show its battery and power saving.' : 'It has no battery, so the widgets leave battery and power saving out.'}
          />
          <Row title={`Made with Smooth ${status.smoothVersion} by fursonek`} hint="Thank you, fursonek, for making it open source (GPL-3.0). The source used here comes with this app’s.">
            <Button size="sm" variant="ghost" icon={ExternalLink} onClick={() => openLink('https://github.com/fursonek/smooth')}>
              Smooth on GitHub
            </Button>
            <Button size="sm" variant="ghost" icon={ExternalLink} onClick={() => openLink(SOURCE)}>
              Source used here
            </Button>
          </Row>
        </Rows>
      </div>
    </GlassCard>
  );
}

function Overview({ status, options }: { status: WidgetStatus; options: WidgetOptions }) {
  const { rendering } = useRendering(options);
  return (
    <>
      <Hero status={status} options={options} />
      {rendering && <WidgetGallery rendering={rendering} options={options} />}
      <Controls status={status} />
    </>
  );
}

export function WidgetsPage() {
  const status = useWidgetsStore((s) => s.status);
  return <WidgetsFrame>{(options) => status && <Overview status={status} options={options} />}</WidgetsFrame>;
}
