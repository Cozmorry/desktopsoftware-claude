import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '../../lib/bridge';
import { WIDGET_DEFAULTS } from '../../lib/widgetDefaults';
import { useUiStore } from '../../stores/uiStore';
import { useWidgetsStore } from '../../stores/widgetsStore';
import type { WidgetOptions, WidgetStatus } from '../../types/widgets';
import { WidgetAllPage } from './WidgetAllPage';
import { SETTING_PAGES, visibleGroups } from './allSettings';
import { mergePrograms } from './catalog';

vi.mock('../../lib/bridge', () => ({ invoke: vi.fn(), insideTauri: false, bridgeAvailable: true }));
const call = vi.mocked(invoke);

const sources = Object.values(import.meta.glob<string>(['./allSettings.tsx', './controls.tsx', './GlassWindows.tsx', './WidgetBarPage.tsx', './catalog.ts', './ScreenPicker.tsx', './screens.ts'], { query: '?raw', import: 'default', eager: true })).join('\n');

function open(options: Partial<WidgetOptions> = {}) {
  const status = { running: true, support: 'full', options: { ...WIDGET_DEFAULTS, ...options } } as WidgetStatus;
  call.mockImplementation(async (command) => (command === 'widgets_windows_apps' ? [{ file: 'mspaint.exe', name: 'Paint', running: false }, { file: 'snippingtool.exe', name: 'Snipping Tool', running: true }] : command === 'widgets_programs' ? [{ file: 'snippingtool.exe', name: 'SnippingTool.exe', running: true }, { file: 'discord.exe', name: 'Discord', running: true }, { file: 'vlc.exe', name: 'VLC', running: false }] : status));
  useWidgetsStore.setState({ status, pending: {}, busy: null, error: null });
  render(<WidgetAllPage />);
}
const changed = () => useWidgetsStore.getState().pending;

describe('All settings', () => {
  beforeEach(() => {
    call.mockReset();
    useUiStore.setState({ pendingSearch: null });
  });

  it('has every option of the widgets', () => {
    const missing = Object.keys(WIDGET_DEFAULTS).filter((key) => !new RegExp(`['".]${key}\\b`).test(sources));
    expect(missing).toEqual([]);
  });

  it('finds settings of all pages, also those that have no effect now', () => {
    const titles = (query: string, options: Partial<WidgetOptions> = {}) => visibleGroups({ ...WIDGET_DEFAULTS, ...options }, 'general', query).flatMap((group) => group.settings.map((setting) => setting.title));
    expect(titles('celsius')).toEqual([]);
    expect(titles('temperature')).toEqual(['Units']);
    expect(titles('keep space')).toEqual(['Keep space for the bar']);
    expect(titles('keep space', { hide: 'always' })).toEqual(['Keep space for the bar']);
    expect(titles('muted')).toEqual([]);
    expect(visibleGroups(WIDGET_DEFAULTS, 'general', 'discord')).toHaveLength(1);
    for (const { id } of SETTING_PAGES) expect(visibleGroups(WIDGET_DEFAULTS, id, '').length).toBeGreaterThan(0);
  });

  it('says what a setting without effect needs, in place of its control', () => {
    useUiStore.setState({ pendingSearch: 'Keep space' });
    open({ hide: 'always' });
    expect(screen.getByText('Only for a bar that never hides.')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Keep space for the bar' })).toBeNull();
  });

  it('shows what the search of the app was for, and changes it right there', () => {
    useUiStore.setState({ pendingSearch: 'Find files' });
    open();
    expect(screen.getByRole('textbox', { name: 'Search all widget settings' })).toHaveValue('Find files');
    fireEvent.click(screen.getByRole('switch', { name: 'Find files' }));
    expect(changed()).toEqual({ findFiles: false });
  });

  it('takes a calendar only with a safe address', () => {
    open();
    fireEvent.click(screen.getByRole('tab', { name: /Weather/ }));
    const field = screen.getByRole('textbox', { name: 'Calendars' });
    fireEvent.change(field, { target: { value: 'http://example.com/a.ics' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent('https://');
    expect(changed()).toEqual({});
    fireEvent.change(field, { target: { value: 'https://example.com/a.ics' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(changed()).toEqual({ calendars: ['https://example.com/a.ics'] });
  });

  it('switches single apps off', async () => {
    open({ glassApps: ['others'], glassExcept: ['spotify.exe'] });
    fireEvent.click(screen.getByRole('tab', { name: 'Appearance' }));
    const list = within(await screen.findByRole('list', { name: 'Apps with glass' }));
    await waitFor(() => expect(list.getByRole('switch', { name: 'Glass for Discord' })).toBeChecked());
    expect(list.getByRole('switch', { name: 'Glass for spotify' })).not.toBeChecked();
    fireEvent.click(list.getByRole('switch', { name: 'Glass for Discord' }));
    expect(changed()).toEqual({ glassExcept: ['spotify.exe', 'discord.exe'] });
  });

  it('gives apps of Windows glass one by one, or all of them', async () => {
    open({ glassApps: ['explorer'], glassExcept: ['mspaint.exe'] });
    fireEvent.click(screen.getByRole('tab', { name: 'Appearance' }));
    const list = within(await screen.findByRole('list', { name: 'Windows apps with glass' }));
    expect(list.getByRole('switch', { name: 'Glass for Paint' })).not.toBeChecked();
    fireEvent.click(list.getByRole('switch', { name: 'Glass for Paint' }));
    expect(changed()).toEqual({ glassAlso: ['mspaint.exe'], glassExcept: [] });
    fireEvent.click(screen.getByRole('button', { name: 'All on' }));
    expect(changed()).toMatchObject({ glassAlso: ['mspaint.exe', 'snippingtool.exe'] });
    fireEvent.click(screen.getByRole('button', { name: 'All off' }));
    expect(changed()).toEqual({ glassAlso: [], glassExcept: ['mspaint.exe', 'snippingtool.exe'] });
  });

  it('does not list an app of Windows twice', async () => {
    open({ glassApps: ['others'] });
    fireEvent.click(screen.getByRole('tab', { name: 'Appearance' }));
    const list = within(await screen.findByRole('list', { name: 'Windows apps with glass' }));
    expect(list.getByRole('switch', { name: 'Glass for Paint' })).toBeChecked();
    const other = within(await screen.findByRole('list', { name: 'Apps with glass' }));
    await waitFor(() => expect(other.getByText('Discord')).toBeInTheDocument());
    expect(other.queryByText('snippingtool.exe')).toBeNull();
  });

  it('lists each app once, the open ones first', () => {
    expect(mergePrograms([{ file: 'b.exe', name: 'B', running: true }], ['b.exe', 'a.exe']).map(({ name }) => name)).toEqual(['B', 'a']);
  });
});
