// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Keyboard overlay: the chosen keys and the mouse on top of games and apps,
//! lighting up as they are pressed. It is drawn by the performance overlay's
//! click-through window (`index.html#overlay`), which shows either or both.
//!
//! Privacy: it is off by default, because it shows what somebody types. Only
//! the state of the keys that are shown leaves the input thread, and it goes
//! to the overlay window (and to the app's window while the Keyboard page is
//! open) and nowhere else. Nothing is logged, stored, counted, put into
//! telemetry or written to the audit log.

#[cfg(windows)]
mod input;
mod parse;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::overlay::{self, HUD_LABEL};

pub const SETTINGS_EVENT: &str = "keyboard://settings";
pub const INPUT_EVENT: &str = "keyboard://input";

const SIZES: &[&str] = &["small", "standard", "large"];
const STYLES: &[&str] = &["glass", "outline"];
const COLORS: &[&str] = &["accent", "white", "green", "cyan", "yellow"];
const LEGENDS: &[&str] = &["symbols", "names"];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct KeyboardSettings {
    /// Whether the keys are on the screen.
    pub enabled: bool,
    /// Scan codes of the keys shown (see `parse::KEYS`).
    pub keys: Vec<u16>,
    pub mouse: bool,
    /// Mouse buttons 4 and 5.
    pub side_buttons: bool,
    pub wheel: bool,
    /// Position as a percentage of the screen (0 = left/top).
    pub x: u8,
    pub y: u8,
    pub size: String,
    /// Opacity of the glass, 0-100.
    pub opacity: u8,
    pub style: String,
    /// Colour of a pressed key.
    pub pressed_color: String,
    /// Symbols or names on keys such as Shift and Tab.
    pub legends: String,
}

impl Default for KeyboardSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            // The left half: Esc 1-5, Tab Q-T, Caps A-G, Shift Z-B, Ctrl, Alt, Space.
            keys: vec![
                0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x0F, 0x10, 0x11, 0x12, 0x13, 0x14, 0x3A, 0x1E,
                0x1F, 0x20, 0x21, 0x22, 0x2A, 0x2C, 0x2D, 0x2E, 0x2F, 0x30, 0x1D, 0x38, 0x39,
            ],
            mouse: true,
            side_buttons: true,
            wheel: true,
            x: 2,
            y: 96,
            size: "standard".to_owned(),
            opacity: 55,
            style: "glass".to_owned(),
            pressed_color: "accent".to_owned(),
            legends: "symbols".to_owned(),
        }
    }
}

impl KeyboardSettings {
    /// Rejects anything the UI could never send.
    pub fn validate(&self) -> Result<(), String> {
        let check = |field: &str, value: &str, allowed: &[&str]| {
            if allowed.contains(&value) {
                Ok(())
            } else {
                Err(format!("invalid {field}: {value}"))
            }
        };
        check("size", &self.size, SIZES)?;
        check("style", &self.style, STYLES)?;
        check("pressed colour", &self.pressed_color, COLORS)?;
        check("key legends", &self.legends, LEGENDS)?;
        for (at, code) in self.keys.iter().enumerate() {
            if !parse::KEYS.contains(code) {
                return Err(format!("unknown key: {code}"));
            }
            if self.keys[..at].contains(code) {
                return Err(format!("key listed twice: {code}"));
            }
        }
        if self.x > 100 || self.y > 100 || self.opacity > 100 {
            return Err("position and opacity are percentages".to_owned());
        }
        Ok(())
    }

    /// The keys and buttons that are drawn, and so the only ones listened for.
    pub fn shown(&self) -> Vec<u16> {
        let mut shown = self.keys.clone();
        if self.mouse {
            shown.extend([parse::MOUSE_LEFT, parse::MOUSE_RIGHT]);
            if self.wheel {
                shown.extend([parse::MOUSE_MIDDLE, parse::WHEEL_UP, parse::WHEEL_DOWN]);
            }
            if self.side_buttons {
                shown.extend([parse::MOUSE_X1, parse::MOUSE_X2]);
            }
        }
        shown
    }
}

/// Who is told about key presses.
#[derive(Default)]
struct Sinks {
    /// The overlay window: the keys are switched on.
    hud: AtomicBool,
    /// The app's window: the Keyboard page is open and can be seen.
    page: AtomicBool,
}

impl Sinks {
    fn send(&self, app: &AppHandle, input: &parse::Input) {
        if self.hud.load(Ordering::Relaxed) {
            let _ = app.emit_to(HUD_LABEL, INPUT_EVENT, input);
        }
        if self.page.load(Ordering::Relaxed) {
            let _ = app.emit_to("main", INPUT_EVENT, input);
        }
    }
}

#[derive(Default)]
struct Running {
    shown: Vec<u16>,
    #[cfg(windows)]
    listener: Option<input::Listener>,
}

/// Keyboard overlay settings (`keyboard-overlay.json` in the data folder) and
/// the listening thread, which exists only while somebody is looking.
pub struct KeyboardStore {
    path: PathBuf,
    current: Mutex<KeyboardSettings>,
    sinks: Arc<Sinks>,
    running: Mutex<Running>,
}

