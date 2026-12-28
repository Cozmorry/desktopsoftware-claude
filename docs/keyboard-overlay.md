# Keyboard overlay

**Utility > Monitor > Keyboard** draws the keys you choose and the mouse on top
of games and apps, lighting up as you press them. It is off until you switch it
on, and it can also be switched from the overlay controls (Alt+W).

## Using it

- **Keys**: click keys on the drawing of a full keyboard to add or remove them,
  take a preset (*Left half*, *WASD*, *Arrows*, *Numpad*, *Whole keyboard*) or
  use **Press a key to add it** (it listens in the app window only). Keys keep
  their real places; empty rows, columns and gaps are closed up. The letters are
  those of your keyboard layout.
- **Mouse**: left and right button, the wheel (press, and a short mark when you
  scroll) and the side buttons, mouse buttons 4 and 5.
- **Style**: size, glass or outline, opacity, the colour of a pressed key,
  symbols or names on keys such as Shift and Tab, and the position (drag it in
  the preview, or use the arrow keys there).

## Privacy

The overlay shows what you type to everyone who sees your screen or stream.
Switch it off before you type a password.

Only the state of the keys that are shown leaves the input thread. It goes to
the overlay window, and to the app window while the Keyboard page is open.
Other keys are dropped the moment they are read. Nothing is logged, stored,
counted, sent anywhere, put into telemetry or written to the audit log. The one
thing saved is your choice of keys and style (`keyboard-overlay.json`).

## Limits

- Exclusive fullscreen games draw over every other window, including this one.
- Windows shows no keys to apps on the lock screen or on UAC prompts.
- Keys pressed in a program that runs as administrator are only seen if this app
  runs as administrator, too.
- Side buttons that the mouse maker's software turns into keys or shortcuts
  show as those keys, not as buttons 4 and 5.
- It is drawn on the primary monitor.

## How it works

- The keys are drawn by the performance overlay's click-through window
  (`index.html#overlay`), which shows either or both. No second web view.
- Input is read with **Raw Input** (`RIDEV_INPUTSINK`) on a message-only window,
  on a thread of its own (`crates/app/src/keyboard`). There is no keyboard or
  mouse hook and nothing is injected. The thread exists only while the overlay
  is on or the Keyboard page can be seen, and only if a key or the mouse is
  shown. The mouse is subscribed only when it is shown.
- A gaming mouse can report 8000 times a second. The thread waits 8 ms after
  waking and takes everything at once with `GetRawInputBuffer`, so it wakes at
  most about 125 times a second and sends at most one event per 8 ms, and only
  when a shown key changed. Key repeat sends nothing.
- Raw Input registrations are per process. The window library (tao) registers
  mice and keyboards for "device events", which the app does not use; typing and
  clicking in the app's windows do not depend on it. The thread takes the
  registration over and restores it when it stops.
- While a shown key is held, the thread checks once a second that Windows still
  says it is down, so a key released on a locked session or in another desktop
  does not stay lit.
- A key stays lit for at least 70 ms, so a quick tap is seen.
