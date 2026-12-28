// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Says when monitors are plugged in or out, or the taskbar makes more or
//! less room. Windows tells only top-level windows, so this is one that is
//! never shown, on a thread of its own that sleeps until then. No polling.

use std::sync::mpsc;
use std::time::Duration;

use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, MSG,
    PM_NOREMOVE, PM_REMOVE, PeekMessageW, PostThreadMessageW, RegisterClassW, SPI_SETWORKAREA,
    WM_APP, WM_DISPLAYCHANGE, WM_SETTINGCHANGE, WNDCLASSW, WS_EX_TOOLWINDOW, WS_POPUP,
};
use windows::core::w;

const STOP: u32 = WM_APP + 1;
const CHANGED: u32 = WM_APP + 2;
/// Monitors take a moment to settle, and report more than once.
const SETTLE: Duration = Duration::from_millis(600);

/// A running watcher; dropping it stops the thread.
pub struct Watcher {
    thread_id: u32,
}

impl Watcher {
    pub fn start(changed: impl Fn() + Send + 'static) -> Option<Self> {
        let (ready, started) = mpsc::channel();
        std::thread::Builder::new()
            .name("keyboard-screens".to_owned())
            .spawn(move || run(&changed, &ready))
            .ok()?;
        started.recv().ok().map(|thread_id| Self { thread_id })
    }
}

/// Not joined: the thread may be moving windows, which waits for the main
/// thread, and that is where this can be dropped from.
impl Drop for Watcher {
    fn drop(&mut self) {
        // Safe: posts a plain message to our own thread.
        let _ = unsafe { PostThreadMessageW(self.thread_id, STOP, WPARAM(0), LPARAM(0)) };
    }
}

unsafe extern "system" fn notice(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    let work_area = message == WM_SETTINGCHANGE && w.0 == SPI_SETWORKAREA.0 as usize;
    if message == WM_DISPLAYCHANGE || work_area {
        // Safe: a plain message to the thread that runs this procedure.
        let _ = unsafe { PostThreadMessageW(GetCurrentThreadId(), CHANGED, WPARAM(0), LPARAM(0)) };
    }
    // Safe: the arguments Windows passed in.
    unsafe { DefWindowProcW(window, message, w, l) }
}

fn run(changed: &dyn Fn(), ready: &mpsc::Sender<u32>) {
    let class = w!("UtilityKeyboardScreens");
    // Safe: the class name and procedure live as long as the program.
    // Registering it a second time fails and changes nothing.
    unsafe {
        RegisterClassW(&WNDCLASSW {
            lpfnWndProc: Some(notice),
            lpszClassName: class,
            ..Default::default()
        });
    }
    // Safe: a window that is never shown, used and destroyed on this thread.
    let Ok(window) = (unsafe {
        CreateWindowExW(
            WS_EX_TOOLWINDOW,
            class,
            w!(""),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            None,
            None,
        )
    }) else {
        return;
    };
    let mut message = MSG::default();
    // Safe: the message loop of this thread. The first call makes the queue
    // exist before anyone posts to it.
    unsafe {
        let _ = PeekMessageW(&mut message, None, 0, 0, PM_NOREMOVE);
        let _ = ready.send(GetCurrentThreadId());
        while GetMessageW(&mut message, None, 0, 0).0 > 0 {
            match message.message {
                STOP => break,
                CHANGED => {
                    std::thread::sleep(SETTLE);
                    while PeekMessageW(&mut message, None, CHANGED, CHANGED, PM_REMOVE).as_bool() {}
                    changed();
                }
                _ => {
                    DispatchMessageW(&message);
                }
            }
        }
        let _ = DestroyWindow(window);
    }
}
