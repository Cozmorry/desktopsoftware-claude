import { GlassCard } from '../ui/GlassCard';
import { PANELS } from './catalog';
import { Rows, SwitchRow } from './rows';
import { WidgetSettings } from './WidgetsFrame';

export function WidgetPanelsPage() {
  return (
    <WidgetSettings preview="home">
      {(options) => (
        <GlassCard title="In the home panel" subtitle="It opens when you click the pill in the middle of the bar.">
          <Rows>
            {PANELS.map(({ key, label, hint, icon }) => (
              <SwitchRow key={key} options={options} name={key} title={label} hint={hint} icon={icon} />
            ))}
          </Rows>
        </GlassCard>
      )}
    </WidgetSettings>
  );
}
