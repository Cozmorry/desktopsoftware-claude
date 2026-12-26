// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! Smooth's settings file (`config.toml`).
//!
//! Only the settings listed in [`FIELDS`] are read and written. Everything
//! else in the file, comments included, stays as it is, so settings made in
//! Smooth itself, or added by a newer version, are never lost.

use std::path::Path;

use serde_json::{Map, Value as Json, json};
use toml_edit::{Array, DocumentMut, Item, Table, value};

use crate::WidgetError;

/// What a setting may hold, with Smooth's own default.
enum Kind {
    Switch(bool),
    /// The first choice is the default.
    Choice(&'static [&'static str]),
    /// `#rrggbb`, `windows`, or empty for the colours of the wallpaper.
    Accent,
    IconSize,
    Islands,
    GlassApps,
}

struct Field {
    /// Name used by the page.
    name: &'static str,
    section: &'static str,
    key: &'static str,
    kind: Kind,
}

const fn field(name: &'static str, section: &'static str, key: &'static str, kind: Kind) -> Field {
    Field {
        name,
        section,
        key,
        kind,
    }
}

const FIELDS: &[Field] = &[
    field(
        "theme",
        "look",
        "theme",
        Kind::Choice(&["auto", "dark", "light"]),
    ),
    field(
        "glass",
        "look",
        "glass",
        Kind::Choice(&["live", "wallpaper", "solid"]),
    ),
    field("accent", "look", "accent", Kind::Accent),
    // Ours; the original Smooth ignores it.
    field("glassApps", "look", "glass_apps", Kind::GlassApps),
    field("glassMotion", "look", "glass_motion", Kind::Switch(true)),
    field(
        "motion",
        "look",
        "style",
        Kind::Choice(&["springy", "calm"]),
    ),
    field(
        "size",
        "general",
        "size",
        Kind::Choice(&["normal", "small", "large", "larger"]),
    ),
    field("edge", "bar", "edge", Kind::Choice(&["bottom", "top"])),
    // Ours, too.
    field(
        "startAt",
        "bar",
        "start_at",
        Kind::Choice(&["apps", "pill", "left", "middle", "right"]),
    ),
    field(
        "hide",
        "bar",
        "hide",
        Kind::Choice(&["never", "covered", "always"]),
    ),
    field("iconSize", "bar", "icon_size", Kind::IconSize),
    field("allScreens", "bar", "all_screens", Kind::Switch(true)),
    field(
        "floatingPanels",
        "bar",
        "floating_panels",
        Kind::Switch(false),
    ),
    field("magnify", "bar", "magnify", Kind::Switch(true)),
    field("islands", "bar", "order", Kind::Islands),
    field("music", "home", "media", Kind::Switch(true)),
    field("timer", "home", "timer", Kind::Switch(true)),
    field("stash", "home", "stash", Kind::Switch(true)),
    field("todo", "home", "todo", Kind::Switch(true)),
    field("notifications", "home", "notifications", Kind::Switch(true)),
    field("calendar", "home", "calendar", Kind::Switch(true)),
    field(
        "replaceTaskbar",
        "general",
        "replace_taskbar",
        Kind::Switch(true),
    ),
    field("winKey", "general", "win_key", Kind::Switch(true)),
    field("altTab", "general", "alt_tab", Kind::Switch(true)),
    field("clipboardKey", "general", "clips_key", Kind::Switch(true)),
    field("clipboardHistory", "feeds", "clipboard", Kind::Switch(true)),
];

const ISLANDS: &[&str] = &[
    "status",
    "pill",
    "apps",
    "memory",
    "cpu",
    "disk",
    "network",
    "ai",
    "github",
    "screen-time",
    "wallpaper",
    "tray",
    "show-desktop",
];
/// Programs whose windows can have glass; `others` is everything else.
const GLASS_APPS: &[&str] = &[
    "explorer",
    "settings",
    "notepad",
    "calculator",
    "terminal",
    "others",
];
const DEFAULT_ISLANDS: &[&str] = &["disk", "memory", "cpu", "status", "pill", "apps", "ai"];
/// Smooth puts these back by itself when they are missing.
const FIXED_ISLANDS: &[&str] = &["status", "pill", "apps"];

