//! Utility: makes windows of other programs let through a little of the glass that is laid behind them.
//!
//! Nothing is loaded into those programs. Their windows only get a Windows style from outside, and a mark, so that
//! whoever comes later knows which ones to put back: this program, its guard, or its next start.
use crate::util::{hwnd, id};
use crate::wins;
use smooth_core::config::GlassApp;
use std::time::{Duration, Instant};
use windows::core::*;
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Dwm::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::*;

const MARK: PCWSTR = w!("UtilityGlass");

/// Which windows are to have glass.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Which {
    pub apps: Vec<GlassApp>,
    /// Programs that are games, though Windows does not know it.
    pub games: Vec<String>,
}

/// All windows on the desktop, front to back.
fn all() -> Vec<HWND> {
    unsafe extern "system" fn add(h: HWND, l: LPARAM) -> BOOL {
        unsafe { (*(l.0 as *mut Vec<HWND>)).push(h) };
        true.into()
    }
    let mut out: Vec<HWND> = Vec::with_capacity(256);
    unsafe {
        let _ = EnumWindows(Some(add), LPARAM(&mut out as *mut _ as isize));
    }
    out
}

fn app(class: &str, exe: &str) -> Option<GlassApp> {
    let file = exe.rsplit('\\').next().unwrap_or_default();
    Some(match (class, file) {
        // Folders, their properties, questions and progress. The rest of Explorer is the desktop and the taskbar.
        ("CabinetWClass", _) | ("OperationStatusWindow" | "#32770", "explorer.exe") => GlassApp::Explorer,
        (_, "explorer.exe") => return None,
        ("CASCADIA_HOSTING_WINDOW_CLASS" | "ConsoleWindowClass", _) => GlassApp::Terminal,
        (_, "systemsettings.exe") => GlassApp::Settings,
        (_, "notepad.exe") => GlassApp::Notepad,
        (_, "calculatorapp.exe") => GlassApp::Calculator,
        // The frame of a store app that is still starting: which one, is known a little later.
        (_, "" | "applicationframehost.exe") => return None,
        // The app these widgets belong to has glass of its own.
        (_, "windows-all-in-one-utility.exe" | "utility-updater.exe" | "utility-widgets.exe") => return None,
        _ => GlassApp::Others,
    })
}

impl Which {
    pub fn has(&self, h: isize) -> bool {
        let h = hwnd(h);
        let style = WINDOW_STYLE(unsafe { GetWindowLongW(h, GWL_STYLE) } as u32);
        let framed = style.contains(WS_CAPTION) || style.contains(WS_THICKFRAME);
        if self.apps.is_empty() || !framed || style.contains(WS_CHILD) || !unsafe { IsWindowVisible(h) }.as_bool() {
            return false;
        }
        let class = wins::class(h);
        let exe = wins::owner_of(h).exe.to_lowercase();
        let Some(app) = app(&class, &exe) else { return false };
        // Dialogs belong to their window and are not on the taskbar.
        let own = app == GlassApp::Explorer || wins::on_taskbar(h);
        let game = || app == GlassApp::Others && (exe.contains("\\steamapps\\common\\") || self.games.iter().any(|g| exe.ends_with(&g.to_lowercase())) || wins::listed_game(&exe));
        self.apps.contains(&app) && own && !game()
    }
    /// The windows that are open now.
    pub fn windows(&self) -> Vec<isize> {
        all().into_iter().map(id).filter(|h| self.has(*h)).collect()
    }
}

/// How much of a window stays, 0–255, for the strength of the glass tint, 0.3–0.95. Text must stay easy to read.
pub fn cover(tint: f32) -> u8 {
    ((0.62 + 0.36 * tint.clamp(0.3, 0.95)) * 255.0).round() as u8
}

pub fn exists(h: isize) -> bool {
    unsafe { IsWindow(Some(hwnd(h))) }.as_bool()
}

fn marked(h: HWND) -> bool {
    unsafe { !GetPropW(h, MARK).is_invalid() }
}
/// Changing a style waits for the window's answer. One that hangs is left for later.
fn answers(h: HWND) -> bool {
    let time = Duration::from_millis(150).as_millis() as u32;
    unsafe { SendMessageTimeoutW(h, WM_NULL, WPARAM(0), LPARAM(0), SMTO_ABORTIFHUNG, time, None).0 != 0 }
}

