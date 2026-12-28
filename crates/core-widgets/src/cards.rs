// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The cards on the desktop and the lock screen, as one option: a list of
//! tables in the settings file, a list of objects for the page.
//!
//! What the page sends is checked strictly. What is in the file is read as the
//! widgets do: a card that makes no sense is left out, the others stay.

use serde_json::{Map, Value as Json, json};
use toml_edit::{Array, ArrayOfTables, Item, Table, TableLike, value};

const KINDS: &[&str] = &[
    "title",
    "clock",
    "calendar",
    "todo",
    "note",
    "weather",
    "music",
    "system",
    "batteries",
    "power",
    "picture",
];
/// Those that make sense where nothing can be clicked.
const ON_LOCK: &[&str] = &["title", "calendar", "todo", "note", "weather", "batteries"];
const ANCHORS: &[&str] = &[
    "top-left",
    "top",
    "top-right",
    "left",
    "middle",
    "right",
    "bottom-left",
    "bottom",
    "bottom-right",
];
/// The first of each is what a card has that doesn't say.
const SIZES: &[&str] = &["medium", "small", "large"];
const STYLES: &[&str] = &["glass", "dark", "light", "plain"];
const MOST: usize = 40;
const TEXT_MOST: usize = 2000;
/// Places are ten-thousandths of the screen.
const WHOLE: i64 = 10_000;

/// What there is before anybody has changed anything.
pub(crate) fn defaults() -> Json {
    let card = |kind: &str, lock: bool, anchor: &str, x: i64, y: i64, size: &str, style: &str| {
        json!({
            "kind": kind, "lock": lock, "screen": "", "anchor": anchor, "x": x, "y": y,
            "size": size, "style": style, "text": "", "file": "", "seconds": kind == "clock",
            "edited": 0,
        })
    };
    json!([
        card("title", false, "top", 0, 1900, "medium", "plain"),
        card("clock", false, "bottom-left", 1340, -1100, "medium", "dark"),
        card("power", false, "bottom-left", 1040, -1340, "small", "plain"),
        card("todo", false, "top-right", -1738, 3600, "small", "dark"),
        card("calendar", false, "top-right", -800, 3600, "small", "dark"),
        card("note", false, "top-right", -800, 5400, "medium", "dark"),
        card("weather", true, "bottom-left", 500, -900, "medium", "dark"),
        card(
            "calendar",
            true,
            "bottom-right",
            -500,
            -900,
            "medium",
            "dark"
        ),
    ])
}

fn read_card(table: &dyn TableLike) -> Option<Json> {
    let mut card = Map::new();
    let text = |key: &str| match table.get(key) {
        Some(item) => item.as_str(),
        None => Some(""),
    };
    let choice = |key: &str, all: &[&'static str]| match table.get(key) {
        Some(item) => all
            .iter()
            .find(|name| item.as_str() == Some(**name))
            .copied(),
        None => Some(all[0]),
    };
    let switch = |key: &str| table.get(key).map_or(Some(false), Item::as_bool);
    let number = |key: &str| table.get(key).map_or(Some(0), Item::as_integer);
    card.insert("kind".into(), json!(choice("kind", KINDS)?));
    card.insert("lock".into(), json!(switch("lock")?));
    card.insert("screen".into(), json!(text("screen")?));
    card.insert("anchor".into(), json!(choice("anchor", ANCHORS)?));
    for key in ["x", "y"] {
        card.insert(key.into(), json!(number(key)?.clamp(-WHOLE, WHOLE)));
    }
    card.insert("size".into(), json!(choice("size", SIZES)?));
    card.insert("style".into(), json!(choice("style", STYLES)?));
    card.insert("text".into(), json!(text("text")?));
    card.insert("file".into(), json!(text("file")?));
    card.insert("seconds".into(), json!(switch("seconds")?));
    card.insert("edited".into(), json!(number("edited")?));
    Some(Json::Object(card))
}

