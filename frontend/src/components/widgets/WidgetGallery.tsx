import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions } from '../../types/widgets';
import { GlassCard } from '../ui/GlassCard';
import { WidgetTile } from './WidgetTile';
import { partsFor } from './catalog';
import type { Rendering } from './rendering';

/** Every widget at a readable size, on your wallpaper and in your colours. */
export function WidgetGallery({ rendering, options }: { rendering: Rendering; options: WidgetOptions }) {
  const battery = useWidgetsStore((s) => s.status?.hasBattery ?? false);
  return (
    <GlassCard title="The widgets" subtitle="In your colours and on your wallpaper, with sample data.">
      <div className="columns-1 gap-4 md:columns-2 2xl:columns-3">
        {partsFor(battery)
          .filter(({ view }) => rendering.layers[view])
          .map(({ view, name, what }) => (
            <figure key={view} className="mb-5 break-inside-avoid">
              <WidgetTile view={view} rendering={rendering} options={options} />
              <figcaption className="mt-2 px-1">
                <p className="text-[13px] font-medium text-text">{name}</p>
                <p className="text-[12px] leading-snug text-muted">{what}</p>
              </figcaption>
            </figure>
          ))}
      </div>
    </GlassCard>
  );
}
