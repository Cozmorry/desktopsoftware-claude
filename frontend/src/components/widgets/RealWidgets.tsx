import type { CSSProperties, ReactNode } from 'react';
import type { WidgetOptions } from '../../types/widgets';
import { css, homeBands, u } from './rendering';
import type { Layer, Rendering } from './rendering';

interface CropProps {
  image: string | undefined;
  /** Size of the whole picture, and the part of it to show. */
  size: [number, number];
  part?: [x: number, y: number, width: number, height: number];
}

function Crop({ image, size, part = [0, 0, ...size] }: CropProps) {
  const [x, y, width, height] = part;
  return (
    <div
      style={{
        flexShrink: 0, width: u(width), height: u(height),
        backgroundImage: image && `url("${image}")`, backgroundRepeat: 'no-repeat',
        backgroundSize: `${u(size[0])} ${u(size[1])}`, backgroundPosition: `${u(-x)} ${u(-y)}`,
      }}
    />
  );
}

/** Glass in the exact colours Smooth uses for this theme and accent. */
export function RealGlass({ rendering, options, radius, style, children }: { rendering: Rendering; options: WidgetOptions; radius: number; style?: CSSProperties; children: ReactNode }) {
  const { top, bottom, rim } = rendering.layers.palette;
  const solid = options.glass === 'solid';
  const tint = (colour: typeof top) => css(solid ? [colour[0], colour[1], colour[2], 1] : colour);
  return (
    <div
      style={{
        background: `linear-gradient(${tint(top)}, ${tint(bottom)})`,
        backdropFilter: solid ? undefined : `blur(${u(36)}) saturate(1.3)`,
        border: `1px solid ${css(rim)}`,
        borderRadius: u(radius),
        overflow: 'hidden',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function sizeOf(layer: Layer): [number, number] {
  return [layer.at[2], layer.at[3]];
}

function HomePanel({ rendering, options }: { rendering: Rendering; options: WidgetOptions }) {
  const parts = homeBands(rendering.layers, options);
  if (!parts) return null;
  const { text, dim } = rendering.layers.palette;
  const strip = parts.tabs && (
    <div key="tabs" style={{ display: 'flex', margin: `0 ${u(18)}`, height: u(36), padding: u(3), borderRadius: u(14), background: css([...text.slice(0, 3), 0.09] as typeof text), fontSize: u(13), fontWeight: 600 }}>
      {parts.tabs.labels.map((label, index) => (
        <span key={label} style={{ flex: 1, display: 'grid', placeItems: 'center', borderRadius: u(11), color: css(index === 0 ? text : dim), background: index === 0 ? css([...text.slice(0, 3), 0.16] as typeof text) : undefined }}>
          {label}
        </span>
      ))}
    </div>
  );
  const bands = parts.bands.map((band) => {
    const layer = rendering.layers[band.view];
    if (!layer) return null;
    const [width, height] = sizeOf(layer);
    return <Crop key={`${band.view}-${band.y}`} image={rendering.images[layer.file]} size={[width, height]} part={[0, band.y, width, band.height]} />;
  });
  if (parts.tabs && strip) bands.splice(parts.tabs.at, 0, strip);
  // The calendar brings the panel's bottom edge with it.
  return <div style={{ paddingBottom: options.calendar ? 0 : u(12) }}>{bands}</div>;
}

/**
 * One painted panel. Smooth's sample data has a battery; on a PC without one
 * that part is left out, as Smooth does there.
 */
export function RealPanel({ rendering, options, name, battery }: { rendering: Rendering; options: WidgetOptions; name: string; battery: boolean }) {
  const layer = rendering.layers[name];
  if (!layer) return null;
  const lock = name === 'quick' && !battery ? layer.spots.find((spot) => spot.name === 'Lock')?.at : undefined;
  const clip = lock && `polygon(0 0, 100% 0, 100% 100%, ${u(lock[0])} 100%, ${u(lock[0])} ${u(lock[1])}, 0 ${u(lock[1])})`;
  return (
    <RealGlass rendering={rendering} options={options} radius={layer.radius} style={{ width: u(layer.at[2]), flexShrink: 0 }}>
      {name === 'home' ? (
        <HomePanel rendering={rendering} options={options} />
      ) : (
        <div style={{ clipPath: clip }}>
          <Crop image={rendering.images[layer.file]} size={sizeOf(layer)} />
        </div>
      )}
    </RealGlass>
  );
}

/** Width of the wifi and volume symbols; the battery comes right after them. */
const BEFORE_BATTERY = 57;

/** What is inside an island of the bar, for those Smooth has painted. */
export function IslandPicture({ rendering, options, id, battery }: { rendering: Rendering; options: WidgetOptions; id: string; battery: boolean }) {
  const layer = rendering.layers[`bar/${id}`];
  if (!layer) return null;
  const image = rendering.images[layer.file];
  const size = sizeOf(layer);
  if (id === 'apps') {
    const icons = layer.sprites.filter((sprite) => !sprite.key.startsWith('dot:'));
    return (
      <div style={{ display: 'flex', alignItems: 'center', height: u(size[1]), gap: u(16), padding: `0 ${u(14)}` }}>
        {icons.map((icon) => (
          <img key={icon.key} src={rendering.images[icon.file]} alt="" draggable={false} style={{ width: u(options.iconSize), height: u(options.iconSize) }} />
        ))}
      </div>
    );
  }
  const quick = layer.spots.find((spot) => spot.name === 'Quick settings')?.at;
  if (id === 'status' && quick && !battery) {
    const from = quick[0] + BEFORE_BATTERY;
    const to = quick[0] + quick[2] - 2;
    return (
      <div style={{ display: 'flex' }}>
        <Crop image={image} size={size} part={[0, 0, from, size[1]]} />
        <Crop image={image} size={size} part={[to, 0, size[0] - to, size[1]]} />
      </div>
    );
  }
  return <Crop image={image} size={size} />;
}
