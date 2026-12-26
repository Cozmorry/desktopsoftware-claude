// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The real Smooth, end to end: download, trial, install, settings, startup
//! entry, stop. It replaces the taskbar, so it only runs on CI.
#![cfg(windows)]

use core_widgets::desktop::{Desktop, Mode};
use serde_json::json;

#[test]
fn installs_configures_and_gives_the_taskbar_back() {
    if std::env::var_os("CI").is_none() {
        eprintln!("skipped: this test replaces the taskbar, so it only runs on CI");
        return;
    }
    let cache = std::env::temp_dir().join("aio-smooth-live");
    let desktop = Desktop::new(&cache).unwrap();
    let mut seen = 0.0;
    desktop.download(&mut |share| seen = share).unwrap();
    assert_eq!(seen, 1.0, "the pinned size is the real one");

    let drawn = desktop.render(true, "#8c7bff").unwrap();
    for view in ["home", "start", "quick", "bar/status", "palette"] {
        assert!(drawn.layers.get(view).is_some(), "{view}");
    }
    assert!(
        drawn
            .pictures
            .values()
            .all(|png| png.starts_with(b"\x89PNG"))
    );

    desktop.start(Mode::Trial).unwrap();
    let status = desktop.status();
    assert!(status.running && status.trial && !status.installed);
    assert!(!status.taskbar_hidden, "a trial hides nothing");

    desktop.install().unwrap();
    let status = desktop.status();
    assert!(status.running && !status.trial && status.installed);
    assert_eq!(
        status.version.as_deref(),
        Some(core_widgets::release::VERSION)
    );

    let patch = json!({ "edge": "top", "theme": "light", "iconSize": 20 });
    desktop.configure(patch.as_object().unwrap()).unwrap();
    let status = desktop.status();
    assert!(status.running, "it is back after a change");
    // Smooth has read the file, and writes it again when it ends.
    desktop.set_start_with_windows(true).unwrap();
    assert!(desktop.status().start_with_windows);
    desktop.set_start_with_windows(false).unwrap();
    assert!(!desktop.status().start_with_windows);

    desktop.stop().unwrap();
    let status = desktop.status();
    assert!(!status.running && !status.taskbar_hidden);
    let options = status.options.unwrap();
    assert_eq!(options["edge"], "top");
    assert_eq!(options["theme"], "light");
    assert_eq!(options["iconSize"], 20.0);
}
