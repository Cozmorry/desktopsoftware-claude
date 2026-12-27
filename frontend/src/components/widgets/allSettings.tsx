import { Bell, Bot, CloudSun, House, Keyboard, Palette, PanelBottom, Search, Settings2, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { WidgetOptions } from '../../types/widgets';
import { AccentPicker } from './AccentPicker';
import { GlassWindows } from './GlassWindows';
import { ScreenPicker } from './ScreenPicker';
import { Islands } from './WidgetBarPage';
import { cleanCalendar, cleanGithub, cleanPath, PANELS } from './catalog';
import { BarGlassStrength, Choice, Language, ListControl, ShadowStrength, SliderControl, TextControl, Toggle, TownControl } from './controls';
import type { ChoiceName } from './controls';
import { AUTOSTART_HINT, AutostartSwitch } from './rows';
import type { KeysOf } from './rows';

/** One setting. `wide` controls stand below their text. */
export interface Setting {
  title: string;
  hint?: string;
  /** Other words people may look for. */
  words?: string;
  wide?: boolean;
  /** Left out while it has no effect, or with `otherwise` shown without its control. */
  when?: (options: WidgetOptions) => boolean;
  /** What it takes for this to have an effect. */
  otherwise?: string;
  control: (options: WidgetOptions) => ReactNode;
}

export interface SettingGroup {
  title: string;
  settings: Setting[];
  /** A whole card of its own in place of rows, found by `words`. */
  block?: (options: WidgetOptions) => ReactNode;
  words?: string;
}

export interface SettingPage {
  id: string;
  label: string;
  icon: LucideIcon;
  groups: SettingGroup[];
}

type More = Pick<Setting, 'hint' | 'words' | 'when' | 'otherwise'>;

const toggle = (name: KeysOf<boolean>, title: string, more: More = {}): Setting => ({
  title, ...more, control: (options) => <Toggle options={options} name={name} label={title} />,
});

const choose = <K extends ChoiceName>(name: K, title: string, choices: [WidgetOptions[K] & (string | number), string][], more: More = {}): Setting => ({
  title, ...more,
  control: (options) => <Choice options={options} name={name} label={title} choices={choices.map(([value, label]) => ({ value, label }))} />,
});

const https = (text: string) => /^https:\/\/\S{5,}$/.test(text);

/** Everything the widgets can be told, by the pages of their own settings window. */
export const SETTING_PAGES: SettingPage[] = [
  {
    id: 'general', label: 'General', icon: Settings2,
    groups: [
      {
        title: 'Basics',
        settings: [
          { title: 'Language', words: 'translation locale', control: (options) => <Language value={options.language} /> },
          { title: 'What to call you', hint: 'Used when the pill greets you.', words: 'name greeting', control: (options) => <TextControl options={options} name="name" label="What to call you" placeholder="Name of your account" /> },
          choose('size', 'Size of everything', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']], { words: 'scale zoom' }),
          choose('clock', 'Clock', [['auto', 'Automatic'], ['h24', '24 h'], ['h12', '12 h']], { words: 'time am pm' }),
          toggle('weekStartsMonday', 'Week starts on Monday', { words: 'calendar sunday' }),
        ],
      },
      {
        title: 'Windows',
        settings: [
          { title: 'Start with Windows', hint: AUTOSTART_HINT, words: 'autostart sign in boot restart', control: () => <AutostartSwitch /> },
          toggle('replaceTaskbar', 'Replace the taskbar', { hint: 'The Windows taskbar hides while the widgets run, and comes back when they end.' }),
          toggle('stepAside', 'Step aside for games', { hint: 'Hides the bar in full-screen games.', words: 'fullscreen gaming' }),
        ],
      },
    ],
  },
  {
    id: 'look', label: 'Appearance', icon: Palette,
    groups: [
      {
        title: 'Glass',
        settings: [
          choose('theme', 'Theme', [['auto', 'Like Windows'], ['dark', 'Dark'], ['light', 'Light']], { words: 'mode colours' }),
          { title: 'Accent', words: 'colour', hint: 'Wallpaper picks a colour from your picture and follows it when it changes.', control: (options) => <AccentPicker value={options.accent} /> },
          choose('glass', 'Background', [['live', 'Live'], ['wallpaper', 'Wallpaper'], ['solid', 'Solid']], { hint: 'Live blurs what is behind; wallpaper costs less.', words: 'transparent blur glass' }),
          {
            title: 'Tint', hint: 'How strongly the glass is coloured, here and behind other windows. Less is clearer.', words: 'transparency opacity clear',
            control: (options) => <SliderControl options={options} name="tint" label="Tint" min={0.3} max={0.95} step={0.01} show={(tint) => `${Math.round(((tint - 0.3) / 0.65) * 100)} %`} />,
          },
          toggle('shadow', 'Shadow', { hint: 'Soft shadow around the bar and the panels.', words: 'depth dark edge' }),
          { title: 'Strength of the shadow', hint: 'From 0 to 150 %.', words: 'depth dark', control: (options) => <ShadowStrength options={options} /> },
          { title: 'Typeface', hint: 'Name of an installed font; empty for the one of Windows.', words: 'font text', control: (options) => <TextControl options={options} name="font" label="Typeface" placeholder="Segoe UI" /> },
        ],
      },
      { title: 'Windows with glass', settings: [], words: 'explorer apps programs paint snipping tool photos store windows transparent blur background discord browser menus right-click spring games', block: (options) => <GlassWindows options={options} /> },
      {
        title: 'Motion',
        settings: [
          choose('motion', 'Movement', [['springy', 'Springy'], ['calm', 'Calm']], { words: 'animation' }),
          choose('speed', 'Speed', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['snappy', 'Snappy']], { words: 'animation fast slow' }),
          toggle('scrollTitles', 'Scroll long titles', { words: 'marquee song' }),
          toggle('albumColour', 'Colour from the album cover', { words: 'music' }),
        ],
      },
    ],
  },
  {
    id: 'bar', label: 'Bar', icon: PanelBottom,
    groups: [
      {
        title: 'Background of the bar',
        settings: [
          choose('barGlass', 'Glass behind the whole bar', [['maximised', 'Maximised'], ['open', 'Window open'], ['always', 'Always'], ['never', 'Never']], { hint: 'Blurs what is behind the bar, from one side of the screen to the other.', words: 'background blur taskbar' }),
          {
            title: 'Strength of that glass', hint: 'Less lets more of the wallpaper through.', words: 'background blur opacity transparency',
            control: (options) => <BarGlassStrength options={options} />,
          },
        ],
      },
      {
        title: 'Position',
        settings: [
          choose('edge', 'Place on the screen', [['bottom', 'Bottom'], ['top', 'Top']]),
          toggle('appsInMiddle', 'Keep the apps in the middle', { hint: 'Always in the middle of the screen. When one side is full, the widgets at its end move to the other side.', words: 'centre center align balance' }),
          choose('startAt', 'Start opens', [['apps', 'Apps'], ['pill', 'Pill'], ['left', 'Left'], ['middle', 'Middle'], ['right', 'Right']], { words: 'start menu position' }),
          toggle('floatingPanels', 'Floating panels', { hint: 'Panels open above the bar, so nothing on it moves.' }),
          toggle('trayAuto', 'Show new tray icons by themselves', { hint: 'Those you switch off in quick settings stay off.', words: 'background automatic pin notification area systray' }),
          toggle('shrink', 'Make room for all widgets', { hint: 'Everything gets a little smaller when the bar is full.', words: 'overlap fit space shrink' }),
          choose('hide', 'Hide by itself', [['never', 'Never'], ['covered', 'When covered'], ['always', 'Always']], { hint: 'Touch the edge of the screen to bring it back.', words: 'autohide' }),
          toggle('reserveSpace', 'Keep space for the bar', { hint: 'Maximised windows end where it begins.', when: (options) => options.hide === 'never', otherwise: 'Only for a bar that never hides.' }),
          { title: 'Screens with the bar', hint: 'The other screens keep the Windows taskbar.', words: 'monitor display second every multiple taskbar', wide: true, control: (options) => <ScreenPicker options={options} /> },
          choose('appsOn', 'Open apps', [['everywhere', 'All'], ['main-and-own', 'All on main'], ['own', 'Only its own']], { hint: 'On the bar of each screen.', when: (options) => options.allScreens, otherwise: 'Only with the bar on every screen.' }),
        ],
      },
      { title: 'On the bar', settings: [], words: 'islands order disks memory processor network github screen time wallpaper tray show desktop task manager', block: (options) => <Islands options={options} /> },
      {
        title: 'Apps',
        settings: [
          { title: 'App icons', hint: 'From 16 to 32 pixels.', words: 'size', control: (options) => <SliderControl options={options} name="iconSize" label="Size of app icons" min={16} max={32} step={1} show={(size) => `${Math.round(size)} px`} /> },
          toggle('magnify', 'Icons grow under the pointer', { words: 'magnify dock' }),
          toggle('labels', 'Show names while pointing', { words: 'tooltip label' }),
          toggle('middleClickCloses', 'Middle-click to close an app', { hint: 'Closes all its windows instead of opening a new one.' }),
          choose('diskShows', 'On the disk island', [['free', 'Free space'], ['activity', 'Activity']]),
          { title: 'Hidden from the bar', hint: 'Remove one to show it again.', wide: true, when: (options) => options.hiddenApps.length > 0, control: (options) => <ListControl options={options} name="hiddenApps" label="Hidden apps" /> },
        ],
      },
    ],
  },
  {
    id: 'home', label: 'Home panel', icon: House,
    groups: [
      { title: 'What the pill opens', settings: PANELS.map(({ key, label, hint }) => toggle(key, label, { hint })) },
      { title: 'Focus', settings: [choose('focusMinutes', 'Length of a focus session', [[15, '15'], [25, '25'], [45, '45'], [60, '60'], [90, '90']], { hint: 'In minutes.', words: 'timer pomodoro' })] },
    ],
  },
  {
    id: 'search', label: 'Start and search', icon: Search,
    groups: [
      {
        title: 'Search',
        settings: [
          choose('searchEngine', 'Search the web with', [['google', 'Google'], ['duck-duck-go', 'DuckDuckGo'], ['bing', 'Bing'], ['brave', 'Brave']], { words: 'engine browser' }),
          toggle('findFiles', 'Find files', { hint: 'Uses the index Windows already keeps.' }),
        ],
      },
      {
        title: 'Start',
        settings: [
          toggle('recentFiles', 'Show recent files'),
          toggle('allApps', 'Show all apps', { hint: 'Without them only the pinned ones; search still finds everything.' }),
        ],
      },
    ],
  },
  {
    id: 'alerts', label: 'Notifications', icon: Bell,
    groups: [
      {
        title: 'Notification island',
        settings: [
          toggle('noteIsland', 'Notification island', { hint: 'Notifications glide in at the top of the screen instead of in the pill.', words: 'top dynamic toast banner' }),
          choose('noteIslandSize', 'Size of the island', [['auto', 'Auto'], ['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], { words: 'notification' }),
          choose('noteIslandOn', 'Show it on', [['main', 'Main screen'], ['active', 'Screen in use'], ['every', 'Every screen']], { words: 'notification monitor display' }),
          choose('noteIslandSpeed', 'How fast it moves', [['fast', 'Fast'], ['smooth', 'Smooth'], ['slow', 'Very smooth']], { hint: 'To see one, open the widgets’ own settings and press Send under Notifications.', words: 'notification animation speed test' }),
        ],
      },
      {
        title: 'In the pill',
        settings: [
          toggle('doNotDisturb', 'Do not disturb', { hint: 'New ones wait quietly in the home panel.', words: 'quiet silent' }),
          toggle('alertsInPill', 'Show in the pill'),
          choose('alertSeconds', 'For how long', [[4, '4 s'], [6, '6 s'], [10, '10 s'], [20, '20 s']]),
          toggle('loginCodes', 'Offer login codes', { hint: 'A code from a message is one click from the clipboard.', words: 'otp 2fa verification' }),
          toggle('screenshots', 'Screenshots', { hint: 'They wait in the pill for a moment, to be dragged where you need them.' }),
          choose('agents', 'Agents in T3 Code', [['off', 'Off'], ['needed', 'When needed'], ['all', 'Also when done']], { hint: 'Only if you use T3 Code.' }),
          { title: 'Muted programs', hint: 'Remove one to hear from it again.', wide: true, when: (options) => options.muted.length > 0, control: (options) => <ListControl options={options} name="muted" label="Muted programs" /> },
        ],
      },
    ],
  },
  {
    id: 'keys', label: 'Shortcuts', icon: Keyboard,
    groups: [
      {
        title: 'Taken over from Windows',
        settings: [
          toggle('winKey', 'Windows key', { hint: 'Start, and Win with 1 to 9, A, N, B and S.', words: 'win' }),
          toggle('altTab', 'Alt + Tab', { hint: 'Live window switcher; type to filter, Del closes.' }),
          toggle('volumeKeys', 'Volume keys', { hint: 'The pill shows the volume instead of the Windows bubble.', words: 'sound media' }),
          toggle('clipboardKey', 'Win + V', { hint: 'What you copied, with pictures and a search.', words: 'clipboard' }),
        ],
      },
    ],
  },
  {
    id: 'ai', label: 'AI limits', icon: Bot,
    groups: [
      {
        title: 'Where the numbers come from',
        settings: [
          toggle('aiClaude', 'Claude', { hint: 'Reads what the Claude app and Claude Code write down on this PC, never your account.' }),
          toggle('aiCodex', 'Codex', { hint: 'Reads what it writes down on this PC.' }),
          toggle('aiT3', 'T3 Code', { hint: 'It knows the limits of all accounts you use in it.' }),
          {
            title: 'Something else', hint: 'A JSON file or an https:// address with limits.', wide: true,
            control: (options) => <ListControl options={options} name="aiSources" label="Other sources" add={{ placeholder: 'C:\\…\\limits.json', valid: (text) => https(text) || text.endsWith('.json'), wrong: 'It has to be a .json file or start with https://', clean: cleanPath }} />,
          },
        ],
      },
      {
        title: 'What is shown',
        settings: [
          choose('aiDetail', 'How much to show', [['rings', 'Only rings'], ['numbers', 'Numbers'], ['names', 'Names too']], { hint: 'A click always shows everything.' }),
          choose('aiCount', 'Numbers and rings show', [['left', 'What is left'], ['used', 'What is used']]),
          choose('aiLimit', 'Which limit', [['fullest', 'The most used'], ['session', 'Session'], ['week', 'Week']]),
          toggle('aiWarn', 'Tell me about my limits', { hint: 'When one is nearly used up, and when it is back.' }),
        ],
      },
    ],
  },
  {
    id: 'feeds', label: 'Weather and accounts', icon: CloudSun,
    groups: [
      {
        title: 'Weather',
        settings: [
          { title: 'Town', hint: 'The weather comes from Open-Meteo once you choose one. What you type here is sent there to find it.', words: 'city location place', wide: true, control: (options) => <TownControl options={options} /> },
          choose('units', 'Units', [['celsius', '°C'], ['fahrenheit', '°F']], { words: 'temperature' }),
        ],
      },
      {
        title: 'Calendars and accounts',
        settings: [
          {
            title: 'Calendars', hint: 'The private .ics address from Google, Outlook or Apple.', words: 'events agenda', wide: true,
            control: (options) => <ListControl options={options} name="calendars" label="Calendars" add={{ placeholder: 'https://…', valid: https, wrong: 'The address has to start with https:// or webcal://', clean: cleanCalendar }} />,
          },
          { title: 'GitHub', hint: 'Shows the public contributions of this user.', control: (options) => <TextControl options={options} name="github" label="GitHub user" placeholder="User name" clean={cleanGithub} /> },
        ],
      },
    ],
  },
  {
    id: 'privacy', label: 'Privacy', icon: ShieldCheck,
    groups: [
      {
        title: 'What stays here',
        settings: [toggle('clipboardHistory', 'Remember what you copy', { hint: 'Kept in one folder on this PC and never sent anywhere. Passwords from password managers are always skipped.', words: 'clipboard history' })],
      },
    ],
  },
];

/** The words of a search, in small letters. */
export const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

const has = (words: string[], ...texts: (string | undefined)[]) => {
  const text = texts.join(' ').toLowerCase();
  return words.every((word) => text.includes(word));
};

/** What to show: one page, or for a search the matching settings of all of them. Empty groups are left out. */
export function visibleGroups(options: WidgetOptions, pageId: string, query: string): SettingGroup[] {
  const words = wordsOf(query);
  const pages = words.length > 0 ? SETTING_PAGES : SETTING_PAGES.filter((page) => page.id === pageId);
  return pages
    .flatMap((page) =>
      page.groups.map((group) => ({
        ...group,
        title: words.length > 0 && !group.block ? `${page.label}: ${group.title}` : group.title,
        settings: group.settings.filter((setting) => ((setting.when?.(options) ?? true) || setting.otherwise !== undefined) && has(words, page.label, group.title, setting.title, setting.hint, setting.words)),
        block: group.block && has(words, page.label, group.title, group.words) ? group.block : undefined,
      })),
    )
    .filter((group) => group.settings.length > 0 || group.block !== undefined)
    .map(({ block, ...group }) => (block ? { ...group, block } : group));
}
