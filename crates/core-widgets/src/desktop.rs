// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Installing, starting, stopping and configuring Smooth.
//!
//! Everything goes through Smooth's own command line (`--try`, `--install`,
//! `--quit`, `--restore`, `--uninstall`). It is always started with the
//! user's ordinary rights: its program file is one any program of the user
//! can change, so it must never run as administrator.

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use core_system::StartupManager;
use core_system::user_process::{self, UserProcess};
use serde::Serialize;
use serde_json::{Map, Value as Json};

use crate::preview::{self, Rendering};
use crate::{Support, WidgetError, options, release, support};

/// Name of Smooth's startup entry, the same one its own settings use.
const STARTUP_NAME: &str = "Smooth";
const UNINSTALL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Smooth";

/// The accent of Windows as it is installed.
const DEFAULT_ACCENT: &str = "#0078d4";

const START_TIME: Duration = Duration::from_secs(12);
const INSTALL_TIME: Duration = Duration::from_secs(40);
/// Smooth gives Explorer two seconds to bring the taskbar back.
const QUIT_TIME: Duration = Duration::from_secs(12);
const TASKBAR_TIME: Duration = Duration::from_secs(4);

/// How Smooth is started.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    /// Beside the Windows taskbar; hides nothing and takes no keys.
    Trial,
    /// In place of the taskbar, as set in its settings.
    Full,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub support: Support,
    pub windows_build: Option<u32>,
    /// A laptop or tablet: battery and power saving matter there.
    pub has_battery: bool,
    /// The program is here, so it can be tried and its widgets shown.
    pub downloaded: bool,
    pub installed: bool,
    /// Version Windows lists for the installed copy.
    pub version: Option<String>,
    /// Version this app would install, and its download size.
    pub offered_version: &'static str,
    pub download_bytes: u64,
    pub running: bool,
    /// Running beside the taskbar from the downloaded file, not installed.
    pub trial: bool,
    /// Smooth has hidden the Windows taskbar.
    pub taskbar_hidden: bool,
    pub start_with_windows: bool,
    pub options: Option<Map<String, Json>>,
    /// Why the settings can't be shown.
    pub options_error: Option<String>,
}

/// Smooth as it is on this PC, for the signed-in user.
#[derive(Debug, Clone)]
pub struct Desktop {
    /// Where `--install` puts it.
    installed: PathBuf,
    /// The verified download.
    download: PathBuf,
    /// Smooth's data folder.
    data: PathBuf,
}

impl Desktop {
    /// `cache` is a folder of this app for the downloaded file.
    pub fn new(cache: &Path) -> Result<Self, WidgetError> {
        let local = imp::local_app_data()
            .ok_or_else(|| desktop_error("couldn't find your AppData folder"))?;
        Ok(Self {
            installed: local.join(r"Programs\Smooth\smooth.exe"),
            download: cache.join(format!("smooth-{}.exe", release::VERSION)),
            data: local.join("Smooth"),
        })
    }

    fn settings_file(&self) -> PathBuf {
        self.data.join("config.toml")
    }

    pub fn is_installed(&self) -> bool {
        self.installed.is_file()
    }

    /// The process that runs now, if any.
    pub fn process(&self) -> Option<u32> {
        imp::process_of(&self.data)
    }

    fn is_trial(&self, pid: u32) -> bool {
        imp::program_of(pid).is_some_and(|path| {
            path.to_string_lossy()
                .eq_ignore_ascii_case(&self.download.to_string_lossy())
        })
    }

    /// Smooth writes this file before it hides the taskbar and deletes it once
    /// the taskbar is back.
    fn taskbar_hidden(&self) -> bool {
        self.data.join("taskbar.txt").exists()
    }

