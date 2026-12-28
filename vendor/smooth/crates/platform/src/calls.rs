//! Utility: who is calling, from whichever program, and answering it.
//!
//! Only the interface for now: nobody ever calls.
use crate::image::Pixels;
use crate::Post;
use std::sync::mpsc::{channel, Sender};

/// Somebody is calling.
#[derive(Clone, Debug, PartialEq)]
pub struct Ringing {
    /// For as long as it rings.
    pub id: u64,
    /// "Discord", "WhatsApp", "Teams", "Phone Link".
    pub app: String,
    /// Its application id or the path of its program, for the icon and to open it.
    pub source: String,
    /// Who calls, as the program says it.
    pub name: String,
    /// The picture of the caller, if there is one.
    pub face: Option<Pixels>,
    /// What the two buttons can really do. Without `answer` the green one opens the program.
    pub answer: bool,
    pub decline: bool,
}

pub enum Cmd {
    /// Whether anybody wants to know.
    On(bool),
    /// A notification came: its application, title and lines, id and picture. The notch passes them on.
    Note { id: u32, aumid: String, title: String, body: String, face: Option<Pixels> },
    NoteGone(u32),
    Answer(u64),
    Decline(u64),
}

pub fn start(_post: Post<Option<Ringing>>) -> Sender<Cmd> {
    channel().0
}
