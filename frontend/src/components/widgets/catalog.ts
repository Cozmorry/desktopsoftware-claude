import {
  AppWindow,
  Bell,
  Bot,
  CalendarDays,
  CloudSun,
  Cpu,
  GitBranch,
  HardDrive,
  Image,
  Inbox,
  ListTodo,
  MemoryStick,
  Music,
  Network,
  Pin,
  RectangleEllipsis,
  Smartphone,
  Timer,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WidgetOptions, WidgetStatus } from '../../types/widgets';

export interface IslandInfo {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Always on the bar; it can only be moved. */
  fixed?: boolean;
}

/** Everything that can be on the bar. */
export const ISLANDS: IslandInfo[] = [
  { id: 'status', label: 'Date and weather', hint: 'Also opens quick settings', icon: CloudSun, fixed: true },
  { id: 'pill', label: 'Pill', hint: 'Music, timer, notifications; opens the home panel', icon: RectangleEllipsis, fixed: true },
  { id: 'apps', label: 'Apps', hint: 'Start, pinned and open apps', icon: AppWindow, fixed: true },
  { id: 'memory', label: 'Memory', hint: 'How much RAM is in use', icon: MemoryStick },
  { id: 'cpu', label: 'Processor', hint: 'Load, with a small graph', icon: Cpu },
  { id: 'disk', label: 'Disks', hint: 'Free space', icon: HardDrive },
  { id: 'network', label: 'Network', hint: 'Download and upload speed', icon: Network },
  { id: 'ai', label: 'AI limits', hint: 'What is left of your Claude or Codex plan', icon: Bot },
  { id: 'github', label: 'GitHub activity', hint: 'Needs your user name in the widget settings', icon: GitBranch },
  { id: 'screen-time', label: 'Screen time', hint: 'Time spent in apps today', icon: Smartphone },
  { id: 'wallpaper', label: 'Wallpaper', hint: 'Change it from the bar', icon: Image },
  { id: 'tray', label: 'Tray icons', hint: 'Background apps you pin in quick settings', icon: Pin },
];

export type PanelKey = 'music' | 'timer' | 'stash' | 'todo' | 'notifications' | 'calendar';

/** Parts of the home panel, which opens from the pill. */
export const PANELS: { key: PanelKey; label: string; hint: string; icon: LucideIcon }[] = [
  { key: 'music', label: 'Music', hint: 'What is playing, with controls', icon: Music },
  { key: 'timer', label: 'Timer and focus', hint: 'Quick timers and a 25-minute focus session', icon: Timer },
  { key: 'stash', label: 'Stash', hint: 'Things you copied or dropped on the pill', icon: Inbox },
  { key: 'todo', label: 'To-do', hint: 'A short list of your own', icon: ListTodo },
  { key: 'notifications', label: 'Notifications', hint: 'What your apps told you', icon: Bell },
  { key: 'calendar', label: 'Calendar', hint: 'The week and your events', icon: CalendarDays },
];

/** The widgets by the name Smooth paints them under. */
export function partsFor(battery: boolean): { view: string; name: string; what: string }[] {
  return [
    { view: 'home', name: 'Home panel', what: 'Opens from the pill: music, timer, copied things, to-do list, notifications and calendar.' },
    { view: 'start', name: 'Start and search', what: 'Apps, files, settings, sums and the web, on the Windows key.' },
    {
      view: 'quick', name: 'Quick settings',
      what: battery ? 'Wi-Fi, Bluetooth, sound, brightness, battery and power saving.' : 'Network, Bluetooth, sound, power plan and the brightness of your monitor.',
    },
    { view: 'clips', name: 'Clipboard', what: 'Texts, links, colours and pictures you copied, on Win + V.' },
    { view: 'weather', name: 'Weather', what: 'Now, the next hours and the week, once you set your town.' },
    { view: 'sound', name: 'Sound', what: 'Where it plays, and a volume for each app.' },
    { view: 'widget-cpu', name: 'Processor', what: 'Load over time and the apps behind it.' },
    { view: 'widget-memory', name: 'Memory', what: 'What uses your RAM.' },
    { view: 'widget-disk', name: 'Disks', what: 'Free space on every drive.' },
  ];
}

export function islandInfo(id: string): IslandInfo {
  return ISLANDS.find((island) => island.id === id) ?? { id, label: id, hint: 'Added by a newer version', icon: RectangleEllipsis };
}

/** Puts an island on the bar next to the others, or takes it off. */
export function toggleIsland(order: string[], id: string): string[] {
  return order.includes(id) ? order.filter((item) => item !== id) : [id, ...order];
}

/** Moves the item at `index` by `step` places, staying inside the list. */
export function moveIsland(order: string[], index: number, step: -1 | 1): string[] {
  const target = index + step;
  if (target < 0 || target >= order.length) return order;
  const next = [...order];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(target, 0, item);
  return next;
}

/** "3 changes" for the apply bar. */
export function countChanges(draft: Partial<WidgetOptions>): string {
  const count = Object.keys(draft).length;
  return `${count} change${count === 1 ? '' : 's'}`;
}

/** What to say about this version of Windows, or null when all is well. */
export function supportWarning(status: Pick<WidgetStatus, 'support'>): string | null {
  switch (status.support) {
    case 'full':
      return null;
    case 'windows10':
      return 'The widgets are made for Windows 11. On Windows 10 they start, but the glass is a still picture of your wallpaper, and their authors don’t support it. Try them first.';
    case 'arm':
      return 'The widgets have never been tested on Windows for ARM. Try them first.';
    case 'none':
      return 'The widgets can’t run on this version of Windows.';
  }
}
