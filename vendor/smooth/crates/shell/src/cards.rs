//! Utility: the windows the cards on the wallpaper are in. One for each card and no larger than it, so everything beside it,
//! the icons of the desktop included, is clicked as if there were no cards.
//!
//! They are ordinary windows that lie right on top of the desktop, and nothing but this program may move them up or down.
//! Being a child of the desktop window would look simpler, but Windows has rearranged that one more than once (24H2 made it
//! one with the wallpaper), it goes down with Explorer, and it ties our keyboard and mouse to those of Explorer. "Show
//! desktop" lifts the desktop over all windows and makes it the one in front. That is heard of, and the cards follow; the
//! same happens on the way back. Rainmeter does it like this (github.com/rainmeter/rainmeter, GPL-2.0): how it
//! works was read there, no code is taken.
use crate::win;
use smooth_platform::util::{hwnd, id};
use std::cell::Cell;
use windows::core::*;
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Dwm::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::*;

const CLASS: PCWSTR = w!("SmoothDesk");

thread_local! {
    /// We are the one who moves them just now.
    static OURS: Cell<bool> = const { Cell::new(false) };
}

unsafe extern "system" fn proc(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if m == WM_WINDOWPOSCHANGING && !OURS.get() && l.0 != 0 {
        // Not even the keyboard lifts a card over other windows.
        unsafe { (*(l.0 as *mut WINDOWPOS)).flags |= SWP_NOZORDER };
        return LRESULT(0);
    }
    unsafe { win::proc(h, m, w, l) }
}

fn register() {
    static ONCE: std::sync::Once = std::sync::Once::new();
    ONCE.call_once(|| unsafe {
        let hi = GetModuleHandleW(None).unwrap_or_default();
        let wc = WNDCLASSW { lpfnWndProc: Some(proc), hInstance: hi.into(), lpszClassName: CLASS, hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(), ..Default::default() };
        RegisterClassW(&wc);
    });
}

/// A window for one card. It is not on the taskbar, not in Alt+Tab, and never takes the keyboard by itself.
pub fn create(name: &str) -> Result<isize> {
    register();
    unsafe {
        let hi = GetModuleHandleW(None)?;
        let style = WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        let h = CreateWindowExW(style, CLASS, &HSTRING::from(name), WS_POPUP, 0, 0, 1, 1, None, None, Some(hi.into()), None)?;
        let on = BOOL(1);
        for what in [DWMWA_EXCLUDED_FROM_PEEK, DWMWA_TRANSITIONS_FORCEDISABLED] {
            let _ = DwmSetWindowAttribute(h, what, &on as *const _ as _, 4);
        }
        Ok(id(h))
    }
}

/// Put a picture (premultiplied BGRA) into the window, and the window where it belongs. Where the picture has nothing, the
/// window is not there for the mouse either.
pub fn show(h: isize, (x, y): (i32, i32), (w, high): (u32, u32), bgra: &[u8]) -> Result<()> {
    unsafe {
        let screen = GetDC(None);
        let dc = CreateCompatibleDC(Some(screen));
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: w as i32, biHeight: -(high as i32), biPlanes: 1, biBitCount: 32, ..Default::default() },
            ..Default::default()
        };
        let mut bits = std::ptr::null_mut();
        let made = CreateDIBSection(Some(dc), &info, DIB_RGB_COLORS, &mut bits, None, 0);
        let done = made.and_then(|b| {
            std::ptr::copy_nonoverlapping(bgra.as_ptr(), bits as *mut u8, bgra.len().min((w * high * 4) as usize));
            let old = SelectObject(dc, b.into());
            let blend = BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: 255, AlphaFormat: AC_SRC_ALPHA as u8 };
            let size = SIZE { cx: w as i32, cy: high as i32 };
            let r = UpdateLayeredWindow(hwnd(h), None, Some(&POINT { x, y }), Some(&size), Some(dc), Some(&POINT::default()), COLORREF(0), Some(&blend), ULW_ALPHA);
            SelectObject(dc, old);
            let _ = DeleteObject(b.into());
            r
        });
        let _ = DeleteDC(dc);
        ReleaseDC(None, screen);
        done
    }
}

