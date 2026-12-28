// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The thread itself. Everything here is called on it, one after the other:
//! the notices about windows, the hook and the requests of the widgets.

use std::cell::RefCell;
use std::os::windows::ffi::OsStrExt;
use std::path::PathBuf;
use std::ptr::{null, null_mut};
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
};
use windows_sys::Win32::Security::{
    GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation, TOKEN_MANDATORY_LABEL,
    TOKEN_QUERY, TokenIntegrityLevel,
};
use windows_sys::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};
use windows_sys::Win32::System::Threading::{
    GetCurrentProcessId, GetCurrentThread, OpenProcess, OpenProcessToken,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, SetThreadPriority,
    THREAD_PRIORITY_HIGHEST,
};
use windows_sys::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook, UnhookWinEvent};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYEVENTF_KEYUP,
    SendInput, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
};
use windows_sys::Win32::UI::WindowsAndMessaging::*;

use super::filter::{Filter, Held, Wants};
use super::{Answer, HELPER, Passed, is_full_screen};

/// How long the widgets may take for an answer. After that the key goes to
/// Windows. Their thread for keys does nothing else, so it answers in less
/// than a millisecond.
const PATIENCE: u32 = 40;
/// So often without an answer in a row, and they are left alone until another
/// window comes to the front.
const GIVE_UP: u8 = 3;
/// How long after a shortcut the widgets may ask for a window in front.
const REQUEST_TIME: Duration = Duration::from_millis(1500);
/// The mark on keys that are only there to keep a menu closed. The widgets use
/// it, too.
const MARK: usize = 0x534d_4f4f;
/// A key that means nothing to anybody.
const NOTHING: u16 = 0xE8;

/// Closed when dropped.
struct Owned(HANDLE);

