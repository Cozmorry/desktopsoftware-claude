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

/** The average of the wallpaper's colourful pixels; greys don't count. */
export function vividColour(data: ArrayLike<number>): string | null {
  let [r, g, b, total] = [0, 0, 0, 0];
  for (let i = 0; i + 3 < data.length; i += 4) {
    const [pr, pg, pb] = [data[i]!, data[i + 1]!, data[i + 2]!];
    const weight = (Math.max(pr, pg, pb) - Math.min(pr, pg, pb)) ** 2;
    r += pr * weight;
    g += pg * weight;
    b += pb * weight;
    total += weight;
  }
  if (total < (data.length / 4) * 100) return null;
  return `#${[r, g, b].map((sum) => Math.round(sum / total).toString(16).padStart(2, '0')).join('')}`;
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
