import { describe, expect, it } from 'vitest';
import { ISLANDS, islandInfo, moveIsland, partsFor, toggleIsland } from './catalog';

describe('widget catalog', () => {
  it('adds and removes islands without touching the rest', () => {
    expect(toggleIsland(['status', 'pill'], 'cpu')).toEqual(['cpu', 'status', 'pill']);
    expect(toggleIsland(['cpu', 'status', 'pill'], 'cpu')).toEqual(['status', 'pill']);
  });

  it('moves islands and stops at the ends', () => {
    expect(moveIsland(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveIsland(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveIsland(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveIsland(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('has the three fixed islands and copes with unknown ones', () => {
    expect(ISLANDS.filter((island) => island.fixed).map((island) => island.id)).toEqual(['status', 'pill', 'apps']);
    expect(islandInfo('moon').label).toBe('moon');
  });

  it('mentions battery and power saving on laptops only', () => {
    const quick = (battery: boolean) => partsFor(battery).find((part) => part.view === 'quick')?.what;
    expect(quick(true)).toMatch(/battery and power saving/);
    expect(quick(false)).not.toMatch(/battery|power/);
  });
});