impl Drop for Owned {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

/// The widgets, ready to answer keys.
struct Widgets {
    window: HWND,
    pid: u32,
    integrity: u32,
    /// Ends when they do.
    process: Owned,
}

/// The window in front, of a program above the widgets.
struct Front {
    window: HWND,
    full_screen: bool,
    /// Hears when it changes its size; none for our own window.
    moves: HWINEVENTHOOK,
}

struct Helper {
    program: PathBuf,
    data: Vec<u16>,
    integrity: u32,
    key_message: u32,
    ask_message: u32,
    widgets: Option<Widgets>,
    front: Option<Front>,
    hook: HHOOK,
    filter: Filter,
    unanswered: u8,
    /// When a key was handed over last.
    handed: Option<Instant>,
    /// Something has changed; look again once all messages are read.
    look: bool,
}

thread_local! {
    static HELPER_STATE: RefCell<Option<Helper>> = const { RefCell::new(None) };
}

/// Runs `work` with the helper, unless it is busy in this very moment.
fn with<T>(work: impl FnOnce(&mut Helper) -> T) -> Option<T> {
    HELPER_STATE.with(|state| Some(work(state.try_borrow_mut().ok()?.as_mut()?)))
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

pub fn run(program: PathBuf, data: PathBuf) {
    unsafe {
        let class = wide(HELPER);
        let wanted = WNDCLASSW {
            lpfnWndProc: Some(window_proc),
            lpszClassName: class.as_ptr(),
            ..Default::default()
        };
        RegisterClassW(&wanted);
        let ask_message = RegisterWindowMessageW(wide("UtilityWidgetKeysAsk").as_ptr());
        let key_message = RegisterWindowMessageW(wide("SmoothShellKey").as_ptr());
        let Some(integrity) = integrity(GetCurrentProcessId()) else {
            return;
        };
        if ask_message == 0 || key_message == 0 {
            return;
        }
        HELPER_STATE.set(Some(Helper {
            program,
            data: data.as_os_str().encode_wide().chain([0]).collect(),
            integrity,
            key_message,
            ask_message,
            widgets: None,
            front: None,
            hook: null_mut(),
            filter: Filter::default(),
            unanswered: 0,
            handed: None,
            look: true,
        }));
        let window = CreateWindowExW(
            0,
            class.as_ptr(),
            null(),
            0,
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
            null_mut(),
            null_mut(),
            null(),
        );
        if window.is_null() {
            return;
        }
        // The one message an ordinary program may send here.
        ChangeWindowMessageFilterEx(window, ask_message, MSGFLT_ALLOW, null_mut());
        // Another window in front, and the desktop of the lock screen or of a
        // question by Windows.
        for event in [EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_DESKTOPSWITCH] {
            SetWinEventHook(
                event,
                event,
                null_mut(),
                Some(on_event),
                0,
                0,
                WINEVENT_OUTOFCONTEXT,
            );
        }
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
        loop {
            let ended = with(|helper| {
                if std::mem::take(&mut helper.look) {
                    helper.look();
                }
                helper.waits_for()
            })
            .flatten();
            let handles = ended.as_ref().map_or(null(), std::ptr::from_ref);
            let waited = MsgWaitForMultipleObjectsEx(
                u32::from(ended.is_some()),
                handles,
                u32::MAX,
                QS_ALLINPUT,
                MWMO_INPUTAVAILABLE,
            );
            if waited == u32::MAX {
                // Never spin.
                std::thread::sleep(Duration::from_secs(1));
            }
            if ended.is_some() && waited == 0 {
                with(Helper::widgets_ended);
            }
            let mut message = MSG::default();
            while PeekMessageW(&mut message, null_mut(), 0, 0, PM_REMOVE) != 0 {
                DispatchMessageW(&message);
            }
        }
    }
}

unsafe extern "system" fn window_proc(
    window: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let asked = with(|helper| message == helper.ask_message).unwrap_or(false);
    if !asked {
        return unsafe { DefWindowProcW(window, message, wparam, lparam) };
    }
    if wparam == 0 {
        with(|helper| helper.look = true);
        return 0;
    }
    let target = wparam as HWND;
    let allowed = with(|helper| helper.may_bring_forward(target)).unwrap_or(false);
    // Outside of `with`: this may send messages back.
    (allowed && bring_forward(target)).into()
}

unsafe extern "system" fn on_event(
    _hook: HWINEVENTHOOK,
    event: u32,
    window: HWND,
    object: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    with(|helper| match event {
        EVENT_OBJECT_LOCATIONCHANGE => {
            let front = helper.front.as_ref().filter(|front| {
                object == OBJID_WINDOW
                    && front.window == window
                    && front.full_screen != full_screen(window)
            });
            helper.look |= front.is_some();
        }
        EVENT_SYSTEM_DESKTOPSWITCH => {
            // What is released there is never heard of.
            helper.filter = Filter::default();
            helper.look = true;
        }
        _ => {
            helper.unanswered = 0;
            helper.look = true;
        }
    });
}

unsafe extern "system" fn on_key(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    unsafe {
        if code == HC_ACTION as i32 {
            let event = &*(lparam as *const KBDLLHOOKSTRUCT);
            let down = matches!(wparam as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
            if event.dwExtraInfo != MARK
                && let Some(answer) = with(|helper| helper.key(event, down)).flatten()
            {
                if answer.mask {
                    press_nothing();
                }
                if answer.swallow {
                    return 1;
                }
            }
        }
        CallNextHookEx(null_mut(), code, wparam, lparam)
    }
}

impl Helper {
    /// The end of the widgets matters only while there is a hook for them.
    fn waits_for(&self) -> Option<HANDLE> {
        let widgets = self.widgets.as_ref().filter(|_| !self.hook.is_null())?;
        Some(widgets.process.0)
    }

    fn widgets_ended(&mut self) {
        self.widgets = None;
        self.look = true;
    }

    /// Hook or no hook?
    fn look(&mut self) {
        let window = unsafe { GetForegroundWindow() };
        let needed = self.is_above_widgets(window) && self.widgets_want_keys();
        self.watch(needed.then_some(window));
        let on = self.front.as_ref().is_some_and(|front| !front.full_screen);
        unsafe {
            if on && self.hook.is_null() {
                self.filter = Filter::default();
                self.hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(on_key), null_mut(), 0);
            } else if !on && !self.hook.is_null() {
                UnhookWindowsHookEx(self.hook);
                self.hook = null_mut();
            }
        }
    }

    /// Notes the window in front, and hears when it goes to full screen.
    fn watch(&mut self, window: Option<HWND>) {
        if let (Some(front), Some(window)) = (&mut self.front, window)
            && front.window == window
        {
            front.full_screen = !front.moves.is_null() && full_screen(window);
            return;
        }
        if let Some(old) = self.front.take()
            && !old.moves.is_null()
        {
            unsafe { UnhookWinEvent(old.moves) };
        }
        self.front = window.map(|window| unsafe {
            let mut pid = 0;
            let thread = GetWindowThreadProcessId(window, &mut pid);
            // Our own window is no game.
            let own = pid == GetCurrentProcessId();
            let moves = if own {
                null_mut()
            } else {
                SetWinEventHook(
                    EVENT_OBJECT_LOCATIONCHANGE,
                    EVENT_OBJECT_LOCATIONCHANGE,
                    null_mut(),
                    Some(on_event),
                    pid,
                    thread,
                    WINEVENT_OUTOFCONTEXT,
                )
            };
            Front {
                window,
                full_screen: !own && full_screen(window),
                moves,
            }
        });
    }

    /// Whether Windows hides the keys of this window from the widgets, but not
    /// from us.
    fn is_above_widgets(&mut self, window: HWND) -> bool {
        let Some(of_window) = integrity(pid_of(window)) else {
            return false;
        };
        // Most windows are like any other, and that is quickly said.
        if of_window <= SECURITY_MEDIUM || of_window > self.integrity {
            return false;
        }
        self.find_widgets();
        self.widgets
            .as_ref()
            .is_some_and(|widgets| of_window > widgets.integrity)
    }

    fn find_widgets(&mut self) {
        let class = wide("SmoothShellKeys");
        let window =
            unsafe { FindWindowExW(HWND_MESSAGE, null_mut(), class.as_ptr(), self.data.as_ptr()) };
        let pid = pid_of(window);
        if self
            .widgets
            .as_ref()
            .is_some_and(|known| known.window == window && known.pid == pid)
        {
            return;
        }
        self.widgets = None;
        // The window could be anybody's.
        let ours = crate::desktop::program_of(pid)
            .is_some_and(|path| crate::desktop::same(&path, &self.program));
        if !ours {
            return;
        }
        let process = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, pid) };
        if let Some(integrity) = integrity(pid)
            && !process.is_null()
        {
            self.unanswered = 0;
            self.widgets = Some(Widgets {
                window,
                pid,
                integrity,
                process: Owned(process),
            });
        }
    }

