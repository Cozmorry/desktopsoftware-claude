import { describe, expect, it } from 'vitest';
import { ISLANDS, countChanges, islandInfo, moveIsland, toggleIsland } from './catalog';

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

  it('counts changes', () => {
    expect(countChanges({ theme: 'dark' })).toBe('1 change');
    expect(countChanges({ theme: 'dark', edge: 'top' })).toBe('2 changes');
  });
});
