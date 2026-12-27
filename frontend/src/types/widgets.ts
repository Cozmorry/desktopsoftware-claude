// Mirrors core_widgets in Rust (options.rs FIELDS and desktop.rs Status).

export type WidgetSupport = 'full' | 'windows10' | 'arm' | 'none';

export interface WidgetOptions {
  theme: 'auto' | 'dark' | 'light';
  glass: 'live' | 'wallpaper' | 'solid';
  /** `#rrggbb`, `windows`, or empty for the colours of the wallpaper. */
  accent: string;
  /** Programs whose windows have glass behind them (GLASS_APPS). Windows 11 only. */
  glassApps: string[];
  /** File names of apps that stay as they are, of `others` in glassApps. */
  glassExcept: string[];
  /** New windows with glass come up with a spring. */
  glassMotion: boolean;
  /** What matters more where a window has glass behind it. */
  glassText: 'balanced' | 'clear' | 'glass';
  motion: 'springy' | 'calm';
  size: 'small' | 'normal' | 'large' | 'larger';
  edge: 'bottom' | 'top';
  /** Where Start opens: above the apps, out of the clock pill, or at a place on the screen. */
  startAt: 'apps' | 'pill' | 'left' | 'middle' | 'right';
  hide: 'never' | 'covered' | 'always';
  iconSize: number;
  /** When glass lies behind the whole bar, from one side of the screen to the other. */
  barGlass: 'maximised' | 'always' | 'never';
  /** The apps stay in the middle of the screen; the rest grows outwards. */
  appsInMiddle: boolean;
  /** Everything gets a little smaller when the bar is full, instead of leaving something out. */
  shrink: boolean;
  /** Tray icons come to the bar by themselves. */
  trayAuto: boolean;
  allScreens: boolean;
  floatingPanels: boolean;
  magnify: boolean;
  /** What is on the bar, from left to right. */
  islands: string[];
  music: boolean;
  timer: boolean;
  stash: boolean;
  todo: boolean;
  notifications: boolean;
  calendar: boolean;
  replaceTaskbar: boolean;
  winKey: boolean;
  altTab: boolean;
  clipboardKey: boolean;
  clipboardHistory: boolean;
  /** `auto`, or the code of a language. */
  language: string;
  /** What the widgets call you; empty for the name of the account. */
  name: string;
  clock: 'auto' | 'h24' | 'h12';
  weekStartsMonday: boolean;
  volumeKeys: boolean;
  stepAside: boolean;
  /** 0.3 (clear) to 0.95 (nearly solid). */
  tint: number;
  font: string;
  speed: 'relaxed' | 'normal' | 'snappy';
  scrollTitles: boolean;
  albumColour: boolean;
  appsOn: 'everywhere' | 'main-and-own' | 'own';
  reserveSpace: boolean;
  middleClickCloses: boolean;
  labels: boolean;
  diskShows: 'free' | 'activity';
  hiddenApps: string[];
  focusMinutes: number;
  searchEngine: 'google' | 'duck-duck-go' | 'bing' | 'brave';
  findFiles: boolean;
  recentFiles: boolean;
  allApps: boolean;
  doNotDisturb: boolean;
  alertsInPill: boolean;
  alertSeconds: number;
  loginCodes: boolean;
  screenshots: boolean;
  agents: 'off' | 'needed' | 'all';
  muted: string[];
  aiClaude: boolean;
  aiCodex: boolean;
  aiT3: boolean;
  aiSources: string[];
  aiDetail: 'rings' | 'numbers' | 'names';
  aiCount: 'left' | 'used';
  aiLimit: 'fullest' | 'session' | 'week';
  aiWarn: boolean;
  town: WidgetTown | null;
  units: 'celsius' | 'fahrenheit';
  calendars: string[];
  github: string;
}

export interface WidgetTown {
  name: string;
  region: string;
  lat: number;
  lon: number;
}

/** A program that has a window open, or had one while the app ran. */
export interface WidgetProgram {
  /** File name in small letters. */
  file: string;
  name: string;
  running: boolean;
}

export interface WidgetStatus {
  support: WidgetSupport;
  windowsBuild: number | null;
  /** A laptop or tablet. */
  hasBattery: boolean;
  /** False only when the app's folder is incomplete. */
  available: boolean;
  smoothVersion: string;
  running: boolean;
  /** Running beside the Windows taskbar. */
  trial: boolean;
  /** The transparency effects of Windows; without them nothing has glass. */
  transparency: boolean;
  taskbarHidden: boolean;
  startWithWindows: boolean;
  /** Tray icons pinned to the bar. */
  trayIcons: number;
  options: WidgetOptions | null;
  optionsError: string | null;
}
