import type { WidgetOptions } from '../types/widgets';

/** What the widgets start with; the same as in core_widgets (options.rs). For the browser preview and tests. */
export const WIDGET_DEFAULTS: WidgetOptions = {
  theme: 'auto', glass: 'live', accent: '', glassApps: ['explorer', 'settings', 'menus', 'notepad', 'calculator', 'terminal', 'others'], glassMotion: false, glassBehind: 'wallpaper', shadow: true, shadowStrength: 1, noteIsland: false, noteIslandSize: 'auto', noteIslandOn: 'active', noteIslandSpeed: 'smooth', glassText: 'balanced', motion: 'springy', size: 'normal',
  edge: 'bottom', startAt: 'apps', hide: 'never', iconSize: 26, barGlass: 'maximised', barGlassStrength: 1, barColour: 'app', barColourStrength: 0.85, appsInMiddle: true, shrink: false, trayAuto: true, allScreens: true, screensOff: [], floatingPanels: false, magnify: true,
  islands: ['disk', 'memory', 'search', 'pill', 'apps', 'cpu', 'downloads', 'voice', 'tray', 'status', 'ai', 'show-desktop'],
  music: true, timer: true, stash: true, todo: true, notifications: true, calendar: true,
  replaceTaskbar: true, winKey: true, altTab: true, switcherStyle: 'grid', switcherReflections: true, clipboardKey: true, clipboardHistory: true,
  glassExcept: [], glassAlso: [], language: 'auto', name: '', clock: 'auto', weekStartsMonday: true, volumeKeys: true, stepAside: true, tint: 0.62, font: '', speed: 'normal',
  scrollTitles: true, albumColour: true, appsOn: 'everywhere', reserveSpace: true, middleClickCloses: false, labels: true, diskShows: 'free', hiddenApps: [],
  focusMinutes: 25, searchEngine: 'google', searchBrowser: '', searchWindow: 'medium', findFiles: true, recentFiles: true, allApps: true, doNotDisturb: false, alertsInPill: true, alertSeconds: 6,
  loginCodes: true, screenshots: true, agents: 'off', muted: [], aiClaude: true, aiCodex: true, aiT3: true, aiSources: [], aiDetail: 'rings', aiCount: 'left',
  aiLimit: 'fullest', aiWarn: true, town: null, units: 'celsius', calendars: [], github: '',
  downloadSources: ['steam', 'epic', 'ea', 'ubisoft', 'battle-net', 'gog', 'store', 'browsers'], downloadsTell: true,
};
