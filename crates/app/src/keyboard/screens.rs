// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Which monitors get the keys, and which overlay window covers each. No
//! Windows calls, so all of it is tested with made-up monitors.

use core_system::displays::Display;
use serde::Serialize;

use crate::overlay::HUD_LABEL;

/// Chosen instead of single monitors: every one, also ones plugged in later.
pub const ALL: &str = "all";
/// The window of the keys on a monitor that is not the main one, numbered
/// like the monitor.
pub const EXTRA_PREFIX: &str = "overlay-kb-";

/// The monitors that get the keys. None chosen means the main one, and so
/// does a choice of which none is plugged in (the choice itself is kept).
pub fn targets<'a>(chosen: &[String], displays: &'a [Display]) -> Vec<&'a Display> {
    let found: Vec<&Display> = displays
        .iter()
        .filter(|display| chosen.iter().any(|key| key == ALL || *key == display.key))
        .collect();
    if !found.is_empty() {
        return found;
    }
    displays.iter().filter(|d| d.primary).take(1).collect()
}

/// One overlay window: its label, and left, top, width and height of the
/// monitor it covers. No rectangle: Windows told us of no monitor, so the
/// window goes wherever the shell says the main one is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hud {
    pub label: String,
    pub rect: Option<[i32; 4]>,
}

/// The overlay windows there should be. The main window carries the
/// statistics and the keys of the main monitor; every other chosen monitor
/// has a window of its own. `keys` is the choice, `None` while they are off.
pub fn plan(statistics: bool, keys: Option<&[String]>, displays: &[Display]) -> Vec<Hud> {
    let targets = keys.map(|chosen| targets(chosen, displays));
    let rect = |d: &Display| [d.x, d.y, d.width, d.height];
    let main = displays.iter().find(|d| d.primary);
    let keys_on_main = targets
        .as_ref()
        .is_some_and(|found| found.is_empty() || found.iter().any(|d| d.primary));
    let mut plan = Vec::new();
    if statistics || keys_on_main {
        plan.push(Hud {
            label: HUD_LABEL.to_owned(),
            rect: main.map(rect),
        });
    }
    for display in targets.into_iter().flatten().filter(|d| !d.primary) {
        plan.push(Hud {
            label: format!("{EXTRA_PREFIX}{}", display.number),
            rect: Some(rect(display)),
        });
    }
    plan
}

/// The part of a monitor without the taskbar, as fractions of the monitor,
/// so that no scale of Windows matters.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Area {
    pub left: f64,
    pub top: f64,
    pub width: f64,
    pub height: f64,
}

pub const WHOLE: Area = Area {
    left: 0.0,
    top: 0.0,
    width: 1.0,
    height: 1.0,
};

pub fn area(display: &Display) -> Area {
    let (width, height) = (f64::from(display.width), f64::from(display.height));
    if width <= 0.0 || height <= 0.0 {
        return WHOLE;
    }
    let part = |value: i32, of: f64| (f64::from(value) / of).clamp(0.0, 1.0);
    let [left, top, free_width, free_height] = display.work;
    if free_width <= 0 || free_height <= 0 {
        return WHOLE;
    }
    Area {
        left: part(left - display.x, width),
        top: part(top - display.y, height),
        width: part(free_width, width),
        height: part(free_height, height),
    }
}

/// What one overlay window is told about its monitor.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct HudScreen {
    /// Whether the keys belong on it.
    pub keys: bool,
    pub area: Area,
}