    fn wants(&self) -> Wants {
        self.widgets.as_ref().map_or(Wants::default(), |widgets| {
            Wants::from_bits(unsafe { GetWindowLongPtrW(widgets.window, GWLP_USERDATA) })
        })
    }

    fn widgets_want_keys(&self) -> bool {
        self.unanswered < GIVE_UP && self.wants().any()
    }

    /// One key event. `None`: it is not for the widgets, and nothing about it
    /// is kept.
    fn key(&mut self, event: &KBDLLHOOKSTRUCT, down: bool) -> Option<Answer> {
        let front = self.front.as_ref()?;
        if unsafe { GetForegroundWindow() } != front.window {
            return None;
        }
        let key = u8::try_from(event.vkCode).ok()?;
        let held = Held {
            win: is_down(VK_LWIN) || is_down(VK_RWIN),
            alt: is_down(VK_MENU),
            shift: is_down(VK_SHIFT),
            ctrl: is_down(VK_CONTROL),
        };
        let wants = self.wants();
        if !wants.any() {
            self.look = true;
        }
        let found = self.filter.look(key, down, held, wants, event.time)?;
        self.hand_over(Passed {
            key,
            down,
            again: found.again,
            injected: event.flags & LLKHF_INJECTED != 0,
            held,
            time: event.time,
            sent: microseconds(),
        })
    }

    fn hand_over(&mut self, passed: Passed) -> Option<Answer> {
        let window = self.widgets.as_ref()?.window;
        let (wparam, lparam) = passed.pack();
        let mut bits = 0;
        // Blocking: nothing else may come in between while the key waits.
        let sent = unsafe {
            SendMessageTimeoutW(
                window,
                self.key_message,
                wparam,
                lparam,
                SMTO_ABORTIFHUNG | SMTO_BLOCK,
                PATIENCE,
                &mut bits,
            )
        };
        let answer = Answer::from_bits(bits).filter(|_| sent != 0);
        if answer.is_some() {
            self.unanswered = 0;
            self.handed = Some(Instant::now());
        } else {
            self.unanswered += 1;
            self.look |= self.unanswered >= GIVE_UP;
        }
        answer
    }

    /// Only what the widgets can't do themselves, right after a shortcut.
    fn may_bring_forward(&self, target: HWND) -> bool {
        let recent = self
            .handed
            .is_some_and(|time| time.elapsed() < REQUEST_TIME);
        unsafe {
            recent
                && self
                    .front
                    .as_ref()
                    .is_some_and(|front| front.window == GetForegroundWindow())
                && IsWindowVisible(target) != 0
                && GetAncestor(target, GA_ROOT) == target
        }
    }
}

