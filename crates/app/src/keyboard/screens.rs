// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Which monitors get the statistics and the keys, and which overlay window
//! covers each. No Windows calls, so all of it is tested with made-up monitors.

use core_system::displays::{self, Display};
use serde::Serialize;

/// Chosen instead of single monitors: every one, also ones plugged in later.
pub const ALL: &str = "all";
/// The first overlay window; the others are "overlay-2" and so on. A window
/// is not tied to a monitor: it moves to where it is needed.
pub const FIRST: &str = "overlay";

/// Whether a choice of monitors is one the UI could send.
pub fn valid(chosen: &[String]) -> bool {
    chosen.len() <= 32 && chosen.iter().all(|key| key == ALL || displays::is_key(key))
}

/// The monitors that get something. None chosen means the main one, and so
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

/// Where the statistics or the keys were asked to be.
#[derive(Debug, Clone, Copy)]
pub struct Choice<'a> {
    pub monitors: &'a [String],
    /// On the monitor of the pointer, whatever is chosen.
    pub follow: bool,
}

/// The monitors of a choice now. `pointer` is the handle of the monitor the
/// pointer is on, asked only while something follows it.
fn places<'a>(choice: Choice, displays: &'a [Display], pointer: Option<isize>) -> Vec<&'a Display> {
    let under = choice
        .follow
        .then(|| displays.iter().find(|d| Some(d.handle) == pointer))
        .flatten();
    match under {
        Some(display) => vec![display],
        None => targets(choice.monitors, displays),
    }
}

/// One monitor that gets an overlay window.
#[derive(Debug, Clone, PartialEq)]
pub struct Screen {
    /// Empty when Windows told us of no monitor.
    pub key: String,
    /// Left, top, width and height; none means where the shell says the main
    /// monitor is.
    pub rect: Option<[i32; 4]>,
    pub shows: HudScreen,
}

/// The monitors that need a window, the main one first. `None` for what is off.
pub fn plan(
    statistics: Option<Choice>,
    keys: Option<Choice>,
    displays: &[Display],
    pointer: Option<isize>,
) -> Vec<Screen> {
    if displays.is_empty() {
        let shows = HudScreen {
            stats: statistics.is_some(),
            keys: keys.is_some(),
            area: WHOLE,
        };
        let screen = Screen {
            key: String::new(),
            rect: None,
            shows,
        };
        return (shows.stats || shows.keys)
            .then_some(screen)
            .into_iter()
            .collect();
    }
    let on = |choice: Option<Choice>| choice.map(|c| places(c, displays, pointer));
    let (stats, keys) = (on(statistics), on(keys));
    let has =
        |found: &Option<Vec<&Display>>, key: &str| found.iter().flatten().any(|d| d.key == key);
    let mut plan: Vec<(bool, Screen)> = displays
        .iter()
        .filter_map(|d| {
            let shows = HudScreen {
                stats: has(&stats, &d.key),
                keys: has(&keys, &d.key),
                area: area(d),
            };
            (shows.stats || shows.keys).then(|| {
                let screen = Screen {
                    key: d.key.clone(),
                    rect: Some([d.x, d.y, d.width, d.height]),
                    shows,
                };
                (d.primary, screen)
            })
        })
        .collect();
    plan.sort_by_key(|(primary, _)| !primary);
    plan.into_iter().map(|(_, screen)| screen).collect()
}

/// Gives each screen of the plan a window: one that is there already, else one
/// that is no longer needed (it moves), else a new one. Returns the label and
/// the index into `wanted` for each window; no index is a window left over.
pub fn assign(held: &[(String, String)], wanted: &[Screen]) -> Vec<(String, Option<usize>)> {
    let mut taken: Vec<Option<usize>> = vec![None; held.len()];
    let mut placed = vec![false; wanted.len()];
    for (at, (_, key)) in held.iter().enumerate() {
        if let Some(index) = wanted.iter().position(|screen| screen.key == *key)
            && !placed[index]
        {
            taken[at] = Some(index);
            placed[index] = true;
        }
    }
    let mut new = Vec::new();
    for (index, _) in placed.iter().enumerate().filter(|(_, placed)| !**placed) {
        if let Some(free) = taken.iter().position(Option::is_none) {
            taken[free] = Some(index);
            continue;
        }
        let used = |label: &str| {
            held.iter().any(|(l, _)| l == label) || new.iter().any(|(l, _)| l == label)
        };
        let label = std::iter::once(FIRST.to_owned())
            .chain((2..).map(|n| format!("{FIRST}-{n}")))
            .find(|label| !used(label))
            .unwrap_or_default();
        new.push((label, Some(index)));
    }
    held.iter()
        .map(|(label, _)| label.clone())
        .zip(taken)
        .chain(new)
        .collect()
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

/// What one overlay window is told to draw on its monitor.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct HudScreen {
    pub stats: bool,
    pub keys: bool,
    pub area: Area,
}