pub fn screen_of(label: &str, chosen: &[String], displays: &[Display]) -> HudScreen {
    let display = match label.strip_prefix(EXTRA_PREFIX) {
        Some(number) => displays.iter().find(|d| number.parse() == Ok(d.number)),
        None => displays.iter().find(|d| d.primary),
    };
    let Some(display) = display else {
        return HudScreen {
            keys: label == HUD_LABEL,
            area: WHOLE,
        };
    };
    HudScreen {
        keys: targets(chosen, displays)
            .iter()
            .any(|d| d.key == display.key),
        area: area(display),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn display(number: u32, x: i32, primary: bool) -> Display {
        Display {
            key: format!("DISPLAY#M{number}"),
            device: format!(r"\\.\DISPLAY{number}"),
            number,
            name: String::new(),
            adapter: String::new(),
            primary,
            advanced_color: false,
            x,
            y: 0,
            width: 1920,
            height: 1080,
            work: [x, 0, 1920, 1032],
            dpi: 96,
            handle: 0,
        }
    }

    fn desk() -> Vec<Display> {
        vec![
            display(1, 0, true),
            display(2, 1920, false),
            display(3, -1920, false),
        ]
    }

    fn numbers(chosen: &[&str], displays: &[Display]) -> Vec<u32> {
        let chosen: Vec<String> = chosen.iter().map(|s| (*s).to_owned()).collect();
        targets(&chosen, displays)
            .iter()
            .map(|d| d.number)
            .collect()
    }

    #[test]
    fn the_main_one_unless_others_are_chosen_and_there() {
        let desk = desk();
        assert_eq!(numbers(&[], &desk), [1]);
        assert_eq!(numbers(&["DISPLAY#M2"], &desk), [2]);
        assert_eq!(numbers(&["DISPLAY#M3", "DISPLAY#M2"], &desk), [2, 3]);
        assert_eq!(numbers(&[ALL], &desk), [1, 2, 3]);
        assert_eq!(numbers(&["DISPLAY#GONE"], &desk), [1]);
        assert_eq!(numbers(&["DISPLAY#GONE", "DISPLAY#M2"], &desk), [2]);
        assert!(numbers(&[], &[]).is_empty());
    }

    #[test]
    fn one_window_per_monitor_and_the_statistics_stay_on_the_main_one() {
        let desk = desk();
        let labels = |statistics, keys: Option<&[String]>| {
            plan(statistics, keys, &desk)
                .into_iter()
                .map(|hud| hud.label)
                .collect::<Vec<_>>()
        };
        let second = ["DISPLAY#M2".to_owned()];
        assert!(labels(false, None).is_empty());
        assert_eq!(labels(true, None), ["overlay"]);
        assert_eq!(labels(false, Some(&[])), ["overlay"]);
        assert_eq!(labels(false, Some(&second)), ["overlay-kb-2"]);
        assert_eq!(labels(true, Some(&second)), ["overlay", "overlay-kb-2"]);
        assert_eq!(
            plan(false, Some(&second), &desk)[0].rect,
            Some([1920, 0, 1920, 1080])
        );
        // No monitor known: the main window still opens.
        assert_eq!(plan(false, Some(&[]), &[])[0].rect, None);
    }

    #[test]
    fn the_keys_stay_out_of_the_taskbar() {
        let mut left = display(3, -1920, false);
        left.work = [-1860, 40, 1860, 1040];
        let area = area(&left);
        assert!((area.left - 60.0 / 1920.0).abs() < 1e-9);
        assert!((area.top - 40.0 / 1080.0).abs() < 1e-9);
        assert!((area.height - 1040.0 / 1080.0).abs() < 1e-9);
        left.work = [0, 0, 0, 0];
        assert_eq!(super::area(&left), WHOLE);
    }

    #[test]
    fn each_window_knows_whether_the_keys_are_its_own() {
        let desk = desk();
        let second = ["DISPLAY#M2".to_owned()];
        assert!(!screen_of("overlay", &second, &desk).keys);
        assert!(screen_of("overlay-kb-2", &second, &desk).keys);
        assert!(!screen_of("overlay-kb-3", &second, &desk).keys);
        assert!(screen_of("overlay", &[], &desk).keys);
        assert!(screen_of("overlay", &[], &[]).keys);
        assert!(!screen_of("overlay-kb-9", &[], &desk).keys);
    }
}