/// Above this are programs that run as administrator, and Windows itself.
const SECURITY_MEDIUM: u32 = 0x2000;

fn bring_forward(target: HWND) -> bool {
    unsafe {
        // Windows lets whoever had the last input choose the window in front.
        // An input that does nothing is one.
        let nothing = INPUT {
            r#type: INPUT_MOUSE,
            ..Default::default()
        };
        SendInput(1, &nothing, size_of::<INPUT>() as i32);
        // The widgets bring back what is minimised, but can't do that with a
        // window of an administrator.
        let above = integrity(pid_of(target)).is_none_or(|level| level > SECURITY_MEDIUM);
        if above && IsIconic(target) != 0 {
            ShowWindowAsync(target, SW_RESTORE);
        }
        SetForegroundWindow(target) != 0
    }
}

fn pid_of(window: HWND) -> u32 {
    let mut pid = 0;
    if !window.is_null() {
        unsafe { GetWindowThreadProcessId(window, &mut pid) };
    }
    pid
}

/// How much a program may do: 0x2000 for an ordinary one, 0x3000 for one that
/// runs as administrator. `None` if Windows doesn't say.
fn integrity(pid: u32) -> Option<u32> {
    if pid == 0 {
        return None;
    }
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let process = Owned(process);
        let mut token = null_mut();
        if OpenProcessToken(process.0, TOKEN_QUERY, &mut token) == 0 {
            return None;
        }
        let token = Owned(token);
        // The label and its SID, in a buffer aligned for them.
        let (mut buffer, mut size) = ([0u64; 16], 0);
        let ok = GetTokenInformation(
            token.0,
            TokenIntegrityLevel,
            buffer.as_mut_ptr().cast(),
            size_of_val(&buffer) as u32,
            &mut size,
        );
        if ok == 0 {
            return None;
        }
        let label = &*buffer.as_ptr().cast::<TOKEN_MANDATORY_LABEL>();
        let count = *GetSidSubAuthorityCount(label.Label.Sid);
        let last = u32::from(count).checked_sub(1)?;
        Some(*GetSidSubAuthority(label.Label.Sid, last))
    }
}

fn full_screen(window: HWND) -> bool {
    unsafe {
        let (mut place, mut info) = (
            RECT::default(),
            MONITORINFO {
                cbSize: size_of::<MONITORINFO>() as u32,
                ..Default::default()
            },
        );
        let monitor = MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST);
        if GetWindowRect(window, &mut place) == 0 || GetMonitorInfoW(monitor, &mut info) == 0 {
            return false;
        }
        let style = GetWindowLongW(window, GWL_STYLE) as u32;
        let framed = style & WS_THICKFRAME != 0 || style & WS_CAPTION == WS_CAPTION;
        let edges = |r: RECT| [r.left, r.top, r.right, r.bottom];
        is_full_screen(
            edges(place),
            edges(info.rcMonitor),
            framed,
            style & WS_POPUP != 0,
            IsZoomed(window) != 0,
        )
    }
}

fn is_down(key: u16) -> bool {
    unsafe { GetAsyncKeyState(key.into()) < 0 }
}

fn press_nothing() {
    let key = |flags| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: NOTHING,
                wScan: 0,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: MARK,
            },
        },
    };
    let keys = [key(0), key(KEYEVENTF_KEYUP)];
    unsafe { SendInput(2, keys.as_ptr(), size_of::<INPUT>() as i32) };
}

/// A clock both programs share. It starts over every hour or so.
fn microseconds() -> u32 {
    let (mut now, mut rate) = (0i64, 0i64);
    unsafe {
        QueryPerformanceCounter(&mut now);
        QueryPerformanceFrequency(&mut rate);
    }
    (i128::from(now) * 1_000_000 / i128::from(rate.max(1))) as u32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_how_much_a_program_may_do() {
        let own = integrity(unsafe { GetCurrentProcessId() }).unwrap();
        assert!([0x2000, 0x2100, 0x3000, 0x4000].contains(&own), "{own:#x}");
        assert_eq!(integrity(0), None);
    }

    #[test]
    fn the_clock_goes_on() {
        let before = microseconds();
        std::thread::sleep(Duration::from_millis(5));
        let passed = microseconds().wrapping_sub(before);
        assert!((4_000..5_000_000).contains(&passed), "{passed}");
    }
}
