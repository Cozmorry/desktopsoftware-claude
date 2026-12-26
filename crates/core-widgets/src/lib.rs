// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Widgets: a floating bar and panels in place of the Windows taskbar.
//!
//! The desktop itself is Smooth (<https://github.com/fursonek/smooth>), a
//! program of its own under the GPL-3.0. This crate contains none of its
//! code: it downloads the official build, checks it against a pinned
//! checksum, and then only runs its documented commands and edits its
//! documented settings file.

pub mod desktop;
pub mod options;
pub mod preview;
pub mod release;

use core_system::os::WINDOWS_11_BUILD;
use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum WidgetError {
    #[error("the download failed: {0}")]
    Download(String),
    #[error("the downloaded file is not the published one, so it was discarded")]
    Checksum,
    #[error("{0}")]
    Settings(String),
    #[error("{0}")]
    Desktop(String),
}

/// How well Smooth works on this version of Windows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Support {
    /// Windows 11 on x64, what Smooth is made for.
    Full,
    /// Windows 10: starts, without live glass; not supported by its authors.
    Windows10,
    /// Windows on ARM: never tried by its authors.
    Arm,
    /// Not a version of Windows it can run on.
    None,
}

/// The rule, separate from asking Windows so it can be tested.
fn support_for(build: Option<u32>, arm: bool) -> Support {
    match build {
        None => Support::None,
        Some(_) if arm => Support::Arm,
        Some(build) if build >= WINDOWS_11_BUILD => Support::Full,
        Some(_) => Support::Windows10,
    }
}

/// How well Smooth works on this PC.
pub fn support() -> Support {
    support_for(core_system::os::windows_build(), is_arm())
}

/// Whether the processor is ARM, even when this app runs emulated on it.
#[cfg(windows)]
fn is_arm() -> bool {
    use windows_sys::Win32::System::SystemInformation::IMAGE_FILE_MACHINE_ARM64;
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, IsWow64Process2};
    let (mut process, mut native) = (0, 0);
    let ok = unsafe { IsWow64Process2(GetCurrentProcess(), &mut process, &mut native) };
    ok != 0 && native == IMAGE_FILE_MACHINE_ARM64
}

#[cfg(not(windows))]
fn is_arm() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_11_is_supported_and_windows_10_only_partly() {
        assert_eq!(support_for(Some(26_300), false), Support::Full);
        assert_eq!(support_for(Some(22_000), false), Support::Full);
        assert_eq!(support_for(Some(19_045), false), Support::Windows10);
        assert_eq!(support_for(Some(26_100), true), Support::Arm);
        assert_eq!(support_for(None, false), Support::None);
    }
}