    pub fn status(&self) -> Status {
        let process = self.process();
        let installed = self.is_installed();
        let (options, options_error) = match options::read(&self.settings_file()) {
            Ok(options) => (Some(options), None),
            Err(error) => (None, Some(error.to_string())),
        };
        Status {
            support: support(),
            windows_build: core_system::os::windows_build(),
            has_battery: core_system::os::has_battery(),
            downloaded: release::seems_ready(&self.download),
            installed,
            version: installed
                .then(|| core_system::os::current_user_string(UNINSTALL_KEY, "DisplayVersion"))
                .flatten(),
            offered_version: release::VERSION,
            download_bytes: release::SIZE,
            running: process.is_some(),
            trial: process.is_some_and(|pid| self.is_trial(pid)),
            taskbar_hidden: self.taskbar_hidden(),
            start_with_windows: installed
                && StartupManager::new().user_entry_enabled(STARTUP_NAME) == Some(true),
            options,
            options_error,
        }
    }

    /// Whether the verified download is there already.
    pub fn is_downloaded(&self) -> bool {
        release::is_ready(&self.download)
    }

    /// Downloads Smooth, verified, without starting it.
    pub fn download(&self, progress: &mut dyn FnMut(f32)) -> Result<(), WidgetError> {
        if support() == Support::None {
            return Err(desktop_error("this version of Windows can't run it"));
        }
        release::fetch(&self.download, progress)
    }

    /// The real widgets as pictures. `accent` is `#rrggbb`, or `windows` for
    /// the accent colour of Windows.
    pub fn render(&self, dark: bool, accent: &str) -> Result<Rendering, WidgetError> {
        self.check_download()?;
        let windows;
        let accent = if accent == "windows" {
            windows = core_system::os::accent_colour().unwrap_or_else(|| DEFAULT_ACCENT.to_owned());
            &windows
        } else {
            accent
        };
        let folder = self.download.with_file_name("preview");
        preview::render(&self.download, &folder, dark, accent)
    }

    /// Installs the downloaded build for this user and starts it in place of
    /// the taskbar. An existing installation is never overwritten: it may be
    /// newer.
    pub fn install(&self) -> Result<(), WidgetError> {
        if self.is_installed() {
            return self.start(Mode::Full);
        }
        self.stop()?;
        self.check_download()?;
        let code = run(&self.download, "--install")?
            .wait(millis(INSTALL_TIME))
            .ok_or_else(|| desktop_error("installing took too long"))?;
        if code != 0 || !self.is_installed() {
            return Err(desktop_error("Smooth couldn't install itself"));
        }
        // It starts the installed copy by itself.
        self.wait_for_start(None)
    }

    /// Starts it, replacing a copy that runs in the other mode.
    pub fn start(&self, mode: Mode) -> Result<(), WidgetError> {
        if let Some(pid) = self.process() {
            if self.is_trial(pid) == (mode == Mode::Trial) {
                return Ok(());
            }
            self.stop()?;
        }
        let started = match mode {
            Mode::Trial => {
                self.check_download()?;
                run(&self.download, "--try")?
            }
            Mode::Full if self.is_installed() => {
                user_process::spawn(&self.installed, &[]).map_err(cannot_start)?
            }
            Mode::Full => return Err(desktop_error("it isn't installed yet")),
        };
        self.wait_for_start(Some(&started))
    }

    /// The file sits in a folder of the user, so it is checked before each use.
    fn check_download(&self) -> Result<(), WidgetError> {
        if self.is_downloaded() {
            Ok(())
        } else {
            Err(WidgetError::Checksum)
        }
    }

