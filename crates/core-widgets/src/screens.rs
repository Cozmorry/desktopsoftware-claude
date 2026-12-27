// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The connected screens, for choosing which of them get the bar.
//!
//! A screen is known by its model and where it is plugged in, which the
//! widgets work out in the same way: its display number can change with every
//! start of Windows.

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Screen {
    /// `DISPLAY#ACR0B4D#5&2A8C&0&UID4352`, as in the settings file.
    pub key: String,
    /// The number Windows gives it.
    pub number: u32,
    /// `EK220Q H3`; empty for the screen of a laptop.
    pub name: String,
    pub primary: bool,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    /// Windows has a taskbar for it, whether it is to be seen now or not.
    pub taskbar: bool,
}

/// Cut out of `\\?\DISPLAY#ACR0B4D#5&2a8c&0&UID4352#{e6f0...}`.
fn key_of(path: &str) -> String {
    path.trim_start_matches(r"\\?\")
        .split("#{")
        .next()
        .unwrap_or(path)
        .to_uppercase()
}

/// Whether a text can be the key of a screen.
pub(crate) fn is_key(text: &str) -> bool {
    text.len() <= 300
        && text.starts_with("DISPLAY#")
        && text
            .chars()
            .all(|letter| letter.is_ascii_graphic() && !"\"'\\".contains(letter))
}

/// `\\.\DISPLAY2` is number 2.
fn number_of(device: &str) -> u32 {
    device
        .trim_start_matches(|letter: char| !letter.is_ascii_digit())
        .parse()
        .unwrap_or(0)
}

#[cfg(windows)]
mod imp {
    use super::{Screen, key_of, number_of};
    use windows_sys::Win32::Devices::Display::{
        DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME, DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME,
        DISPLAYCONFIG_DEVICE_INFO_HEADER, DISPLAYCONFIG_MODE_INFO, DISPLAYCONFIG_PATH_INFO,
        DISPLAYCONFIG_SOURCE_DEVICE_NAME, DISPLAYCONFIG_TARGET_DEVICE_NAME,
        DisplayConfigGetDeviceInfo, GetDisplayConfigBufferSizes, QDC_ONLY_ACTIVE_PATHS,
        QueryDisplayConfig,
    };
    use windows_sys::Win32::Foundation::{LPARAM, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITOR_DEFAULTTONEAREST, MONITORINFO,
        MONITORINFOEXW, MonitorFromWindow,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::FindWindowExW;
    use windows_sys::w;

    fn text(units: &[u16]) -> String {
        let end = units.iter().position(|unit| *unit == 0);
        String::from_utf16_lossy(&units[..end.unwrap_or(units.len())])
    }

    unsafe extern "system" fn note(monitor: HMONITOR, _: HDC, _: *mut RECT, list: LPARAM) -> i32 {
        // SAFETY: `list` is the vector `monitors` passes, alive during the call.
        unsafe { (*(list as *mut Vec<HMONITOR>)).push(monitor) };
        1
    }

    /// Handle, device name, rectangle and whether it is the main one.
    fn monitors() -> Vec<(HMONITOR, String, RECT, bool)> {
        let mut handles: Vec<HMONITOR> = Vec::new();
        // SAFETY: the callback only runs during this call.
        unsafe {
            EnumDisplayMonitors(
                std::ptr::null_mut(),
                std::ptr::null(),
                Some(note),
                &raw mut handles as LPARAM,
            );
        }
        handles
            .into_iter()
            .filter_map(|handle| {
                // SAFETY: plain data for which zeroes are valid.
                let mut info: MONITORINFOEXW = unsafe { std::mem::zeroed() };
                info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
                // SAFETY: the size says that it is the longer structure.
                let ok = unsafe { GetMonitorInfoW(handle, (&raw mut info).cast::<MONITORINFO>()) };
                (ok != 0).then(|| {
                    let main = info.monitorInfo.dwFlags & 1 != 0;
                    (
                        handle,
                        text(&info.szDevice),
                        info.monitorInfo.rcMonitor,
                        main,
                    )
                })
            })
            .collect()
    }

    /// Device name, key and model of each screen in use.
    fn names() -> Vec<(String, String, String)> {
        let (mut path_count, mut mode_count) = (0, 0);
        // SAFETY: the buffers have the sizes Windows asked for, and all
        // structures are plain data for which zeroes are valid.
        unsafe {
            if GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut path_count, &mut mode_count)
                != 0
            {
                return Vec::new();
            }
            let mut paths: Vec<DISPLAYCONFIG_PATH_INFO> =
                vec![std::mem::zeroed(); path_count as usize];
            let mut modes: Vec<DISPLAYCONFIG_MODE_INFO> =
                vec![std::mem::zeroed(); mode_count as usize];
            let result = QueryDisplayConfig(
                QDC_ONLY_ACTIVE_PATHS,
                &mut path_count,
                paths.as_mut_ptr(),
                &mut mode_count,
                modes.as_mut_ptr(),
                std::ptr::null_mut(),
            );
            if result != 0 {
                return Vec::new();
            }
            paths.truncate(path_count as usize);
            let mut out: Vec<(String, String, String)> = Vec::new();
            for path in &paths {
                let mut source: DISPLAYCONFIG_SOURCE_DEVICE_NAME = std::mem::zeroed();
                source.header = DISPLAYCONFIG_DEVICE_INFO_HEADER {
                    r#type: DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME,
                    size: size_of_val(&source) as u32,
                    adapterId: path.sourceInfo.adapterId,
                    id: path.sourceInfo.id,
                };
                let mut target: DISPLAYCONFIG_TARGET_DEVICE_NAME = std::mem::zeroed();
                target.header = DISPLAYCONFIG_DEVICE_INFO_HEADER {
                    r#type: DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME,
                    size: size_of_val(&target) as u32,
                    adapterId: path.targetInfo.adapterId,
                    id: path.targetInfo.id,
                };
                if DisplayConfigGetDeviceInfo(&mut source.header) != 0
                    || DisplayConfigGetDeviceInfo(&mut target.header) != 0
                {
                    continue;
                }
                let device = text(&source.viewGdiDeviceName);
                // Two that show the same picture are one screen with one bar.
                if !out.iter().any(|known| known.0 == device) {
                    out.push((
                        device,
                        key_of(&text(&target.monitorDevicePath)),
                        text(&target.monitorFriendlyDeviceName),
                    ));
                }
            }
            out
        }
    }

    /// The screens other than the main one that have a taskbar of Windows.
    fn second_taskbars() -> Vec<HMONITOR> {
        let mut out = Vec::new();
        let mut window = std::ptr::null_mut();
        loop {
            // SAFETY: only looks for windows by their class.
            unsafe {
                window = FindWindowExW(
                    std::ptr::null_mut(),
                    window,
                    w!("Shell_SecondaryTrayWnd"),
                    std::ptr::null(),
                );
                if window.is_null() {
                    return out;
                }
                out.push(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST));
            }
        }
    }

    pub fn list() -> Vec<Screen> {
        let names = names();
        let taskbars = second_taskbars();
        let mut screens: Vec<Screen> = monitors()
            .into_iter()
            .filter_map(|(handle, device, place, primary)| {
                let (_, key, name) = names.iter().find(|known| known.0 == device)?;
                Some(Screen {
                    key: key.clone(),
                    number: number_of(&device),
                    name: name.clone(),
                    primary,
                    x: place.left,
                    y: place.top,
                    width: place.right - place.left,
                    height: place.bottom - place.top,
                    taskbar: primary || taskbars.contains(&handle),
                })
            })
            .collect();
        screens.sort_by_key(|screen| (!screen.primary, screen.x, screen.y));
        screens
    }
}

