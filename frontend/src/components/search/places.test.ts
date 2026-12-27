import { describe, expect, it } from 'vitest';
import type { ViewId } from '../../types/models';
import { PLACES } from './places';

const sources = import.meta.glob<string>(['../drivers/*.tsx', '../widgets/*.{ts,tsx}', '../settings/*.tsx', '../../../../crates/core-drivers/src/components.rs'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The files that write the options of a page. */
const FILES: Partial<Record<ViewId, string[]>> = {
  driverScan: ['DriverScanPage.tsx', 'HardwareOverview.tsx', 'MakerUpdates.tsx'],
  programs: ['ProgramsPage.tsx', 'GearCard.tsx'],
  driverTools: ['DriverToolsPage.tsx'],
  driverBackup: ['DriverBackupPage.tsx'],
  driverHistory: ['DriverHistoryPage.tsx'],
  driverComponents: ['components.rs'],
  widgets: ['WidgetsPage.tsx'],
  widgetLook: ['WidgetLookPage.tsx', 'GlassWindows.tsx', 'catalog.ts'],
  widgetBar: ['WidgetBarPage.tsx', 'catalog.ts'],
  widgetPanels: ['catalog.ts'],
  widgetKeys: ['WidgetKeysPage.tsx'],
  widgetAll: ['allSettings.tsx'],
  settings: ['SettingsPage.tsx'],
};

describe('places the search knows', () => {
  it.each(PLACES)('$title is on the page $view', ({ title, view }) => {
    const files = FILES[view] ?? [];
    const text = Object.entries(sources).filter(([path]) => files.some((file) => path.endsWith(`/${file}`))).map(([, source]) => source).join('\n');
    expect([`"${title}"`, `'${title}'`].some((quoted) => text.includes(quoted))).toBe(true);
  });

  it('names each option of a page once', () => {
    const names = PLACES.map(({ title, view }) => `${view}/${title}`);
    expect(new Set(names).size).toBe(names.length);
  });
});