/// A window with nothing to draw.
pub const NOTHING: HudScreen = HudScreen {
    stats: false,
    keys: false,
    area: WHOLE,
};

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

    const MAIN: Option<Choice> = Some(Choice {
        monitors: &[],
        follow: false,
    });

    fn summary(plan: &[Screen]) -> Vec<(&str, bool, bool)> {
        plan.iter()
            .map(|s| (s.key.as_str(), s.shows.stats, s.shows.keys))
            .collect()
    }

    #[test]
    fn statistics_and_keys_each_have_their_own_choice() {
        let desk = desk();
        let second = ["DISPLAY#M2".to_owned()];
        let second = Some(Choice {
            monitors: &second,
            follow: false,
        });
        assert!(plan(None, None, &desk, None).is_empty());
        assert_eq!(
            summary(&plan(MAIN, MAIN, &desk, None)),
            [("DISPLAY#M1", true, true)]
        );
        assert_eq!(
            summary(&plan(second, MAIN, &desk, None)),
            [("DISPLAY#M1", false, true), ("DISPLAY#M2", true, false)]
        );
        assert_eq!(
            plan(second, None, &desk, None)[0].rect,
            Some([1920, 0, 1920, 1080])
        );
        // No monitor known: the main window still opens.
        assert_eq!(plan(None, MAIN, &[], None)[0].rect, None);
        assert!(plan(None, None, &[], None).is_empty());
    }

    #[test]
    fn following_the_pointer_wins_over_the_choice() {
        let mut desk = desk();
        for (at, d) in desk.iter_mut().enumerate() {
            d.handle = 10 + at as isize;
        }
        let all = [ALL.to_owned()];
        let follow = Some(Choice {
            monitors: &all,
            follow: true,
        });
        assert_eq!(
            summary(&plan(follow, None, &desk, Some(12))),
            [("DISPLAY#M3", true, false)]
        );
        // Where the pointer is unknown, the choice counts.
        assert_eq!(plan(follow, None, &desk, None).len(), 3);
        assert_eq!(plan(follow, None, &desk, Some(99)).len(), 3);
    }

    #[test]
    fn a_window_moves_rather_than_opening_another() {
        let desk = desk();
        let second = ["DISPLAY#M2".to_owned()];
        let second = Some(Choice {
            monitors: &second,
            follow: false,
        });
        let held = |list: &[(&str, &str)]| {
            list.iter()
                .map(|(a, b)| ((*a).to_owned(), (*b).to_owned()))
                .collect::<Vec<_>>()
        };
        let labels = |held: &[(String, String)], wanted: &[Screen]| assign(held, wanted);
        let window = |label: &str, at: Option<usize>| (label.to_owned(), at);
        let there = plan(second, None, &desk, None);
        assert_eq!(labels(&[], &there), [window("overlay", Some(0))]);
        assert_eq!(
            labels(&held(&[("overlay", "DISPLAY#M1")]), &there),
            [window("overlay", Some(0))]
        );
        // The one already there stays; a new one takes the other monitor.
        let both = plan(MAIN, second, &desk, None);
        assert_eq!(
            labels(&held(&[("overlay", "DISPLAY#M2")]), &both),
            [window("overlay", Some(1)), window("overlay-2", Some(0))]
        );
        // Left over.
        assert_eq!(
            labels(
                &held(&[("overlay", "DISPLAY#M1"), ("overlay-2", "DISPLAY#M2")]),
                &there
            ),
            [window("overlay", None), window("overlay-2", Some(0))]
        );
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
}