/// The list in the file, however it is written.
pub(crate) fn read(item: &Item) -> Option<Json> {
    let cards: Vec<Json> = match item {
        Item::ArrayOfTables(tables) => tables.iter().filter_map(|t| read_card(t)).collect(),
        _ => item
            .as_array()?
            .iter()
            .filter_map(|entry| read_card(entry.as_inline_table()?))
            .collect(),
    };
    Some(Json::Array(cards.into_iter().take(MOST).collect()))
}

/// A picture on a drive of this PC. Never a network path: opening one would
/// send the name of the user there.
pub(crate) fn is_picture(path: &str) -> bool {
    let bytes = path.as_bytes();
    path.is_empty()
        || (bytes.len() > 7
            && bytes[0].is_ascii_alphabetic()
            && bytes[1] == b':'
            && matches!(bytes[2], b'\\' | b'/')
            && path.chars().count() <= 1000
            && !path.chars().any(char::is_control))
}

fn write_card(new: &Json, known: &[String]) -> Option<Table> {
    let new = new.as_object()?;
    let mut card = Table::new();
    let choice = |key: &str, all: &[&'static str]| {
        let given = new.get(key)?.as_str()?;
        all.iter().find(|name| **name == given).copied()
    };
    let text = |key: &str, most: usize| {
        new.get(key)?
            .as_str()
            .filter(|text| text.chars().count() <= most)
            .filter(|text| !text.chars().any(|c| c.is_control() && c != '\n'))
    };
    let place = |key: &str| {
        let number = new.get(key)?.as_i64()?;
        (-WHOLE..=WHOLE).contains(&number).then_some(number)
    };
    let switch = |key: &str| new.get(key)?.as_bool();
    let kind = choice("kind", KINDS)?;
    let lock = switch("lock")?;
    if lock && !ON_LOCK.contains(&kind) {
        return None;
    }
    let screen = text("screen", 300).filter(|key| {
        key.is_empty() || crate::screens::is_key(key) || known.iter().any(|k| k == key)
    })?;
    let edited = new
        .get("edited")?
        .as_i64()
        .filter(|when| (0..=1 << 40).contains(when))?;
    card.insert("kind", value(kind));
    card.insert("lock", value(lock));
    card.insert("screen", value(screen));
    card.insert("anchor", value(choice("anchor", ANCHORS)?));
    card.insert("x", value(place("x")?));
    card.insert("y", value(place("y")?));
    card.insert("size", value(choice("size", SIZES)?));
    card.insert("style", value(choice("style", STYLES)?));
    card.insert("text", value(text("text", TEXT_MOST)?));
    card.insert("file", value(text("file", 1000).filter(|f| is_picture(f))?));
    card.insert("seconds", value(switch("seconds")?));
    card.insert("edited", value(edited));
    // Something else in it would be lost without a word.
    (new.len() == card.len()).then_some(card)
}

/// A list from the page. `None` if anything in it is not right.
pub(crate) fn write(new: &Json, old: Option<&Item>) -> Option<Item> {
    let list = new.as_array().filter(|list| list.len() <= MOST)?;
    // A screen that was named before may stay, whatever it is called.
    let known: Vec<String> = old
        .and_then(read)
        .and_then(|cards| {
            cards.as_array().map(|cards| {
                cards
                    .iter()
                    .filter_map(|card| card["screen"].as_str().map(str::to_owned))
                    .collect()
            })
        })
        .unwrap_or_default();
    let cards: Vec<Table> = list
        .iter()
        .map(|card| write_card(card, &known))
        .collect::<Option<_>>()?;
    if cards.is_empty() {
        return Some(value(Array::new()));
    }
    Some(Item::ArrayOfTables(
        cards.into_iter().collect::<ArrayOfTables>(),
    ))
}

