# Widgets

The third section of the app, next to Utility and Driver Booster: a floating
glass bar, home panel, Start and search, quick settings, clipboard list and
window switcher in place of the Windows ones.

## Where they come from

The widgets are [Smooth](https://github.com/fursonek/smooth), an open-source
desktop shell written in Rust by its own authors. It is licensed under the
GPL-3.0, while this app is Apache-2.0. Copying Smooth's code into the app would
put the whole app under the GPL, so it is not copied: the app downloads the
official program from its GitHub release and controls it from the outside,
through its documented command line and settings file. Only the pages that
control it are ours.

The widgets shown in those pages are the real ones too. After the download the
app asks Smooth to paint them (`--render layers`, which opens no window) in the
chosen theme and accent, and lays the pictures out on your wallpaper
(`preview.rs`, `frontend/src/components/widgets/rendering.ts`). The names,
events and numbers in them are sample data that comes with Smooth. Before the
download a simple drawing stands in.

## Windows versions

| Windows | Works | Notes |
|---|---|---|
| 11 (x64) | Yes | What Smooth is made for. Its authors have tested it mainly on build 26300 |
| 10 (x64) | Partly | It starts, but the glass is a still picture of the wallpaper instead of live blur. Not supported by its authors; the app says so and suggests a trial |
| on ARM | Unknown | Never tried by its authors; the app says so |

## Laptops and desktop PCs

The app asks Windows whether there is a battery, by the same rule as Smooth.
On a laptop or tablet the bar and quick settings show the charge, the time left
and power saving. On a desktop PC the battery is left out, in the widgets and in
their preview. The Power tile in quick settings stays on both: it switches the
Windows power plan, and Smooth has no setting to hide it.

## What each button does

| Button | Effect |
|---|---|
| Show the real widgets | Downloads Smooth and paints the preview with it. Nothing else runs |
| Try first | Downloads Smooth and runs it with `--try`: beside the taskbar, no keys taken, nothing installed |
| Turn on | After a confirmation, runs `--install`: a copy in `%LOCALAPPDATA%\Programs\Smooth`, a Start menu shortcut and an entry in Installed apps. It hides the taskbar and takes the Windows key, Alt+Tab, Win+A, Win+B and Win+V |
| Turn off, Bring it back | `--quit`. If the taskbar is still hidden a few seconds later, `--restore` |
| Apply | Changes only the chosen values in `%LOCALAPPDATA%\Smooth\config.toml`; comments and other settings stay. The file as it was before the first change is kept as `config.before-utility.toml`. Smooth reads the file when it starts, so it restarts |
| Start with Windows | The same Run entry that Smooth's own setting uses. Turning it off only marks the entry disabled, as Task Manager does |
| Uninstall | Opens Smooth's own uninstaller, which asks first and offers to keep your notes and lists |

## Safety

- **The taskbar comes back.** Smooth notes the taskbar's state before it hides
  it, and a second small process of Smooth restores it when the first one ends
  or crashes. The app checks after every stop and has its own button for it.
- **Verified download.** Smooth's files are not signed. The version and its
  SHA-256 are therefore fixed in `crates/core-widgets/src/release.rs`, and a
  file that differs is discarded. The downloaded copy is checked again before
  each use.
- **Never as administrator.** Smooth's program file lies in a folder that any
  program of the user can change. Started by the elevated app it would inherit
  administrator rights, which would be a way around UAC. The app therefore
  creates it as a child of Explorer (`core-system/src/user_process.rs`), and
  closes it again if it turns out to be elevated anyway.
- **Audit log.** Starting, stopping, changing and uninstalling are recorded.

## Privacy

Smooth has no account and no telemetry. It remembers what you copy in a folder
on the PC and asks GitHub for new versions a few times a day; both can be
switched off under Keys & privacy. Weather, calendars and GitHub activity use
the network only once you set them up in Smooth's own settings.

After it is installed, Smooth updates itself when you agree to it in the pill.
Those later versions are checked by Smooth, not by this app.

## Moving to a newer version

Read the changes between the two versions, then update `VERSION`, `SIZE`,
`SHA256` and `URL` in `release.rs` together, compare the names and defaults in
`options.rs` with Smooth's `crates/core/src/config.rs`, and let the live test
run on CI (`crates/core-widgets/tests/smooth_live.rs`).
