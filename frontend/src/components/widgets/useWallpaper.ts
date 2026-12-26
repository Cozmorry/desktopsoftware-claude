import { useEffect, useState } from 'react';
import { invoke } from '../../lib/bridge';

interface Wallpaper {
  image: string | null;
  color: string | null;
  /** Its most vivid colour, as the widgets pick theirs. */
  accent: string | null;
  /** Read, or known to be unreadable. */
  ready: boolean;
}

let loading: Promise<Wallpaper> | null = null;

type Rgb = [number, number, number];

/** Hue in degrees, saturation and lightness 0-1, of a colour with parts 0-1. */
function hslOf([r, g, b]: Rgb): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

function rgbOf([h, s, l]: [number, number, number]): Rgb {
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [part(0), part(8), part(4)];
}

/** WCAG contrast against the dark glass of the widgets (#131318). */
function contrastOnDark(colour: Rgb): number {
  const luminance = (c: Rgb) =>
    c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  return (luminance(colour) + 0.05) / (luminance([0x13 / 255, 0x13 / 255, 0x18 / 255]) + 0.05);
}

/**
 * The accent the widgets take from a picture: the hue that covers most of it,
 * made vivid and light enough for dark glass. Null for a grey picture. The
 * method is that of Smooth's `shapes` crate (color.rs, MIT or Apache-2.0,
 * Smooth contributors), so the preview has the colour of the real widgets.
 */
export function vividColour(data: ArrayLike<number>): string | null {
  const bins = Array.from({ length: 36 }, () => ({ weight: 0, sum: [0, 0, 0] as Rgb }));
  for (let i = 0; i + 3 < data.length; i += 4) {
    const colour: Rgb = [data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255];
    const [h, s, l] = hslOf(colour);
    const weight = s * (1 - Math.abs(2 * l - 1)) ** 0.7;
    if (weight < 0.06) continue;
    const bin = bins[Math.floor(h / 10) % 36]!;
    bin.weight += weight;
    colour.forEach((v, part) => (bin.sum[part]! += v * weight));
  }
  const spread = (i: number) => bins[i]!.weight + 0.6 * (bins[(i + 1) % 36]!.weight + bins[(i + 35) % 36]!.weight);
  const best = bins[bins.reduce((top, _, i) => (spread(i) > spread(top) ? i : top), 0)]!;
  if (best.weight === 0 || best.weight < (data.length / 4) * 0.004) return null;
  const [h, s, l] = hslOf(best.sum.map((v) => v / best.weight) as Rgb);
  let colour = rgbOf([h, Math.min(0.85, Math.max(0.55, s)), Math.min(0.68, Math.max(0.58, l))]);
  // Blues and violets look darker than their lightness says.
  for (let i = 0; i < 8 && contrastOnDark(colour) < 5; i += 1) colour = colour.map((v) => v + (1 - v) * 0.08) as Rgb;
  return `#${colour.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

function accentOf(image: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 18;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return resolve(null);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(vividColour(context.getImageData(0, 0, canvas.width, canvas.height).data));
    };
    img.onerror = () => resolve(null);
    img.src = image;
  });
}

async function load(): Promise<Wallpaper> {
  const { image, color } = await invoke<{ image: string | null; color: string | null }>('window_wallpaper');
  return { image, color, accent: image ? await accentOf(image) : null, ready: true };
}

/** The desktop wallpaper for the preview; read once while the app runs. */
export function useWallpaper(): Wallpaper {
  const [wallpaper, setWallpaper] = useState<Wallpaper>({ image: null, color: null, accent: null, ready: false });
  useEffect(() => {
    let cancelled = false;
    loading ??= load();
    loading
      .then((value) => {
        if (!cancelled) setWallpaper(value);
      })
      .catch(() => {
        loading = null;
        if (!cancelled) setWallpaper((current) => ({ ...current, ready: true }));
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return wallpaper;
}
