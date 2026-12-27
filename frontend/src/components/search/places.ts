import type { ViewId } from '../../types/models';
import { GLASS_APPS, ISLANDS, PANELS } from '../widgets/catalog';

/** One option on a page. The search opens the page and points at the text that reads like `title`. */
export interface Place {
  title: string;
  view: ViewId;
  /** Other words people may look for. */
  words?: string;
}

const on = (view: ViewId, places: [title: string, words?: string][]): Place[] =>
  places.map(([title, words]) => ({ title, view, ...(words ? { words } : {}) }));

/** Options of Driver Booster. */
const DRIVERS: Place[] = [
  ...on('driverScan', [
    ['This PC', 'hardware overview processor graphics card motherboard scan update outdated missing driver'],
  ]),
  ...on('driverTools', [
    ['Fix no sound', 'audio speaker headphones muted driver'],
    ['Fix network failure', 'internet wifi ethernet dns winsock tcp ip reset'],
    ['Fix device errors', 'problem code unknown device restart'],
    ['Fix bad resolution', 'display monitor screen graphics blurry'],
    ['Clean invalid device data', 'ghost disconnected old devices remove'],
    ['Scan for hardware changes', 'new device usb detect rescan'],
    ['System information', 'export report devices drivers text'],
  ]),
  ...on('driverScan', [['Newer at the maker', 'nvidia geforce amd radeon intel graphics chipset wifi newest driver']]),
  ...on('programs', [
    ['Mouse, keyboard and controller', 'logitech g hub razer synapse corsair icue steelseries redragon atk mchose gamesir 8bitdo software'],
    ['Programs', 'winget update all apps outdated newest version'],
  ]),
  ...on('driverBackup', [['Backups', 'export save restore third-party drivers']]),
  ...on('driverHistory', [['History', 'roll back undo previous driver update']]),
];

/** What Game components can install; the names are those of `core-drivers`. */
export const COMPONENTS: Place[] = on('driverComponents', [
  ['DirectX End-User Runtime', 'd3dx9 d3dcompiler xinput dll missing game'],
  ['Visual C++ 2015-2022 (x64)', 'vcruntime140 msvcp140 dll missing redistributable game'],
  ['Visual C++ 2013 (x64)', 'msvcr120 redistributable'],
  ['Visual C++ 2012 (x64)', 'msvcr110 redistributable'],
  ['Visual C++ 2010 (x64)', 'msvcr100 redistributable'],
  ['Visual C++ 2008 (x64)', 'msvcr90 redistributable'],
  ['Visual C++ 2005 (x64)', 'msvcr80 redistributable'],
  ['.NET Desktop Runtime 8', 'dotnet framework'],
  ['.NET Desktop Runtime 9', 'dotnet framework'],
  ['XNA Framework 4.0', 'indie games terraria'],
  ['OpenAL', 'sound games openal32'],
  ['NVIDIA PhysX', 'physics games'],
  ['Vulkan Runtime', 'graphics games'],
]);

