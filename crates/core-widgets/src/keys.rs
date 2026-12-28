// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The widgets' shortcuts over programs that run as administrator.
//!
//! The widgets answer Alt+Tab, the Windows key and a few more, and never run
//! as administrator. While a window of a program that does is in front,
//! Windows shows them no keys, and Alt+Tab would open its own switcher. The
//! app can help while it runs as administrator itself, which it does for most
//! people: a thread hears from Windows which window comes to the front, and
//! only while such a window is there, not in full screen, it looks at the keys
//! and hands the shortcuts over. Everywhere else it has no keyboard hook, and
//! it never polls.
//!
//! What is typed stays with the program, see [`filter`]. Nothing about keys is
//! logged or kept.
//!
//! The two programs talk through messages only, described here and in
//! `vendor/smooth/crates/platform/src/above.rs`:
//!
//! - The widgets have a message window of the class `SmoothShellKeys`, titled
//!   with their data folder, while they answer keys. Its user data says which
//!   ones, see [`filter::Wants::from_bits`].
//! - A key is the message `SmoothShellKey` to it ([`Passed`]). The answer says
//!   whether Windows gets to see the key.
//! - The app has a message window of the class [`HELPER`], and lets ordinary
//!   programs send it one message, `UtilityWidgetKeysAsk`: with 0 it looks
//!   again whether it is needed, with a window it brings that to the front.
//!   Windows doesn't let the widgets do so over such a program. The app does
//!   it only right after it has handed a key over, and only for visible
//!   windows of the desktop.
//!
//! A forged key can therefore do no more than open a panel of the widgets, and
//! a forged request no more than bring a window to the front in the moment
//! after a shortcut.

pub mod filter;

#[cfg(windows)]
mod imp;

use std::path::PathBuf;

/// Class of the app's message window.
pub const HELPER: &str = "UtilityWidgetKeys";

/// Starts the thread, if the app runs as administrator. Otherwise it could see
/// no more keys than the widgets do, and there is nothing to do.
pub fn start(program: PathBuf, data: PathBuf) {
    #[cfg(windows)]
    if core_system::elevation::is_elevated() {
        let _ = std::thread::Builder::new()
            .name("widget-keys".to_owned())
            .spawn(move || imp::run(program, data));
    }
    #[cfg(not(windows))]
    drop((program, data));
}

/// A key on its way to the widgets.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Passed {
    pub key: u8,
    pub down: bool,
    pub again: bool,
    /// Sent by a program, not by hand.
    pub injected: bool,
    pub held: filter::Held,
    /// When it was pressed, by the clock of Windows.
    pub time: u32,
    /// When it is sent, in microseconds, so that the widgets don't act on a
    /// message that nobody waits for any more.
    pub sent: u32,
}

impl Passed {
    /// The two numbers of the message.
    pub fn pack(self) -> (usize, isize) {
        let flags = [
            self.down,
            self.again,
            self.injected,
            self.held.win,
            self.held.alt,
            self.held.shift,
            self.held.ctrl,
        ];
        let flags = flags
            .into_iter()
            .enumerate()
            .fold(0, |bits, (at, on)| bits | usize::from(on) << (8 + at));
        let times = u64::from(self.sent) << 32 | u64::from(self.time);
        (usize::from(self.key) | flags, times as isize)
    }
}

/// What the widgets answer to a key.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Answer {
    /// They have taken it, and Windows is not to see it.
    pub swallow: bool,
    /// Windows is to see a key without a meaning first, so that letting go of
    /// Win or Alt doesn't open a menu.
    pub mask: bool,
}

impl Answer {
    /// `None`: they didn't take part.
    pub fn from_bits(bits: usize) -> Option<Self> {
        (bits & 1 != 0).then_some(Self {
            swallow: bits & 2 != 0,
            mask: bits & 4 != 0,
        })
    }
}

/// Whether a window fills the screen like a game or a video. Those with a
/// title bar or an edge to resize them by are ordinary ones, even when they
/// are maximised over the place of a hidden taskbar.
#[cfg_attr(not(windows), allow(dead_code))]
fn is_full_screen(
    window: [i32; 4],
    screen: [i32; 4],
    framed: bool,
    popup: bool,
    maximised: bool,
) -> bool {
    let covers = window[0] <= screen[0]
        && window[1] <= screen[1]
        && window[2] >= screen[2]
        && window[3] >= screen[3];
    covers && (!framed || popup && !maximised)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_key_as_two_numbers() {
        // The same numbers as in the test of vendor/smooth, platform/src/above.rs.
        let tab = Passed {
            key: 0x09,
            down: true,
            again: false,
            injected: false,
            held: filter::Held {
                alt: true,
                shift: true,
                ..Default::default()
            },
            time: 0x8000_0001,
            sent: 7,
        };
        assert_eq!(tab.pack(), (0x3109, 0x7_8000_0001));
        let all = Passed {
            key: 0xFE,
            down: true,
            again: true,
            injected: true,
            held: filter::Held {
                win: true,
                alt: true,
                shift: true,
                ctrl: true,
            },
            time: u32::MAX,
            sent: u32::MAX,
        };
        assert_eq!(all.pack(), (0x7FFE, -1));
    }

    #[test]
    fn the_answer_of_the_widgets() {
        let answer = |swallow, mask| Some(Answer { swallow, mask });
        assert_eq!(Answer::from_bits(0), None, "nobody there");
        assert_eq!(Answer::from_bits(6), None);
        assert_eq!(Answer::from_bits(1), answer(false, false));
        assert_eq!(Answer::from_bits(3), answer(true, false));
        assert_eq!(Answer::from_bits(5), answer(false, true));
    }

    #[test]
    fn games_and_videos_are_full_screen_and_maximised_windows_are_not() {
        let screen = [0, 0, 1920, 1080];
        let game = |window| is_full_screen(window, screen, false, true, false);
        assert!(game(screen) && game([-2, -2, 1922, 1082]));
        assert!(!game([0, 0, 1920, 1040]) && !game([1, 0, 1920, 1080]));
        // Maximised while the taskbar is hidden.
        let maximised = [-8, -8, 1928, 1088];
        assert!(!is_full_screen(maximised, screen, true, true, true));
        // A frame nobody sees, on a window that covers all.
        assert!(is_full_screen(screen, screen, true, true, false));
        assert!(!is_full_screen(screen, screen, true, false, false));
    }
}