const DEFAULT_ICON_SIZE: f64 = 26.0;
const ICON_SIZES: std::ops::RangeInclusive<f64> = 16.0..=32.0;

fn is_accent(text: &str) -> bool {
    matches!(text, "" | "windows")
        || text.strip_prefix('#').is_some_and(|digits| {
            digits.len() == 6 && digits.bytes().all(|byte| byte.is_ascii_hexdigit())
        })
}

impl Kind {
    fn default(&self) -> Json {
        match self {
            Kind::Switch(on) => json!(on),
            Kind::Choice(choices) => json!(choices[0]),
            Kind::Accent => json!(""),
            Kind::IconSize => json!(DEFAULT_ICON_SIZE),
            Kind::Islands => json!(DEFAULT_ISLANDS),
            Kind::GlassApps => json!([]),
        }
    }

    /// The value in the file, if Smooth would accept it.
    fn read(&self, item: &Item) -> Option<Json> {
        match self {
            Kind::Switch(_) => item.as_bool().map(Json::from),
            Kind::Choice(choices) => item
                .as_str()
                .filter(|text| choices.contains(text))
                .map(Json::from),
            Kind::Accent => item.as_str().filter(|text| is_accent(text)).map(Json::from),
            Kind::IconSize => item
                .as_float()
                .or_else(|| item.as_integer().map(|size| size as f64))
                .filter(|size| ICON_SIZES.contains(size))
                .map(Json::from),
            // What a newer version added is passed on as it is.
            Kind::Islands | Kind::GlassApps => item
                .as_array()?
                .iter()
                .map(|island| island.as_str().map(Json::from))
                .collect::<Option<Vec<_>>>()
                .map(Json::from),
        }
    }

    /// A value from the page, checked. `old` is what the file has now.
    fn write(&self, new: &Json, old: Option<&Item>) -> Option<Item> {
        Some(match self {
            Kind::Switch(_) => value(new.as_bool()?),
            Kind::Choice(choices) => value(new.as_str().filter(|text| choices.contains(text))?),
            Kind::Accent => value(new.as_str().filter(|text| is_accent(text))?),
            Kind::IconSize => value(
                new.as_f64()
                    .filter(|size| ICON_SIZES.contains(size))?
                    .round(),
            ),
            Kind::Islands => {
                let known: Vec<&str> = old
                    .and_then(Item::as_array)
                    .into_iter()
                    .flatten()
                    .filter_map(|island| island.as_str())
                    .chain(ISLANDS.iter().copied())
                    .collect();
                let mut order: Vec<&str> = Vec::new();
                for island in new.as_array()? {
                    let island = island.as_str().filter(|name| known.contains(name))?;
                    if !order.contains(&island) {
                        order.push(island);
                    }
                }
                if !FIXED_ISLANDS.iter().all(|name| order.contains(name)) {
                    return None;
                }
                value(order.into_iter().collect::<Array>())
            }
            Kind::GlassApps => {
                let mut apps: Vec<&str> = Vec::new();
                for app in new.as_array()? {
                    let app = app.as_str().filter(|name| GLASS_APPS.contains(name))?;
                    if !apps.contains(&app) {
                        apps.push(app);
                    }
                }
                value(apps.into_iter().collect::<Array>())
            }
        })
    }
}

/// Writes next to `path` and swaps it in, so it is never half written.
fn store(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let partial = path.with_extension("part");
    std::fs::write(&partial, bytes)?;
    std::fs::rename(&partial, path)
}

/// Whether a setting has the value it was given. Numbers count as equal
/// however they are written.
pub fn same(now: Option<&Json>, given: &Json) -> bool {
    match (now, given) {
        (Some(Json::Number(a)), Json::Number(b)) => {
            a.as_f64().map(f64::round) == b.as_f64().map(f64::round)
        }
        (now, given) => now == Some(given),
    }
}