/** Options of the widgets. */
const WIDGETS: Place[] = [
  ...on('widgets', [
    ['Taskbar missing?', 'bring back restore windows taskbar gone hidden'],
  ]),
  ...on('widgetLook', [
    ['Shadow', 'dark depth edge soft off'],
    ['Strength of the shadow', 'dark depth percent slider'],
    ['Notification island', 'top toast banner message dynamic monitor speed size'],
    ['Start with Windows', 'autostart sign in boot restart come back'],
    ['Text on the glass', 'readable contrast font clear easy to read'],
    ['Theme', 'dark light mode colours'],
    ['Accent', 'colour wallpaper highlight'],
    ['Glass', 'blur transparent live wallpaper solid'],
    ['Windows with glass', 'transparent blur explorer background acrylic mica'],
    ['Windows apps', 'glass paint snipping tool photos store clock camera edge transparent blur background'],
    ['Springy opening', 'animation window explorer'],
    ['What shines through', 'glass wallpaper live blur lag smooth performance windows'],
    ['Size of everything', 'small large scale zoom'],
    ['Movement', 'animation springy calm'],
  ]),
  ...GLASS_APPS.map(({ id, label, hint }): Place => ({ title: label, view: 'widgetLook', words: `glass blur transparent background ${id === 'others' ? 'which apps programs list running closed exclude' : ''} ${hint ?? ''}` })),
  ...on('widgetBar', [
    ['Screens', 'monitor display second multiple choose where bar appears taskbar'],
    ['Place on the screen', 'top bottom position edge'],
    ['Glass behind the whole bar', 'taskbar background blur maximised fullscreen always window open'],
    ['Strength of that glass', 'bar taskbar background blur opacity transparency'],
    ['Start opens', 'start menu position left middle right centre apps pill'],
    ['Hide by itself', 'autohide auto-hide taskbar'],
    ['Keep the apps in the middle', 'centre center align taskbar icons'],
    ['Show new tray icons by themselves', 'automatic auto pin background systray notification area'],
    ['Make room for all widgets', 'overlap overlapping full fit shrink smaller space too many'],
    ['App icons', 'size bigger smaller'],
    ['Icons grow under the pointer', 'magnify zoom dock mac hover'],
    ['Floating panels', 'move bar popover'],
  ]),
  ...ISLANDS.map(({ label, hint }): Place => ({ title: label, view: 'widgetBar', words: `bar island ${hint}` })),
  ...PANELS.map(({ label, hint }): Place => ({ title: label, view: 'widgetPanels', words: `home panel ${hint}` })),
  ...on('widgetKeys', [
    ['Windows taskbar', 'replace hide original'],
    ['Windows key', 'start menu win shortcut'],
    ['Alt + Tab', 'switcher window shortcut'],
    ['Win + V', 'clipboard history shortcut'],
    ['Remember what you copy', 'clipboard history privacy'],
    ['Weather, calendars and GitHub activity', 'internet privacy network'],
    ['Keys to know', 'shortcuts hotkeys keyboard'],
  ]),
  // Only on the page with all of them, which shows what was found with its own search.
  ...on('widgetAll', [
    ['Language', 'translation german french spanish'],
    ['What to call you', 'name greeting'],
    ['Clock', '24 hour 12 hour am pm time'],
    ['Week starts on Monday', 'calendar sunday'],
    ['Step aside for games', 'fullscreen gaming hide bar'],
    ['Tint', 'transparency opacity clear glass strength'],
    ['Typeface', 'font text'],
    ['Speed', 'animation fast slow'],
    ['Scroll long titles', 'marquee song'],
    ['Colour from the album cover', 'music'],
    ['Keep space for the bar', 'maximised windows reserve'],
    ['Open apps', 'monitor each screen'],
    ['Middle-click to close an app', 'mouse'],
    ['Show names while pointing', 'tooltip label'],
    ['On the disk island', 'free space activity'],
    ['Length of a focus session', 'timer pomodoro minutes'],
    ['Search the web with', 'google bing duckduckgo brave engine'],
    ['Find files', 'index search'],
    ['Show recent files', 'start'],
    ['Show all apps', 'start list'],
    ['Do not disturb', 'quiet silent notifications'],
    ['Show in the pill', 'notifications banner'],
    ['For how long', 'notification seconds'],
    ['Offer login codes', 'otp 2fa verification'],
    ['Screenshots', 'pill drag'],
    ['Volume keys', 'sound media bubble'],
    ['Claude', 'ai limits'],
    ['Codex', 'ai limits'],
    ['Tell me about my limits', 'ai warning'],
    ['Town', 'weather city location'],
    ['Units', 'celsius fahrenheit temperature weather'],
    ['Calendars', 'google outlook apple ics events'],
    ['GitHub', 'contributions activity user'],
  ]),
];

/** Options of the app itself. */
const SETTINGS: Place[] = on('settings', [
  ['Color mode', 'dark light theme appearance'],
  ['Window backdrop', 'acrylic mica glass transparent'],
  ['Glass intensity', 'transparency cards blur'],
  ['Motion', 'animations reduce'],
  ['Accent theme', 'colour green blue violet'],
  ['Network unit', 'bits bytes mbps speed'],
  ['Metrics interval', 'refresh rate sampler update speed'],
  ['Start minimized', 'tray quiet launch'],
  ['Close to tray', 'background exit quit'],
  ['Start with Windows', 'autostart sign in boot launch'],
  ['Desktop notifications', 'toast alerts'],
  ['Elevation', 'administrator admin uac'],
  ['Always start as administrator', 'admin uac elevated'],
  ['Credits', 'fursonek smooth raphire thanks license'],
]);

export const PLACES: Place[] = [...DRIVERS, ...COMPONENTS, ...WIDGETS, ...SETTINGS];
