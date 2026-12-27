import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { GlassCard } from '../ui/GlassCard';
import { AccentPicker } from './AccentPicker';
import { GlassWindows } from './GlassWindows';
import { AUTOSTART_HINT, AutostartSwitch, ChoiceRow, Row, Rows } from './rows';
import { WidgetSettings } from './WidgetsFrame';

function Controls({ options }: { options: WidgetOptions }) {
  const battery = useWidgetsStore((s) => s.status?.hasBattery ?? false);
  return (
    <>
      <GlassCard>
        <Row title="Start with Windows" hint={AUTOSTART_HINT}>
          <AutostartSwitch />
        </Row>
      </GlassCard>
      <GlassCard title="Colours">
        <Rows>
          <ChoiceRow
            options={options} name="theme" title="Theme"
            choices={[{ value: 'auto', label: 'Like Windows' }, { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
          />
          <Row title="Accent" hint="Wallpaper picks a colour from your picture and follows it when it changes.">
            <AccentPicker value={options.accent} />
          </Row>
          <ChoiceRow
            options={options} name="glass" title="Glass"
            hint={
              { live: 'Blurs the windows behind it. Windows 11 only.', wallpaper: `Shows your blurred wallpaper. Lighter on the graphics card${battery ? ' and the battery' : ''}.`, solid: 'No transparency.' }[options.glass]
            }
            choices={[{ value: 'live', label: 'Live' }, { value: 'wallpaper', label: 'Wallpaper' }, { value: 'solid', label: 'Solid' }]}
          />
        </Rows>
      </GlassCard>
      <GlassWindows options={options} />
      <GlassCard title="Size and movement">
        <Rows>
          <ChoiceRow
            options={options} name="size" title="Size of everything"
            choices={[{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }, { value: 'larger', label: 'Larger' }]}
          />
          <ChoiceRow
            options={options} name="motion" title="Movement"
            hint="Nothing moves when Windows is set to show no animations."
            choices={[{ value: 'springy', label: 'Springy' }, { value: 'calm', label: 'Calm' }]}
          />
        </Rows>
      </GlassCard>
    </>
  );
}

export function WidgetLookPage() {
  return <WidgetSettings preview="desktop">{(options) => <Controls options={options} />}</WidgetSettings>;
}
