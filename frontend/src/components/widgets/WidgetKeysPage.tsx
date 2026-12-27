import { GlassCard } from '../ui/GlassCard';
import { Row, Rows, SwitchRow } from './rows';
import { WidgetsFrame } from './WidgetsFrame';

const KEYS: [string, string][] = [
  ['Win', 'Start and search'],
  ['Win + 1 … 9', 'That app on the bar'],
  ['Win + A', 'Quick settings'],
  ['Win + V', 'Everything you copied'],
  ['Alt + Tab', 'Windows, with live previews'],
  ['Right click', 'Menu, also on the bar itself'],
];

export function WidgetKeysPage() {
  return (
    <WidgetsFrame>
      {(options) => (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <GlassCard title="What it takes over" subtitle="Switch one off to get the Windows version back.">
            <Rows>
              <SwitchRow options={options} name="replaceTaskbar" title="Windows taskbar" hint="Hidden while the widgets run. It comes back when they end, also after a crash." />
              <SwitchRow options={options} name="winKey" title="Windows key" hint="Opens the new Start and search." />
              <SwitchRow options={options} name="altTab" title="Alt + Tab" hint="Opens the new window switcher." />
              <SwitchRow options={options} name="clipboardKey" title="Win + V" hint={options.clipboardHistory ? 'Opens the new clipboard list.' : 'Opens the new clipboard list. Switch on “Remember what you copy” below first.'} />
            </Rows>
          </GlassCard>
          <GlassCard title="Privacy" subtitle="No account and no tracking. This is what it keeps or sends.">
            <Rows>
              <SwitchRow
                options={options} name="clipboardHistory" title="Remember what you copy"
                hint="Texts and pictures you copy are kept in a folder on this PC. Passwords that password managers mark as private are left out."
              />
              <Row title="Weather, calendars and GitHub activity" hint="They use the internet, and only once you set them up under All settings. New versions of the widgets come with this app." />
            </Rows>
          </GlassCard>
          <GlassCard title="Keys to know" className="lg:col-span-2">
            <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
              {KEYS.map(([key, what]) => (
                <div key={key} className="flex items-center gap-3 border-b border-[var(--border)] py-2.5">
                  <dt className="w-28 shrink-0">
                    <kbd className="rounded-[6px] border border-[var(--border-strong)] px-1.5 py-0.5 font-mono text-[11px] text-text">{key}</kbd>
                  </dt>
                  <dd className="text-[12.5px] text-muted">{what}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[12px] text-muted">While a program that runs as administrator is in front, this app included, Windows keeps these keys to itself.</p>
          </GlassCard>
        </div>
      )}
    </WidgetsFrame>
  );
}
