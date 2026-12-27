import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { SegmentedControl } from '../ui/SegmentedControl';
import type { SegmentOption } from '../ui/SegmentedControl';
import { Switch } from '../ui/Switch';

export type KeysOf<V> = { [K in keyof WidgetOptions]: WidgetOptions[K] extends V ? K : never }[keyof WidgetOptions];

/** One setting: name and explanation on the left, its control on the right. */
export function Row({ title, hint, icon: Icon, children }: { title: string; hint?: string; icon?: LucideIcon; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
      {Icon && <Icon size={17} className="shrink-0 text-muted" aria-hidden />}
      <div className="min-w-[160px] flex-1">
        <p className="text-[13px] font-medium text-text">{title}</p>
        {hint && <p className="text-[11.5px] leading-snug text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-[var(--border)]">{children}</div>;
}

export function SwitchRow({ options, name, title, hint, icon }: { options: WidgetOptions; name: KeysOf<boolean>; title: string; hint?: string; icon?: LucideIcon }) {
  const set = useWidgetsStore((s) => s.set);
  return (
    <Row title={title} {...(hint ? { hint } : {})} {...(icon ? { icon } : {})}>
      <Switch label={title} checked={options[name]} onChange={() => set(name, !options[name])} />
    </Row>
  );
}

/** The same switch wherever it is shown: it belongs to Windows, not to the settings file of the widgets. */
export function AutostartSwitch() {
  const status = useWidgetsStore((s) => s.status);
  const busy = useWidgetsStore((s) => s.busy);
  const setAutostart = useWidgetsStore((s) => s.setAutostart);
  if (!status) return null;
  return (
    <Switch label="Start with Windows" checked={status.startWithWindows} disabled={!status.available || busy !== null} onChange={() => void setAutostart(!status.startWithWindows)} />
  );
}
export const AUTOSTART_HINT = 'If the widgets are on when you shut down or restart, they come back after you sign in.';

export function ChoiceRow<K extends 'theme' | 'glass' | 'glassText' | 'glassBehind' | 'motion' | 'size' | 'edge' | 'barGlass' | 'startAt' | 'hide' | 'noteIslandSize' | 'noteIslandOn' | 'noteIslandSpeed'>({
  options, name, title, hint, choices,
}: {
  options: WidgetOptions;
  name: K;
  title: string;
  hint?: string;
  choices: SegmentOption<WidgetOptions[K]>[];
}) {
  const set = useWidgetsStore((s) => s.set);
  return (
    <Row title={title} {...(hint ? { hint } : {})}>
      <SegmentedControl label={title} options={choices} value={options[name]} onChange={(value) => set(name, value)} />
    </Row>
  );
}