    fn wait_for_start(&self, started: Option<&UserProcess>) -> Result<(), WidgetError> {
        let since = Instant::now();
        loop {
            if let Some(pid) = self.process() {
                if user_process::unexpectedly_elevated(pid) {
                    let _ = self.stop();
                    return Err(desktop_error(
                        "it started with administrator rights, which isn't safe, so it was closed again",
                    ));
                }
                return Ok(());
            }
            if started.is_some_and(|process| process.wait(0).is_some()) {
                return Err(desktop_error("it closed again right after starting"));
            }
            if since.elapsed() > START_TIME {
                return Err(desktop_error("it didn't start in time"));
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }

    /// Ends it and makes sure the Windows taskbar is back.
    pub fn stop(&self) -> Result<(), WidgetError> {
        if self.process().is_some() {
            run(&self.any_copy()?, "--quit")?.wait(millis(QUIT_TIME));
            if !wait_until(QUIT_TIME, || self.process().is_none()) {
                return Err(desktop_error(
                    "Smooth doesn't answer; end it in Task Manager",
                ));
            }
        }
        // Smooth and its guard both put the taskbar back; this is the third net.
        if self.taskbar_hidden() && !wait_until(TASKBAR_TIME, || !self.taskbar_hidden()) {
            self.restore_taskbar()?;
        }
        Ok(())
    }

    fn restore_taskbar(&self) -> Result<(), WidgetError> {
        run(&self.any_copy()?, "--restore")?.wait(millis(QUIT_TIME));
        if self.taskbar_hidden() {
            return Err(desktop_error(
                "the Windows taskbar didn't come back yet; restart Windows Explorer in Task Manager",
            ));
        }
        Ok(())
    }

    /// A copy that can talk to the running one, wherever that was started from.
    fn any_copy(&self) -> Result<PathBuf, WidgetError> {
        if self.is_installed() {
            return Ok(self.installed.clone());
        }
        if self.is_downloaded() {
            return Ok(self.download.clone());
        }
        self.process()
            .and_then(imp::program_of)
            .ok_or_else(|| desktop_error("Smooth's program file is missing"))
    }

    /// Opens the settings window of the running copy.
    pub fn open_settings(&self) -> Result<(), WidgetError> {
        if self.process().is_none() {
            return Err(desktop_error("turn it on first"));
        }
        user_process::spawn(&self.any_copy()?, &[])
            .map(drop)
            .map_err(cannot_start)
    }

    /// Changes settings. Smooth reads them only when it starts and saves its
    /// own on the way out, so a running copy is stopped first and started
    /// again after, also when the change fails.
    pub fn configure(&self, patch: &Map<String, Json>) -> Result<(), WidgetError> {
        let mode = self.process().map(|pid| {
            if self.is_trial(pid) {
                Mode::Trial
            } else {
                Mode::Full
            }
        });
        if mode == Some(Mode::Full) && !self.is_installed() {
            return Err(desktop_error(
                "this copy of Smooth wasn't installed by the app; change it in its own settings",
            ));
        }
        self.stop()?;
        let written = options::write(&self.settings_file(), patch);
        if let Some(mode) = mode {
            self.start(mode)?;
        }
        written
    }

    /// Whether Windows starts it at sign-in. Turning it off keeps the entry
    /// and only marks it disabled, as Task Manager does.
    pub fn set_start_with_windows(&self, on: bool) -> Result<(), WidgetError> {
        let startup = StartupManager::new();
        let entry = startup.user_entry_enabled(STARTUP_NAME);
        if on && !self.is_installed() {
            return Err(desktop_error("it isn't installed yet"));
        }
        let result = match (on, entry) {
            (true, None) => startup
                .add(STARTUP_NAME, &format!("\"{}\"", self.installed.display()))
                .map(drop),
            (false, None) => Ok(()),
            (on, Some(_)) => startup.set_enabled(&format!("hkcu-run:{STARTUP_NAME}"), on),
        };
        result.map_err(|error| desktop_error(error.to_string()))
    }

    /// Opens Smooth's own uninstaller. It asks before it removes anything and
    /// whether to delete its notes and lists too.
    pub fn uninstall(&self) -> Result<(), WidgetError> {
        if !self.is_installed() {
            return Err(desktop_error("it isn't installed"));
        }
        run(&self.installed, "--uninstall").map(drop)
    }
}

fn desktop_error(text: impl Into<String>) -> WidgetError {
    WidgetError::Desktop(text.into())
}

fn cannot_start(error: String) -> WidgetError {
    desktop_error(format!("couldn't start Smooth: {error}"))
}

fn run(exe: &Path, switch: &str) -> Result<UserProcess, WidgetError> {
    user_process::spawn(exe, &[switch]).map_err(cannot_start)
}

fn millis(time: Duration) -> u32 {
    time.as_millis() as u32
}

fn wait_until(time: Duration, done: impl Fn() -> bool) -> bool {
    let since = Instant::now();
    while !done() {
        if since.elapsed() > time {
            return false;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    true
}

#[cfg(windows)]
mod imp {
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    use std::path::{Path, PathBuf};

    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Com::CoTaskMemFree;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
    };
    use windows_sys::Win32::UI::Shell::{FOLDERID_LocalAppData, SHGetKnownFolderPath};
    use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, GetWindowThreadProcessId};

    /// Asked of Windows, not of an environment variable.
    pub fn local_app_data() -> Option<PathBuf> {
        unsafe {
            let mut text = std::ptr::null_mut();
            let result =
                SHGetKnownFolderPath(&FOLDERID_LocalAppData, 0, std::ptr::null_mut(), &mut text);
            let path = (result >= 0 && !text.is_null()).then(|| {
                let length = (0..).take_while(|&at| *text.add(at) != 0).count();
                std::ffi::OsString::from_wide(std::slice::from_raw_parts(text, length)).into()
            });
            CoTaskMemFree(text.cast_const().cast());
            path
        }
    }

    /// Smooth has one hidden window, titled with its data folder.
    pub fn process_of(data: &Path) -> Option<u32> {
        let class: Vec<u16> = "SmoothShellHost\0".encode_utf16().collect();
        let title: Vec<u16> = data.as_os_str().encode_wide().chain([0]).collect();
        let mut pid = 0;
        unsafe {
            let window = FindWindowW(class.as_ptr(), title.as_ptr());
            if window.is_null() {
                return None;
            }
            GetWindowThreadProcessId(window, &mut pid);
        }
        (pid != 0).then_some(pid)
    }

    pub fn program_of(pid: u32) -> Option<PathBuf> {
        unsafe {
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if process.is_null() {
                return None;
            }
            let mut buffer = [0u16; 1024];
            let mut length = buffer.len() as u32;
            let ok = QueryFullProcessImageNameW(process, 0, buffer.as_mut_ptr(), &mut length);
            CloseHandle(process);
            (ok != 0).then(|| std::ffi::OsString::from_wide(&buffer[..length as usize]).into())
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use std::path::{Path, PathBuf};

    pub fn local_app_data() -> Option<PathBuf> {
        None
    }
    pub fn process_of(_data: &Path) -> Option<u32> {
        None
    }
    pub fn program_of(_pid: u32) -> Option<PathBuf> {
        None
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    /// Nothing is installed or running in an empty folder.
    fn empty() -> Desktop {
        let folder = std::env::temp_dir().join(format!("aio-desktop-{}", std::process::id()));
        Desktop {
            installed: folder.join("installed.exe"),
            download: folder.join("download.exe"),
            data: folder,
        }
    }

    #[test]
    fn reports_a_pc_without_it() {
        let status = empty().status();
        assert!(!status.installed && !status.running && !status.trial);
        assert!(!status.taskbar_hidden && !status.start_with_windows);
        assert_eq!(status.options.unwrap()["replaceTaskbar"], true);
    }

    #[test]
    fn never_runs_a_file_that_is_missing_or_not_the_published_one() {
        let desktop = empty();
        assert!(desktop.start(Mode::Full).is_err());
        assert!(matches!(
            desktop.start(Mode::Trial),
            Err(WidgetError::Checksum)
        ));
        assert!(matches!(desktop.install(), Err(WidgetError::Checksum)));
        assert!(desktop.set_start_with_windows(true).is_err());
        assert!(desktop.uninstall().is_err());
        assert!(desktop.stop().is_ok(), "nothing to stop");
    }

    #[test]
    fn finds_the_folders_and_programs_of_this_user() {
        assert!(imp::local_app_data().is_some_and(|path| path.is_dir()));
        assert_eq!(
            imp::program_of(std::process::id()),
            std::env::current_exe().ok()
        );
    }
}