fn set(h: isize, after: Option<HWND>, at: Option<(i32, i32)>, flags: SET_WINDOW_POS_FLAGS) {
    let (x, y) = at.unwrap_or_default();
    let mut flags = flags | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER;
    if at.is_none() {
        flags |= SWP_NOMOVE;
    }
    if after.is_none() {
        flags |= SWP_NOZORDER;
    }
    let was = OURS.replace(true);
    let _ = unsafe { SetWindowPos(hwnd(h), after, x, y, 0, 0, flags) };
    OURS.set(was);
}
pub fn move_to(h: isize, x: i32, y: i32) {
    set(h, None, Some((x, y)), Default::default());
}
/// Over everything else, while the cards are being arranged.
pub fn lift(h: isize) {
    set(h, Some(HWND_TOPMOST), None, SWP_SHOWWINDOW);
}

/// The window with the icons of the desktop. That is the desktop itself, or one that has taken them over: before 24H2 it
/// does so once the wallpaper moves.
fn icons() -> Option<HWND> {
    unsafe {
        let desktop = Some(GetShellWindow()).filter(|h| !h.is_invalid())?;
        let view = w!("SHELLDLL_DefView");
        if FindWindowExW(Some(desktop), None, view, None).is_ok() {
            return Some(desktop);
        }
        let mut at = None;
        while let Ok(h) = FindWindowExW(None, at, w!("WorkerW"), None) {
            if FindWindowExW(Some(h), None, view, None).is_ok() {
                return Some(h);
            }
            at = Some(h);
        }
        Some(desktop)
    }
}
/// The next one above that can be seen.
fn above(h: HWND) -> Option<HWND> {
    let mut at = h;
    unsafe {
        while let Ok(up) = GetWindow(at, GW_HWNDPREV) {
            if IsWindowVisible(up).as_bool() {
                return Some(up);
            }
            at = up;
        }
    }
    None
}
fn topmost(h: HWND) -> bool {
    unsafe { GetWindowLongW(h, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0 }
}

/// All windows in front of this one.
pub fn before(card: isize) -> std::collections::HashSet<isize> {
    let mut all = std::collections::HashSet::new();
    let mut at = hwnd(card);
    // The order may change while we look; that must not go on for ever.
    while let Ok(up) = unsafe { GetWindow(at, GW_HWNDPREV) } {
        if !all.insert(id(up)) || all.len() > 10_000 {
            break;
        }
        at = up;
    }
    all
}

/// Lay the cards right on top of the desktop, wherever that is at the moment. Costs next to nothing if they are there.
/// `true` if something had to be moved.
pub fn settle(cards: &[isize]) -> bool {
    if cards.is_empty() {
        return false;
    }
    let icons = icons();
    let mut others = icons;
    if let Some(desktop) = icons {
        let mut left = cards.len();
        let mut at = desktop;
        while let Some(up) = above(at).filter(|up| cards.contains(&id(*up))) {
            left -= 1;
            at = up;
        }
        if left == 0 {
            return false;
        }
        // The lowest window that is neither a card nor the desktop.
        others = above(desktop);
        while let Some(up) = others.filter(|up| cards.contains(&id(*up))) {
            others = above(up);
        }
    }
    let after = match (icons, others) {
        (None, _) => HWND_BOTTOM,
        // Everything above is always on top: the desktop is being shown.
        (_, Some(o)) if !topmost(o) => o,
        _ => HWND_TOP,
    };
    for h in cards {
        if topmost(hwnd(*h)) {
            set(*h, Some(HWND_NOTOPMOST), None, Default::default());
        }
        set(*h, Some(after), None, SWP_SHOWWINDOW);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "opens small windows on the desktop"]
    fn cards_stay_right_on_top_of_the_desktop() {
        win::register().unwrap();
        let cards: Vec<isize> = (0..3).map(|n| create(&format!("test {n}")).unwrap()).collect();
        for (n, h) in cards.iter().enumerate() {
            show(*h, (200 + 80 * n as i32, 200), (60, 60), &[40, 40, 40, 200].repeat(3600)).unwrap();
        }
        assert!(settle(&cards));
        assert!(!settle(&cards), "they are there already");
        // Somebody tries to lift one.
        unsafe { SetWindowPos(hwnd(cards[0]), Some(HWND_TOP), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE).unwrap() };
        assert!(!settle(&cards), "and nobody lifts them");
        cards.into_iter().for_each(win::destroy);
    }
}
