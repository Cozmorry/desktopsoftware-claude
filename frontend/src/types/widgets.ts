// Mirrors core_widgets in Rust (options.rs FIELDS and desktop.rs Status).

export type WidgetSupport = 'full' | 'windows10' | 'arm' | 'none';

export interface WidgetOptions {
  theme: 'auto' | 'dark' | 'light';
  glass: 'live' | 'wallpaper' | 'solid';
  /** `#rrggbb`, `windows`, or empty for the colours of the wallpaper. */
  accent: string;
  /** Glass behind the windows of File Explorer. Windows 11 only. */
  explorerGlass: boolean;
  /** New File Explorer windows come up with a spring. Only with the glass. */
  explorerMotion: boolean;
  motion: 'springy' | 'calm';
  size: 'small' | 'normal' | 'large' | 'larger';
  edge: 'bottom' | 'top';
  /** Where Start opens: above the apps, out of the clock pill, or at a place on the screen. */
  startAt: 'apps' | 'pill' | 'left' | 'middle' | 'right';
  hide: 'never' | 'covered' | 'always';
  iconSize: number;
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
  taskbarHidden: boolean;
  startWithWindows: boolean;
  options: WidgetOptions | null;
  optionsError: string | null;
}
