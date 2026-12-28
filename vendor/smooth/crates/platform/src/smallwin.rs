//! Utility: puts a window of another program at a place, and lets it come up there with a short movement and a fade.
use crate::util::{hwnd, id};
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{COLORREF, RECT};
use windows::Win32::Graphics::Dwm::{DwmFlush, DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, HMONITOR, MONITORINFO};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::WindowsAndMessaging::*;

/// How a window comes up: from how far below (in pixels, negative: from above), in how many seconds, and how much of
/// the way is left after so many of them.
pub type Rise = (f32, f32, Box<dyn Fn(f32) -> f32 + Send>);

/// How long the fade takes, in seconds.
const FADE: f32 = 0.16;

/// The room for windows on a screen (left, top, right, bottom), and how many pixels a unit of the interface has there.
pub fn screen(monitor: isize) -> Option<((i32, i32, i32, i32), f32)> {
    unsafe {
        let m = HMONITOR(monitor as _);
        let mut i = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(m, &mut i).as_bool() {
            return None;
        }
        let (mut x, mut y) = (96, 96);
        let _ = GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut x, &mut y);
        Some(((i.rcWork.left, i.rcWork.top, i.rcWork.right, i.rcWork.bottom), x as f32 / 96.0))
    }
}

/// What `seen` is in window coordinates, which include the edges that are there to be grabbed and are not seen.
fn outer(h: isize, seen: (i32, i32, i32, i32)) -> (i32, i32, i32, i32) {
    let (mut r, mut q) = (RECT::default(), RECT::default());
    let ok = unsafe { GetWindowRect(hwnd(h), &mut r).is_ok() && DwmGetWindowAttribute(hwnd(h), DWMWA_EXTENDED_FRAME_BOUNDS, &mut q as *mut _ as _, size_of::<RECT>() as u32).is_ok() };
    let e = if ok { [q.left - r.left, q.top - r.top, r.right - q.right, r.bottom - q.bottom].map(|e| e.clamp(0, 32)) } else { [0; 4] };
    (seen.0 - e[0], seen.1 - e[1], seen.2 + e[0] + e[2], seen.3 + e[1] + e[3])
}

/// Put window `h` so that `seen` (x, y, width, height on the desktop) is what is seen of it. `spring`: how it comes
/// up. Without it the window is simply there. Works on a thread of its own.
pub fn show_at(h: isize, seen: (i32, i32, i32, i32), spring: Option<Rise>) {
    crate::util::thread("small window", move || unsafe {
        let w = hwnd(h);
        if !IsWindow(Some(w)).as_bool() {
            return;
        }
        if IsZoomed(w).as_bool() || IsIconic(w).as_bool() {
            let _ = ShowWindow(w, SW_RESTORE);
        }
        let (x, y, cx, cy) = outer(id(w), seen);
        let style = GetWindowLongPtrW(w, GWL_EXSTYLE);
        // One that is see-through already belongs to whoever made it so; it only moves then.
        let fade = spring.is_some() && style & WS_EX_LAYERED.0 as isize == 0;
        if fade {
            SetWindowLongPtrW(w, GWL_EXSTYLE, style | WS_EX_LAYERED.0 as isize);
            let _ = SetLayeredWindowAttributes(w, COLORREF(0), 0, LWA_ALPHA);
        }
        let far = spring.as_ref().map_or(0.0, |s| s.0);
        let _ = SetWindowPos(w, None, x, y + far as i32, cx, cy, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
        if let Some((far, time, left)) = spring {
            let start = Instant::now();
            loop {
                let t = start.elapsed().as_secs_f32();
                let end = t >= time.min(1.0);
                let dy = if end { 0 } else { (far * left(t)).round() as i32 };
                let _ = SetWindowPos(w, None, x, y + dy, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
                if fade {
                    let _ = SetLayeredWindowAttributes(w, COLORREF(0), (255.0 * (t / FADE).min(1.0)) as u8, LWA_ALPHA);
                }
                if end || !IsWindow(Some(w)).as_bool() {
                    break;
                }
                if DwmFlush().is_err() {
                    std::thread::sleep(Duration::from_millis(8));
                }
            }
        }
        if fade {
            let _ = SetLayeredWindowAttributes(w, COLORREF(0), 255, LWA_ALPHA);
            SetWindowLongPtrW(w, GWL_EXSTYLE, GetWindowLongPtrW(w, GWL_EXSTYLE) & !(WS_EX_LAYERED.0 as isize));
        }
    });
}