/// Let the window show this much of itself. `false`: it is not ours to change, or did not let us.
pub fn thin(h: isize, cover: u8) -> bool {
    let h = hwnd(h);
    unsafe {
        if !marked(h) {
            let style = GetWindowLongPtrW(h, GWL_EXSTYLE);
            // Somebody else made it transparent already.
            if style & WS_EX_LAYERED.0 as isize != 0 || !answers(h) || SetPropW(h, MARK, Some(HANDLE(1 as _))).is_err() {
                return false;
            }
            SetWindowLongPtrW(h, GWL_EXSTYLE, style | WS_EX_LAYERED.0 as isize);
        }
        let done = SetLayeredWindowAttributes(h, COLORREF(0), cover, LWA_ALPHA).is_ok();
        if !done {
            give_back(id(h));
        }
        done
    }
}
/// As it was before `thin`.
pub fn give_back(h: isize) {
    let h = hwnd(h);
    unsafe {
        if !marked(h) {
            return;
        }
        // Needs no answer, so this much is done in any case.
        let _ = SetLayeredWindowAttributes(h, COLORREF(0), 255, LWA_ALPHA);
        if answers(h) {
            SetWindowLongPtrW(h, GWL_EXSTYLE, GetWindowLongPtrW(h, GWL_EXSTYLE) & !(WS_EX_LAYERED.0 as isize));
            let _ = RedrawWindow(Some(h), None, None, RDW_ERASE | RDW_INVALIDATE | RDW_FRAME | RDW_ALLCHILDREN);
            let _ = RemovePropW(h, MARK);
        }
    }
}
/// Put back every window that still has the mark. Safe at any time and from any process.
pub fn restore() {
    all().into_iter().map(id).for_each(give_back);
}

/// Where a window is, in pixels of the screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Place {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    /// Maximised windows have no round corners.
    pub square: bool,
}

/// `None` while the window is not to be seen: minimised, hidden, or on another desktop.
pub fn place(h: isize) -> Option<Place> {
    let h = hwnd(h);
    unsafe {
        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut cloaked as *mut _ as _, 4);
        if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() || cloaked != 0 {
            return None;
        }
        let mut r = RECT::default();
        DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut _ as _, size_of::<RECT>() as u32).ok()?;
        let square = IsZoomed(h).as_bool();
        // A little smaller, so it never looks out from behind.
        let edge = if square { 0 } else { 1 };
        let p = Place { x: r.left + edge, y: r.top + edge, w: r.right - r.left - edge * 2, h: r.bottom - r.top - edge * 2, square };
        (p.w > 0 && p.h > 0).then_some(p)
    }
}
/// Is `below` the next window under `h` that can be seen?
pub fn under(below: isize, h: isize) -> bool {
    let mut at = hwnd(h);
    unsafe {
        while let Ok(next) = GetWindow(at, GW_HWNDNEXT) {
            if id(next) == below {
                return true;
            }
            if IsWindowVisible(next).as_bool() {
                return false;
            }
            at = next;
        }
    }
    false
}

/// A window that has just been opened comes up to its place. `far`: from how far below, in units of the interface;
/// `left`: the share of that way still to go after so many seconds, `time` in all. It does not matter who else looks:
/// this has a thread of its own, and lets go as soon as anyone else moves the window.
pub fn rise(h: isize, cover: u8, far: f32, time: f32, left: impl Fn(f32) -> f32 + Send + 'static) {
    crate::util::thread("rise", move || unsafe {
        const FADE: f32 = 0.16;
        let h = hwnd(h);
        let mut r = RECT::default();
        if GetWindowRect(h, &mut r).is_ok() {
            let far = far * GetDpiForWindow(h) as f32 / 96.0;
            let thread = GetWindowThreadProcessId(h, None);
            let start = Instant::now();
            // A program moves its windows itself, a little later than asked.
            let mut asked = std::collections::VecDeque::from([r.top]);
            loop {
                let t = start.elapsed().as_secs_f32();
                let mut now = RECT::default();
                let mut gui = GUITHREADINFO { cbSize: size_of::<GUITHREADINFO>() as u32, ..Default::default() };
                let held = GetGUIThreadInfo(thread, &mut gui).is_ok() && gui.flags.contains(GUI_INMOVESIZE);
                if held || t > 2.0 || GetWindowRect(h, &mut now).is_err() || now.left != r.left || !asked.contains(&now.top) || !marked(h) {
                    break;
                }
                let end = t >= time;
                let y = r.top + if end { 0 } else { (far * left(t)).round() as i32 };
                if asked.back() != Some(&y) {
                    let _ = SetWindowPos(h, None, r.left, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS);
                    asked.push_back(y);
                    if asked.len() > 16 {
                        asked.pop_front();
                    }
                }
                let _ = SetLayeredWindowAttributes(h, COLORREF(0), (cover as f32 * (t / FADE).min(1.0)) as u8, LWA_ALPHA);
                if end {
                    break;
                }
                if DwmFlush().is_err() {
                    std::thread::sleep(Duration::from_millis(8));
                }
            }
        }
        // Meanwhile it may have been put back.
        if marked(h) {
            let _ = SetLayeredWindowAttributes(h, COLORREF(0), cover, LWA_ALPHA);
        }
    });
}