impl KeyboardStore {
    pub fn load(data_dir: &std::path::Path) -> Self {
        let path = data_dir.join("keyboard-overlay.json");
        let current: KeyboardSettings = crate::store::read_settings(&path);
        let current = match current.validate() {
            Ok(()) => current,
            Err(_) => KeyboardSettings::default(),
        };
        Self {
            path,
            current: Mutex::new(current),
            sinks: Arc::default(),
            running: Mutex::default(),
        }
    }

    pub fn get(&self) -> KeyboardSettings {
        self.current.lock().unwrap().clone()
    }

    fn set(&self, settings: KeyboardSettings) -> Result<(), String> {
        settings.validate()?;
        crate::store::write(&self.path, &settings).map_err(|error| error.to_string())?;
        *self.current.lock().unwrap() = settings;
        Ok(())
    }

    /// Starts, restarts or stops the thread to match what is wanted.
    pub fn sync(&self, app: &AppHandle) {
        let mut running = self.running.lock().unwrap();
        let settings = self.get();
        let page = self.sinks.page.load(Ordering::Relaxed);
        self.sinks.hud.store(settings.enabled, Ordering::Relaxed);
        let shown = if settings.enabled || page {
            settings.shown()
        } else {
            Vec::new()
        };
        if shown == running.shown {
            return;
        }
        #[cfg(windows)]
        {
            // The old thread gives its registration back before the new one.
            running.listener = None;
            // Nothing held carries over.
            self.sinks.send(app, &parse::Input::default());
            if !shown.is_empty() {
                let (handle, sinks) = (app.clone(), self.sinks.clone());
                running.listener =
                    input::Listener::start(shown.clone(), move |input| sinks.send(&handle, &input));
                if running.listener.is_none() {
                    tracing::warn!("the keyboard overlay could not listen for input");
                }
            }
        }
        running.shown = shown;
    }
}

/// Current keyboard overlay settings.
#[tauri::command]
pub fn keyboard_get(store: tauri::State<'_, KeyboardStore>) -> KeyboardSettings {
    store.get()
}

/// Saves settings and applies them. Async: it may open the overlay window,
/// which deadlocks from a synchronous command (see overlay.rs).
#[tauri::command]
pub async fn keyboard_set(
    app: AppHandle,
    store: tauri::State<'_, KeyboardStore>,
    settings: KeyboardSettings,
) -> Result<KeyboardSettings, String> {
    store.set(settings.clone())?;
    overlay::sync_hud(&app);
    store.sync(&app);
    let _ = app.emit(SETTINGS_EVENT, &settings);
    Ok(settings)
}

/// The Keyboard page says whether it can be seen, so its preview lights up.
#[tauri::command]
pub fn keyboard_watch(app: AppHandle, store: tauri::State<'_, KeyboardStore>, active: bool) {
    store.sinks.page.store(active, Ordering::Relaxed);
    store.sync(&app);
}

/// The letters of the user's keyboard layout, by scan code.
#[tauri::command]
pub fn keyboard_labels() -> HashMap<u16, String> {
    #[cfg(windows)]
    {
        parse::KEYS
            .iter()
            .filter_map(|code| input::key_letter(*code).map(|letter| (*code, letter)))
            .collect()
    }
    #[cfg(not(windows))]
    {
        HashMap::new()
    }
}

/// Whether the keys are switched on, for the overlay window to stay open.
pub fn is_on(app: &AppHandle) -> bool {
    app.try_state::<KeyboardStore>()
        .is_some_and(|store| store.get().enabled)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn off_by_default_and_the_left_half_with_a_mouse() {
        let settings = KeyboardSettings::default();
        assert!(!settings.enabled);
        assert!(settings.validate().is_ok());
        assert_eq!(settings.keys.len(), 27);
        let shown = settings.shown();
        assert!(shown.contains(&parse::MOUSE_X1) && shown.contains(&parse::MOUSE_X2));
    }

    #[test]
    fn bad_values_are_rejected() {
        let bad = [
            KeyboardSettings {
                keys: vec![0x999],
                ..Default::default()
            },
            KeyboardSettings {
                keys: vec![0x11, 0x11],
                ..Default::default()
            },
            KeyboardSettings {
                size: "huge".to_owned(),
                ..Default::default()
            },
            KeyboardSettings {
                x: 101,
                ..Default::default()
            },
            KeyboardSettings {
                pressed_color: "red".to_owned(),
                ..Default::default()
            },
        ];
        assert!(bad.iter().all(|settings| settings.validate().is_err()));
    }

    #[test]
    fn only_what_is_drawn_is_listened_for() {
        let mut settings = KeyboardSettings {
            keys: vec![0x11],
            mouse: false,
            ..Default::default()
        };
        assert_eq!(settings.shown(), [0x11]);
        settings.mouse = true;
        settings.side_buttons = false;
        settings.wheel = false;
        assert_eq!(
            settings.shown(),
            [0x11, parse::MOUSE_LEFT, parse::MOUSE_RIGHT]
        );
    }

    #[test]
    fn an_older_or_partial_file_gets_the_defaults() {
        let settings: KeyboardSettings = serde_json::from_str(r#"{"enabled":true}"#).unwrap();
        assert!(settings.enabled && settings.mouse);
        assert_eq!(settings.keys, KeyboardSettings::default().keys);
    }
}
