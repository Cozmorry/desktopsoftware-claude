// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Pictures of the real widgets for the pages of this app.
//!
//! Smooth can paint its views into files without opening a window
//! (`--render layers`): each widget on a transparent ground, with its place,
//! corner radius and colours in `layers.json`. The data in them is sample
//! data that comes with Smooth.

use std::collections::BTreeMap;
use std::path::Path;

use core_system::user_process;
use serde::Serialize;
use serde_json::Value as Json;

use crate::WidgetError;

const VIEWS: &[&str] = &[
    "bar",
    "home",
    "notes",
    "month",
    "start",
    "quick",
    "clips",
    "weather",
    "sound",
    "widget-cpu",
    "widget-memory",
    "widget-disk",
    "widget-taskmanager",
    "widget-batteries",
    "widget-voice",
    "widget-search",
    "widget-downloads",
    "widget-downloads-many",
    "note",
];
/// Sharp on high-DPI screens, and still under a megabyte in all.
const SCALE: &str = "scale=1.5";
const TIME_MS: u32 = 30_000;
/// The largest view is far below this.
const MAX_PICTURE: u64 = 4 * 1024 * 1024;

/// The widgets in one look.
#[derive(Debug, Clone, Serialize)]
pub struct Rendering {
    /// `layers.json` as Smooth wrote it.
    pub layers: Json,
    /// The pictures it names, as PNG bytes.
    #[serde(skip)]
    pub pictures: BTreeMap<String, Vec<u8>>,
}

fn failed(text: impl std::fmt::Display) -> WidgetError {
    WidgetError::Desktop(format!("couldn't draw the widgets: {text}"))
}

/// Every `file` in the layers. Names with a path in them are refused: the
/// folder belongs to the user, and this app may be elevated.
fn picture_names(layers: &Json) -> Result<Vec<&str>, WidgetError> {
    let mut names = Vec::new();
    for layer in layers
        .as_object()
        .ok_or_else(|| failed("no layers"))?
        .values()
    {
        let sprites = layer.get("sprites").and_then(Json::as_array);
        for item in std::iter::once(layer).chain(sprites.into_iter().flatten()) {
            if let Some(name) = item.get("file").and_then(Json::as_str) {
                let plain = name.ends_with(".png")
                    && name
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.'));
                if !plain || name.contains("..") {
                    return Err(failed("unexpected file name"));
                }
                names.push(name);
            }
        }
    }
    Ok(names)
}

fn load(folder: &Path) -> Result<Rendering, WidgetError> {
    let text = std::fs::read_to_string(folder.join("layers.json")).map_err(failed)?;
    let layers: Json = serde_json::from_str(&text).map_err(failed)?;
    let mut pictures = BTreeMap::new();
    for name in picture_names(&layers)? {
        let path = folder.join(name);
        if path.metadata().map_err(failed)?.len() > MAX_PICTURE {
            return Err(failed("a picture is too large"));
        }
        pictures.insert(name.to_owned(), std::fs::read(path).map_err(failed)?);
    }
    Ok(Rendering { layers, pictures })
}

/// What the pictures depend on.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Look<'a> {
    pub dark: bool,
    /// `#rrggbb`.
    pub accent: &'a str,
    /// Show the battery of the sample data.
    pub battery: bool,
}

/// Paints the widgets with `exe`. The last look stays in `folder`, so opening
/// the page again takes no time.
pub(crate) fn render(exe: &Path, folder: &Path, look: Look) -> Result<Rendering, WidgetError> {
    let hex = look.accent.strip_prefix('#').unwrap_or_default();
    if hex.len() != 6 || !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(failed("invalid accent colour"));
    }
    let key = format!(
        "{} {} {} {}",
        env!("CARGO_PKG_VERSION"),
        if look.dark { "dark" } else { "light" },
        if look.battery { "battery" } else { "desktop" },
        hex.to_ascii_lowercase()
    );
    let key_file = folder.join("key.txt");
    if std::fs::read_to_string(&key_file).is_ok_and(|text| text == key)
        && let Ok(rendering) = load(folder)
    {
        return Ok(rendering);
    }

    let _ = std::fs::remove_file(&key_file);
    std::fs::create_dir_all(folder).map_err(failed)?;
    let folder_text = folder
        .to_str()
        .ok_or_else(|| failed("unusual folder name"))?;
    let accent = format!("accent=#{hex}");
    let mut args = vec!["--render", "layers", folder_text];
    args.extend(VIEWS);
    args.extend([accent.as_str(), SCALE]);
    if !look.dark {
        args.push("light");
    }
    if !look.battery {
        args.push("desktop");
    }
    match user_process::spawn(exe, &args)
        .map_err(failed)?
        .wait(TIME_MS)
    {
        Some(0) => {}
        Some(code) => return Err(failed(format!("Smooth ended with {code}"))),
        None => return Err(failed("it took too long")),
    }
    let rendering = load(folder)?;
    let _ = std::fs::write(key_file, key);
    Ok(rendering)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn finds_the_pictures_of_views_and_sprites() {
        let layers = json!({
            "home": {"file": "1.png", "sprites": []},
            "bar/apps": {"file": "0apps.png", "sprites": [{"file": "0apps-1.png"}]},
            "palette": {"accent": [1, 1, 1, 1]},
        });
        assert_eq!(
            picture_names(&layers).unwrap(),
            ["0apps.png", "0apps-1.png", "1.png"]
        );
    }

    #[test]
    fn refuses_names_that_leave_the_folder() {
        for name in [r"..\secret.png", "C:/x.png", "..png", "a.txt"] {
            assert!(
                picture_names(&json!({"x": {"file": name}})).is_err(),
                "{name}"
            );
        }
    }

    #[test]
    fn checks_the_accent_before_it_runs_anything() {
        let missing = Path::new("C:/none/smooth.exe");
        for accent in ["", "red", "#12345", "#12345g", "#8c7bff light"] {
            let look = Look {
                dark: true,
                accent,
                battery: false,
            };
            assert!(render(missing, Path::new("C:/none"), look).is_err());
        }
    }
}