/// The same check for cards that are only to be painted.
pub(crate) fn valid(card: &Json) -> bool {
    let known = card["screen"].as_str().unwrap_or_default().to_owned();
    write_card(card, &[known]).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;
    use toml_edit::DocumentMut;

    fn card(change: &[(&str, Json)]) -> Json {
        let mut card = defaults()[5].clone();
        for (key, new) in change {
            card[*key] = new.clone();
        }
        card
    }

    #[test]
    fn comes_back_as_it_was_written() {
        let list = json!([
            card(&[("text", json!("Milk\n\"Brot\" \\ \u{e4}"))]),
            card(&[
                ("kind", json!("picture")),
                ("file", json!("C:\\My pictures\\a.jpg"))
            ]),
        ]);
        for list in [list, defaults(), json!([])] {
            let mut file = DocumentMut::new();
            file.insert("desktop", Item::Table(Table::new()));
            file["desktop"]["items"] = write(&list, None).unwrap();
            let text = file.to_string();
            let again: DocumentMut = text.parse().unwrap();
            assert_eq!(read(&again["desktop"]["items"]), Some(list), "{text}");
        }
    }

    #[test]
    fn refuses_what_is_not_a_card() {
        for wrong in [
            card(&[("kind", json!("moon"))]),
            card(&[("x", json!(10_001))]),
            card(&[("x", json!(0.5))]),
            card(&[("text", json!("a\tb"))]),
            card(&[("text", json!("x".repeat(2001)))]),
            card(&[("style", json!("pink"))]),
            card(&[("screen", json!("Monitor 2"))]),
            card(&[("edited", json!(-1))]),
            card(&[("more", json!(1))]),
            card(&[("file", json!(r"\\server\share\a.jpg"))]),
            card(&[("file", json!("https://example.com/a.jpg"))]),
            card(&[("kind", json!("clock")), ("lock", json!(true))]),
            json!({"kind": "note"}),
            json!("note"),
        ] {
            assert!(write(&json!([wrong.clone()]), None).is_none(), "{wrong}");
        }
        assert!(write(&json!(vec![card(&[]); 41]), None).is_none());
        assert!(write(&json!({}), None).is_none());
    }

    #[test]
    fn reads_a_file_of_a_newer_version() {
        let file: DocumentMut = "items = [{ kind = \"clock\", seconds = true }, { kind = \"moon\" }, { kind = \"note\", glow = 1 }]"
            .parse()
            .unwrap();
        let cards = read(&file["items"]).unwrap();
        let kinds: Vec<_> = cards
            .as_array()
            .unwrap()
            .iter()
            .map(|c| &c["kind"])
            .collect();
        assert_eq!(kinds, ["clock", "note"]);
        assert_eq!(cards[0]["size"], "medium");
    }

    /// The same names, limits and first cards as in the widgets' own source.
    #[test]
    fn agrees_with_the_widgets() {
        let source = std::fs::read_to_string(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../vendor/smooth/crates/core/src/desk.rs"
        ))
        .unwrap();
        let plain = source.to_lowercase();
        for name in KINDS.iter().chain(ANCHORS).chain(SIZES).chain(STYLES) {
            assert!(plain.contains(&name.replace('-', "")), "{name}");
        }
        assert!(source.contains(&format!("MOST: usize = {MOST};")));
        assert!(source.contains(&format!("TEXT_MOST: usize = {TEXT_MOST};")));
        // One line for each of the first cards, in the same order.
        let first = source.split("fn first()").nth(1).unwrap();
        let lines = first
            .lines()
            .filter(|line| line.contains("item(") && !line.contains("let item"));
        let cards = defaults();
        let cards = cards.as_array().unwrap();
        assert_eq!(lines.clone().count(), cards.len());
        for (line, card) in lines.zip(cards) {
            let name = |key: &str| card[key].as_str().unwrap().replace('-', "");
            let values = [
                name("kind"),
                name("anchor"),
                card["x"].to_string(),
                card["y"].to_string(),
                name("size"),
                name("style"),
            ];
            let wanted = format!("item({})", values.join(", "));
            assert!(line.to_lowercase().contains(&wanted), "{wanted} in {line}");
            assert_eq!(line.contains("lock: true"), card["lock"] == true, "{line}");
            assert_eq!(line.contains("seconds: true"), card["seconds"] == true);
        }
    }
}