/// Marks the first-run window as seen.
pub fn skip_welcome(path: &Path) -> Result<(), WidgetError> {
    let mut file = load(path)?;
    let seen = |file: &DocumentMut| {
        file.get("general")
            .and_then(|section| section.get("welcomed"))
            .and_then(Item::as_bool)
    };
    if seen(&file) == Some(true) {
        return Ok(());
    }
    if let Some(section) = file
        .entry("general")
        .or_insert_with(|| Item::Table(Table::new()))
        .as_table_like_mut()
    {
        section.insert("welcomed", value(true));
    }
    store(path, file.to_string().as_bytes())
        .map_err(|error| WidgetError::Settings(error.to_string()))
}

fn load(path: &Path) -> Result<DocumentMut, WidgetError> {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(error) => return Err(WidgetError::Settings(error.to_string())),
    };
    text.trim_start_matches('\u{feff}').parse().map_err(|_| {
        WidgetError::Settings(
            "the settings file of Smooth can't be read, so it was left alone".to_owned(),
        )
    })
}

/// The current settings; what is missing or invalid has Smooth's default.
pub fn read(path: &Path) -> Result<Map<String, Json>, WidgetError> {
    let file = load(path)?;
    Ok(FIELDS
        .iter()
        .map(|field| {
            let item = file.get(field.section).and_then(|it| it.get(field.key));
            let current = item.and_then(|item| field.kind.read(item));
            let current = current.unwrap_or_else(|| field.kind.default());
            (field.name.to_owned(), current)
        })
        .collect())
}

