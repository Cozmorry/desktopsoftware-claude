import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { GlassCard } from '../ui/GlassCard';
import { AccentPicker } from './AccentPicker';
import { ShadowStrength } from './controls';
import { GlassWindows } from './GlassWindows';
import { AUTOSTART_HINT, AutostartSwitch, ChoiceRow, Row, Rows, SwitchRow } from './rows';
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
          <SwitchRow options={options} name="shadow" title="Shadow" hint="Soft shadow around the bar and the panels." />
          {options.shadow && (
            <Row title="Strength of the shadow">
              <ShadowStrength options={options} />
            </Row>
          )}
        </Rows>
      </GlassCard>
      <GlassCard title="Notifications">
        <Rows>
          <SwitchRow options={options} name="noteIsland" title="Notification island" hint="Notifications glide in at the top of the screen instead of in the pill." />
          {options.noteIsland && (
            <>
              <ChoiceRow
                options={options} name="noteIslandSize" title="Size of the island"
                choices={[{ value: 'auto', label: 'Auto' }, { value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }]}
              />
              <ChoiceRow
                options={options} name="noteIslandOn" title="Show it on"
                choices={[{ value: 'main', label: 'Main screen' }, { value: 'active', label: 'Screen in use' }, { value: 'every', label: 'Every screen' }]}
              />
              <ChoiceRow
                options={options} name="noteIslandSpeed" title="How fast it moves"
                choices={[{ value: 'fast', label: 'Fast' }, { value: 'smooth', label: 'Smooth' }, { value: 'slow', label: 'Very smooth' }]}
              />
            </>
          )}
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
