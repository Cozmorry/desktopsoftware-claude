import type { WidgetOptions, WidgetStatus } from '../types/widgets';

// A made-up Smooth for the browser preview, which can't start programs.
// `&windows=10` shows the page as Windows 10 does.
const status: WidgetStatus = {
  support: new URLSearchParams(window.location.search).get('windows') === '10' ? 'windows10' : 'full',
  windowsBuild: new URLSearchParams(window.location.search).get('windows') === '10' ? 19045 : 26100,
  installed: false,
  version: null,
  offeredVersion: '0.5.0',
  downloadBytes: 3_563_520,
  running: false,
  trial: false,
  taskbarHidden: false,
  startWithWindows: false,
  options: {
    theme: 'auto', glass: 'live', accent: '', motion: 'springy', size: 'normal', edge: 'bottom', hide: 'never', iconSize: 26,
    allScreens: true, floatingPanels: false, magnify: true, islands: ['disk', 'memory', 'cpu', 'status', 'pill', 'apps', 'ai'],
    music: true, timer: true, stash: true, todo: true, notifications: true, calendar: true,
    replaceTaskbar: true, winKey: true, altTab: true, clipboardKey: true, clipboardHistory: true, updateChecks: true,
  },
  optionsError: null,
};

export async function mockWidgets(command: string, args?: Record<string, unknown>): Promise<unknown> {
  if (command !== 'widgets_status') await new Promise((resolve) => window.setTimeout(resolve, 700));
  switch (command) {
    case 'widgets_start':
      status.running = true;
      status.trial = args?.trial === true;
      if (!status.trial) Object.assign(status, { installed: true, version: '0.5.0', taskbarHidden: true });
      break;
    case 'widgets_stop':
      Object.assign(status, { running: false, trial: false, taskbarHidden: false });
      break;
    case 'widgets_configure':
      status.options = { ...status.options, ...(args?.patch as Partial<WidgetOptions>) } as WidgetOptions;
      break;
    case 'widgets_autostart':
      status.startWithWindows = args?.enabled === true;
      break;
    case 'widgets_uninstall':
      Object.assign(status, { installed: false, version: null, running: false, taskbarHidden: false, startWithWindows: false });
      break;
  }
  return { ...status };
}
