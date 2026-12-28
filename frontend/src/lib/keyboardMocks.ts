import { KEY_BY_DOM, KEY_BY_SCAN } from '../keyboard/keys';
import { KEYBOARD_INPUT_EVENT, KEYBOARD_SETTINGS_EVENT, MOUSE, type KeyboardSettings } from '../keyboard/types';
import { mockEmit } from './events';

/**
 * Keyboard overlay for the browser preview (`?mockBridge=1`): while watched it
 * follows the browser's own key and mouse events, and presses keys by itself
 * when left alone.
 */
let settings: KeyboardSettings = {
  enabled: false,
  keys: [0x01, 2, 3, 4, 5, 6, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x3a, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x2a, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x1d, 0x38, 0x39],
  mouse: true,
  sideButtons: true,
  wheel: true,
  x: 2,
  y: 96,
  size: 'standard',
  opacity: 55,
  style: 'glass',
  pressedColor: 'accent',
  legends: 'symbols',
};

const BUTTONS = [MOUSE.left, MOUSE.middle, MOUSE.right, MOUSE.x1, MOUSE.x2];
/** Quiet this long, and the preview presses keys on its own. */
const IDLE_MS = 3000;

const held = new Set<number>();
let stop: (() => void) | undefined;

function emit(tapped: number[] = []) {
  mockEmit(KEYBOARD_INPUT_EVENT, { down: [...held], tapped });
}

function follow(): () => void {
  let used = 0;
  const change = (id: number | undefined, down: boolean) => {
    if (id === undefined || held.has(id) === down) return;
    used = Date.now();
    if (down) held.add(id);
    else held.delete(id);
    emit(down ? [id] : []);
  };
  const keydown = (event: KeyboardEvent) => change(KEY_BY_DOM.get(event.code)?.scan, true);
  const keyup = (event: KeyboardEvent) => change(KEY_BY_DOM.get(event.code)?.scan, false);
  const mousedown = (event: MouseEvent) => change(BUTTONS[event.button], true);
  const mouseup = (event: MouseEvent) => change(BUTTONS[event.button], false);
  const wheel = (event: WheelEvent) => {
    used = Date.now();
    emit([event.deltaY < 0 ? MOUSE.wheelUp : MOUSE.wheelDown]);
  };
  const events = { keydown, keyup, mousedown, mouseup, wheel } as unknown as Record<string, EventListener>;
  Object.entries(events).forEach(([name, handler]) => window.addEventListener(name, handler, true));
  let step = 0;
  const demo = window.setInterval(() => {
    if (Date.now() - used < IDLE_MS) return;
    step += 1;
    const keys = settings.keys.filter((code) => KEY_BY_SCAN.has(code));
    held.clear();
    const picked = [keys[(step * 7) % Math.max(1, keys.length)]].filter((code): code is number => code !== undefined);
    if (settings.mouse && step % 3 === 0) picked.push(step % 2 ? MOUSE.left : MOUSE.x2);
    picked.forEach((code) => held.add(code));
    emit(picked);
  }, 700);
  return () => {
    Object.entries(events).forEach(([name, handler]) => window.removeEventListener(name, handler, true));
    window.clearInterval(demo);
    held.clear();
  };
}

export function mockKeyboard(command: string, args?: Record<string, unknown>): unknown {
  switch (command) {
    case 'keyboard_set':
      settings = (args as { settings: KeyboardSettings }).settings;
      mockEmit(KEYBOARD_SETTINGS_EVENT, settings);
      return settings;
    case 'keyboard_watch':
      stop?.();
      stop = args?.active ? follow() : undefined;
      return null;
    case 'keyboard_labels':
      return {};
    default:
      return settings;
  }
}
