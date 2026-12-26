import { describe, expect, it, vi } from 'vitest';
import type { WidgetOptions } from '../../types/widgets';
import { css, homeBands } from './rendering';
import type { Rendering } from './rendering';
import { vividColour } from './useWallpaper';

vi.mock('../../lib/bridge', () => ({ invoke: vi.fn() }));

// The places Smooth 0.5.0 reports for its home panel.
const layers = {
  home: {
    file: '1.png', at: [0, 0, 456, 796], radius: 28, sprites: [],
    spots: [
      { name: 'Another player', at: [396, 92, 28, 28] },
      { name: 'Set a timer', at: [28, 215, 145, 34] },
      { name: 'Stash', at: [21, 271, 136, 30] },
      { name: 'Later', at: [409, 513, 28, 28] },
    ],
  },
} as unknown as Rendering['layers'];
const all = { music: true, timer: true, stash: true, todo: true, notifications: true, calendar: true } as WidgetOptions;

describe('home panel preview', () => {
  it('is the whole picture when everything is on', () => {
    const parts = homeBands(layers, all);
    expect(parts?.tabs).toBeNull();
    let y = 0;
    for (const band of parts?.bands ?? []) {
      expect(band.y).toBe(y);
      y += band.height;
    }
    expect(y).toBe(796);
  });

  it('leaves out what is off and shows the list of the first tab that is on', () => {
    const parts = homeBands(layers, { ...all, music: false, stash: false, calendar: false });
    expect(parts?.bands.map((band) => [band.view, band.y])).toEqual([['home', 0], ['home', 206], ['notes', 304]]);
    expect(parts?.tabs).toEqual({ labels: ['Notifications', 'To do'], at: 2 });
    expect(homeBands(layers, { ...all, stash: false, todo: false, notifications: false })?.tabs).toBeNull();
  });

  it('gives up when the picture is not laid out as expected', () => {
    expect(homeBands({} as Rendering['layers'], all)).toBeNull();
  });
});

describe('colours', () => {
  it('turns painted colours into CSS', () => {
    expect(css([1, 0.5, 0, 0.62])).toBe('rgb(255 128 0 / 0.620)');
  });

  it('finds the vivid colour of a picture as #rrggbb and ignores greys', () => {
    expect(vividColour([10, 10, 10, 255, 200, 20, 20, 255])).toBe('#c81414');
    expect(vividColour([10, 10, 10, 255, 200, 200, 200, 255])).toBeNull();
  });
});