/// Changes the settings in `patch` and keeps the rest of the file. Nothing is
/// written if any of them is unknown or invalid. The file as it was before the
/// first change is kept next to it.
pub fn write(path: &Path, patch: &Map<String, Json>) -> Result<(), WidgetError> {
    if patch.is_empty() {
        return Ok(());
    }
    let mut file = load(path)?;
    for (name, new) in patch {
        let invalid = || WidgetError::Settings(format!("invalid value for \"{name}\""));
        let field = FIELDS
            .iter()
            .find(|field| field.name == name)
            .ok_or_else(invalid)?;
        let section = file
            .entry(field.section)
            .or_insert_with(|| Item::Table(Table::new()))
            .as_table_like_mut()
            .ok_or_else(invalid)?;
        let item = field.kind.write(new, section.get(field.key));
        section.insert(field.key, item.ok_or_else(invalid)?);
    }
    let failed = |error: std::io::Error| WidgetError::Settings(error.to_string());
    let backup = path.with_extension("before-utility.toml");
    if path.exists() && !backup.exists() {
        std::fs::copy(path, &backup).map_err(failed)?;
    }
    store(path, file.to_string().as_bytes()).map_err(failed)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Scratch(std::path::PathBuf);

    impl Scratch {
        fn new(name: &str, text: Option<&str>) -> Self {
            let folder =
                std::env::temp_dir().join(format!("aio-options-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&folder);
            std::fs::create_dir_all(&folder).unwrap();
            if let Some(text) = text {
                std::fs::write(folder.join("config.toml"), text).unwrap();
            }
            Self(folder)
        }
        fn file(&self) -> std::path::PathBuf {
            self.0.join("config.toml")
        }
        fn text(&self) -> String {
            std::fs::read_to_string(self.file()).unwrap()
        }
    }

    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn patch(json: Json) -> Map<String, Json> {
        json.as_object().unwrap().clone()
    }

    #[test]
    fn a_missing_file_means_defaults() {
        let scratch = Scratch::new("defaults", None);
        let options = read(&scratch.file()).unwrap();
        assert_eq!(options.len(), FIELDS.len());
        assert_eq!(options["theme"], "auto");
        assert_eq!(options["islands"], json!(DEFAULT_ISLANDS));
        assert_eq!(options["iconSize"], 26.0);
        assert_eq!(options["floatingPanels"], false);
    }

    #[test]
    fn changes_one_setting_and_keeps_everything_else() {
        let before =
            "# mine\n[look]\ntheme = \"dark\" # evening\ntint = 0.7\n\n[future]\nnew = [1, 2]\n";
        let scratch = Scratch::new("keeps", Some(before));
        write(
            &scratch.file(),
            &patch(json!({"theme": "light", "edge": "top"})),
        )
        .unwrap();
        let text = scratch.text();
        for kept in [
            "# mine",
            "tint = 0.7",
            "[future]",
            "new = [1, 2]",
            "edge = \"top\"",
        ] {
            assert!(text.contains(kept), "{kept} in {text}");
        }
        assert_eq!(read(&scratch.file()).unwrap()["theme"], "light");
        let backup = scratch.file().with_extension("before-utility.toml");
        assert_eq!(std::fs::read_to_string(&backup).unwrap(), before);
        write(&scratch.file(), &patch(json!({"theme": "auto"}))).unwrap();
        assert_eq!(
            std::fs::read_to_string(&backup).unwrap(),
            before,
            "the first state is kept"
        );
    }

    #[test]
    fn nothing_is_written_when_one_value_is_wrong() {
        let scratch = Scratch::new("invalid", Some("[bar]\nedge = \"top\"\n"));
        for wrong in [
            json!({"edge": "bottom", "theme": "pink"}),
            json!({"edge": "bottom", "unknown": true}),
            json!({"accent": "red"}),
            json!({"accent": "#12345"}),
            json!({"iconSize": 99}),
            json!({"winKey": "yes"}),
            json!({"glassApps": ["explorer", "browser"]}),
            json!({"glassApps": "explorer"}),
            json!({"islands": ["pill", "apps"]}),
            json!({"islands": ["pill", "apps", "status", "nonsense"]}),
        ] {
            assert!(
                write(&scratch.file(), &patch(wrong.clone())).is_err(),
                "{wrong}"
            );
        }
        assert_eq!(scratch.text(), "[bar]\nedge = \"top\"\n");
    }

    #[test]
    fn islands_are_unique_and_those_of_newer_versions_stay() {
        let scratch = Scratch::new(
            "islands",
            Some("[bar]\norder = [\"pill\", \"moon\", \"apps\", \"status\"]\n"),
        );
        let order = json!(["cpu", "status", "pill", "cpu", "moon", "apps"]);
        write(&scratch.file(), &patch(json!({ "islands": order }))).unwrap();
        assert_eq!(
            read(&scratch.file()).unwrap()["islands"],
            json!(["cpu", "status", "pill", "moon", "apps"])
        );
    }

    #[test]
    fn programs_with_glass_are_written_as_the_widgets_read_them() {
        let scratch = Scratch::new("glass", None);
        assert_eq!(read(&scratch.file()).unwrap()["glassApps"], json!([]));
        let apps = json!(["explorer", "terminal", "explorer"]);
        write(&scratch.file(), &patch(json!({ "glassApps": apps }))).unwrap();
        assert!(
            scratch
                .text()
                .contains("glass_apps = [\"explorer\", \"terminal\"]"),
            "{}",
            scratch.text()
        );
    }

    #[test]
    fn the_first_run_window_is_skipped_and_the_rest_kept() {
        let scratch = Scratch::new("welcome", Some("[general]\nname = \"Ada\"\n"));
        skip_welcome(&scratch.file()).unwrap();
        assert_eq!(
            scratch.text(),
            "[general]\nname = \"Ada\"\nwelcomed = true\n"
        );
        let missing = Scratch::new("welcome-new", None);
        skip_welcome(&missing.file()).unwrap();
        assert_eq!(missing.text(), "[general]\nwelcomed = true\n");
    }

    #[test]
    fn compares_values_as_the_program_writes_them() {
        assert!(same(Some(&json!(24.0)), &json!(24)));
        assert!(!same(Some(&json!(26.0)), &json!(24)));
        assert!(same(Some(&json!(["cpu"])), &json!(["cpu"])));
        assert!(!same(None, &json!(true)));
    }

    #[test]
    fn a_damaged_file_is_left_alone() {
        let scratch = Scratch::new("damaged", Some("[look\ntheme = 1"));
        assert!(read(&scratch.file()).is_err());
        assert!(write(&scratch.file(), &patch(json!({"theme": "dark"}))).is_err());
        assert_eq!(scratch.text(), "[look\ntheme = 1");
    }

    #[test]
    fn an_icon_size_is_written_as_the_number_type_smooth_reads() {
        let scratch = Scratch::new("icons", None);
        write(&scratch.file(), &patch(json!({"iconSize": 24}))).unwrap();
        assert!(
            scratch.text().contains("icon_size = 24.0"),
            "{}",
            scratch.text()
        );
    }
}
