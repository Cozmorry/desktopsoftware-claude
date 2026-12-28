// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The dialog of Windows for choosing a picture for a card on the desktop.

/// Name and pattern of the files that are offered, each ended by a zero.
#[cfg_attr(not(windows), allow(dead_code))]
const PICTURES: &str = "Pictures\0*.jpg;*.jpeg;*.png;*.bmp;*.webp;*.gif\0\0";

/// Waits until the user has chosen. `None` if they changed their mind, or for
/// a file that is not on a drive of this PC.
#[cfg(windows)]
pub fn choose() -> Option<String> {
    use windows_sys::Win32::UI::Controls::Dialogs::{
        GetOpenFileNameW, OFN_EXPLORER, OFN_FILEMUSTEXIST, OFN_HIDEREADONLY, OFN_NOCHANGEDIR,
        OPENFILENAMEW,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

    let filter: Vec<u16> = PICTURES.encode_utf16().collect();
    let mut file = [0u16; 1024];
    // SAFETY: plain data for which zeroes are valid; both buffers live until
    // the dialog is closed, and the size of the one that is written is given.
    let chosen = unsafe {
        let mut ask: OPENFILENAMEW = std::mem::zeroed();
        ask.lStructSize = size_of::<OPENFILENAMEW>() as u32;
        ask.hwndOwner = GetForegroundWindow();
        ask.lpstrFilter = filter.as_ptr();
        ask.lpstrFile = file.as_mut_ptr();
        ask.nMaxFile = file.len() as u32;
        ask.Flags = OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_HIDEREADONLY | OFN_NOCHANGEDIR;
        GetOpenFileNameW(&mut ask) != 0
    };
    let end = file.iter().position(|unit| *unit == 0)?;
    let path = String::from_utf16(&file[..end]).ok()?;
    (chosen && !path.is_empty() && crate::cards::is_picture(&path)).then_some(path)
}

#[cfg(not(windows))]
pub fn choose() -> Option<String> {
    None
}
