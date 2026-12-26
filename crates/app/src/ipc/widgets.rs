// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! IPC commands for the Widgets section (Smooth, see docs/widgets.md).
//!
//! None of this needs administrator rights, and Smooth never gets them. Every
//! change is recorded in the audit log.

use std::sync::Mutex;

use base64::Engine;
use core_model::{AuditOutcome, Privilege};
use core_widgets::desktop::{Desktop, Mode, Status};
use core_widgets::release;
use serde_json::{Map, Value, json};
use tauri::{AppHandle, Manager};

use crate::audit::AuditService;
use crate::jobs::{self, Jobs};

/// Held while Smooth is started, stopped or changed: one thing at a time.
#[derive(Default)]
pub struct WidgetState {
    busy: Mutex<()>,
    /// Held while the preview is drawn.
    drawing: Mutex<()>,
}

fn desktop(app: &AppHandle) -> Result<Desktop, String> {
    Desktop::new(&crate::data_dir(app).join("widgets")).map_err(|error| error.to_string())
}

/// Runs one change off the UI thread, records it, and answers with the new
/// state.
async fn change(
    app: AppHandle,
    operation: &'static str,
    detail: String,
    work: impl FnOnce(&AppHandle, &Desktop) -> Result<(), String> + Send + 'static,
) -> Result<Status, String> {
    jobs::blocking(move || {
        let state = app.state::<WidgetState>();
        let _guard = state
            .busy
            .try_lock()
            .map_err(|_| "Widgets are still busy with the last change.".to_owned())?;
        let desktop = desktop(&app)?;
        let result = work(&app, &desktop);
        let audit = app.state::<AuditService>();
        audit.record(
            operation,
            "end",
            Privilege::Standard,
            match &result {
                Ok(()) => AuditOutcome::Success,
                Err(_) => AuditOutcome::Failure,
            },
            audit.hash_path(operation),
            "medium",
            match &result {
                Ok(()) => detail,
                Err(error) => format!("{detail}: {error}"),
            },
        );
        result.map(|()| desktop.status())
    })
    .await
}

/// Downloads Smooth when it isn't there yet, with progress in the
/// notification center.
fn download(app: &AppHandle, desktop: &Desktop) -> Result<(), String> {
    let job = app
        .state::<Jobs>()
        .begin(app, "widgets", "Download widgets");
    let result = desktop.download(&mut |share| {
        job.progress(Some(share * 100.0), "Downloading Smooth from GitHub");
    });
    match &result {
        Ok(()) => job.finish(
            true,
            format!("Smooth {} is downloaded and verified.", release::VERSION),
            None,
        ),
        Err(error) => job.finish(false, error.to_string(), None),
    }
    result.map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn widgets_status(app: AppHandle) -> Result<Status, String> {
    jobs::blocking(move || Ok(desktop(&app)?.status())).await
}

/// Downloads Smooth without starting it, to show its widgets.
#[tauri::command]
pub async fn widgets_download(app: AppHandle) -> Result<Status, String> {
    let detail = format!("Downloaded Smooth {}", release::VERSION);
    change(app, "widgets.download", detail, |app, desktop| {
        if desktop.is_downloaded() {
            return Ok(());
        }
        download(app, desktop)
    })
    .await
}

/// The real widgets in one look: their layout, and each picture as a data URL.
#[tauri::command]
pub async fn widgets_render(app: AppHandle, dark: bool, accent: String) -> Result<Value, String> {
    jobs::blocking(move || {
        let state = app.state::<WidgetState>();
        let _guard = state
            .drawing
            .lock()
            .map_err(|_| "The preview can't be drawn.".to_owned())?;
        let drawn = desktop(&app)?
            .render(dark, &accent)
            .map_err(|error| error.to_string())?;
        let encode = base64::engine::general_purpose::STANDARD;
        let images: Map<String, Value> = drawn
            .pictures
            .into_iter()
            .map(|(name, png)| {
                let url = format!("data:image/png;base64,{}", encode.encode(png));
                (name, Value::from(url))
            })
            .collect();
        Ok(json!({ "layers": drawn.layers, "images": images }))
    })
    .await
}

/// Turns the widgets on: `trial` beside the Windows taskbar, otherwise in its
/// place, installing Smooth the first time.
#[tauri::command]
pub async fn widgets_start(app: AppHandle, trial: bool) -> Result<Status, String> {
    let (operation, detail) = if trial {
        ("widgets.try", "Started Smooth beside the taskbar")
    } else {
        ("widgets.start", "Started Smooth in place of the taskbar")
    };
    change(app, operation, detail.to_owned(), move |app, desktop| {
        if (trial || !desktop.is_installed()) && !desktop.is_downloaded() {
            download(app, desktop)?;
        }
        if trial {
            desktop.start(Mode::Trial)
        } else {
            desktop.install()
        }
        .map_err(|error| error.to_string())
    })
    .await
}

/// Turns the widgets off and brings the Windows taskbar back.
#[tauri::command]
pub async fn widgets_stop(app: AppHandle) -> Result<Status, String> {
    change(
        app,
        "widgets.stop",
        "Stopped Smooth and restored the taskbar".to_owned(),
        |_, desktop| desktop.stop().map_err(|error| error.to_string()),
    )
    .await
}

/// Changes Smooth's settings; it restarts for a moment when it is running.
#[tauri::command]
pub async fn widgets_configure(
    app: AppHandle,
    patch: Map<String, Value>,
) -> Result<Status, String> {
    let names: Vec<&str> = patch.keys().map(String::as_str).collect();
    let detail = format!("Changed widget settings: {}", names.join(", "));
    change(app, "widgets.configure", detail, move |_, desktop| {
        desktop.configure(&patch).map_err(|error| error.to_string())
    })
    .await
}

/// Starts the widgets with Windows, or no longer.
#[tauri::command]
pub async fn widgets_autostart(app: AppHandle, enabled: bool) -> Result<Status, String> {
    let detail = format!("Start with Windows: {}", if enabled { "on" } else { "off" });
    change(app, "widgets.autostart", detail, move |_, desktop| {
        desktop
            .set_start_with_windows(enabled)
            .map_err(|error| error.to_string())
    })
    .await
}

/// Opens Smooth's own settings window.
#[tauri::command]
pub async fn widgets_open_settings(app: AppHandle) -> Result<(), String> {
    jobs::blocking(move || {
        desktop(&app)?
            .open_settings()
            .map_err(|error| error.to_string())
    })
    .await
}

/// Opens Smooth's uninstaller, which asks before it removes anything.
#[tauri::command]
pub async fn widgets_uninstall(app: AppHandle) -> Result<Status, String> {
    change(
        app,
        "widgets.uninstall",
        "Opened the uninstaller of Smooth".to_owned(),
        |_, desktop| desktop.uninstall().map_err(|error| error.to_string()),
    )
    .await
}