/// The connected screens, the main one first.
#[cfg(windows)]
pub fn list() -> Vec<Screen> {
    imp::list()
}

#[cfg(not(windows))]
pub fn list() -> Vec<Screen> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_are_those_the_widgets_use() {
        let path = r"\\?\DISPLAY#ACR0B4D#5&2a8c&0&UID4352#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}";
        let key = key_of(path);
        assert_eq!(key, "DISPLAY#ACR0B4D#5&2A8C&0&UID4352");
        assert!(is_key(&key));
        for wrong in ["", "ACR0B4D", "DISPLAY#a b", "DISPLAY#a\"b", "DISPLAY#a\\b"] {
            assert!(!is_key(wrong), "{wrong}");
        }
        assert_eq!(number_of(r"\\.\DISPLAY12"), 12);
        // The widgets have code of their own for it; the example is the same.
        let theirs = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../vendor/smooth/crates/platform/src/util.rs"
        );
        assert!(std::fs::read_to_string(theirs).unwrap().contains(&key));
    }

    #[test]
    fn the_main_screen_comes_first() {
        let screens = list();
        println!("{screens:#?}");
        // A session without a screen has none.
        if let Some(first) = screens.first() {
            assert!(first.primary && first.taskbar && first.width > 0);
            assert!(screens.iter().all(|screen| is_key(&screen.key)));
        }
    }
}