/// Hears when a window moves, hides or closes, for as long as this exists. Called on the thread that made it,
/// while that waits for messages.
pub struct Ear(Vec<HWINEVENTHOOK>);

impl Ear {
    pub fn new(h: isize, f: WINEVENTPROC) -> Ear {
        unsafe {
            let mut pid = 0;
            let thread = GetWindowThreadProcessId(hwnd(h), Some(&mut pid));
            let hear = |a, b| SetWinEventHook(a, b, None, f, pid, thread, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS);
            Ear(vec![hear(EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE), hear(EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE)])
        }
    }
    /// Hears of every window that comes into view.
    pub fn opens(f: WINEVENTPROC) -> Ear {
        let hear = |e| unsafe { SetWinEventHook(e, e, None, f, 0, 0, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS) };
        Ear(vec![hear(EVENT_OBJECT_SHOW), hear(EVENT_OBJECT_UNCLOAKED)])
    }
}
impl Drop for Ear {
    fn drop(&mut self) {
        for h in self.0.drain(..) {
            unsafe {
                let _ = UnhookWinEvent(h);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clearer_glass_shows_more_but_never_too_much() {
        assert!(cover(0.3) < cover(0.62) && cover(0.62) < cover(0.95));
        assert!(cover(-1.0) >= 180, "text stays readable");
        assert!(cover(9.0) < 255);
    }
    #[test]
    fn knows_the_programs_by_their_windows() {
        let of = |class, exe| app(class, exe);
        assert_eq!(of("CabinetWClass", r"c:\windows\explorer.exe"), Some(GlassApp::Explorer));
        assert_eq!(of("#32770", r"c:\windows\explorer.exe"), Some(GlassApp::Explorer), "properties of a file");
        assert_eq!(of("Progman", r"c:\windows\explorer.exe"), None, "the desktop");
        assert_eq!(of("#32770", r"c:\tools\setup.exe"), Some(GlassApp::Others));
        assert_eq!(of("ConsoleWindowClass", r"c:\windows\system32\cmd.exe"), Some(GlassApp::Terminal));
        assert_eq!(of("ApplicationFrameWindow", r"c:\windows\immersivecontrolpanel\systemsettings.exe"), Some(GlassApp::Settings));
        assert_eq!(of("ApplicationFrameWindow", r"c:\windows\system32\applicationframehost.exe"), None, "not known yet");
        assert_eq!(of("Tauri Window", r"c:\x\windows-all-in-one-utility.exe"), None);
        assert_eq!(of("Any", ""), None, "it runs with more rights than we have");
    }
    #[test]
    fn nothing_is_chosen_unless_asked_for() {
        assert!(Which::default().windows().is_empty());
    }
    #[test]
    fn windows_that_were_not_changed_are_left_alone() {
        unsafe {
            let h = CreateWindowExW(WS_EX_LAYERED, w!("STATIC"), w!(""), WS_POPUP, 0, 0, 10, 10, None, None, None, None).unwrap();
            assert!(!thin(id(h), 200), "it was transparent before");
            give_back(id(h));
            assert!(GetWindowLongPtrW(h, GWL_EXSTYLE) & WS_EX_LAYERED.0 as isize != 0);
            assert_eq!(place(id(h)), None, "it is hidden");
            let _ = DestroyWindow(h);
        }
    }
    #[test]
    fn a_changed_window_gets_its_style_back() {
        unsafe {
            let h = CreateWindowExW(WINDOW_EX_STYLE(0), w!("STATIC"), w!(""), WS_POPUP, 0, 0, 10, 10, None, None, None, None).unwrap();
            let style = || GetWindowLongPtrW(h, GWL_EXSTYLE);
            let was = style();
            assert!(thin(id(h), 200) && thin(id(h), 210), "and again with another strength");
            let mut a = 0;
            GetLayeredWindowAttributes(h, None, Some(&mut a), None).unwrap();
            assert_eq!(a, 210);
            give_back(id(h));
            assert_eq!(style(), was);
            assert!(!marked(h));
            let _ = DestroyWindow(h);
        }
    }
}
