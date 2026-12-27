//! Utility: glass behind the windows of other programs, so they look and move like the panels of this one.
//!
//! Each of those windows has a window of ours right behind it, of the same size, that shows what is behind both of them,
//! blurred. The window itself is made to let a little of that through. A new one comes up with a spring.
use crate::win;
use smooth_compose::gfx::Gfx;
use smooth_compose::pane::{Pane, Tone};
use smooth_core::config::GlassText;
use smooth_motion::Spring;
use smooth_platform::glassed::{self, Corners, Ear, Place, Which};
use smooth_platform::wins;
use smooth_platform::util::{hwnd, id};
use std::cell::RefCell;
use std::rc::Rc;
use std::sync::atomic::{AtomicU8, Ordering::Relaxed};
use std::sync::Arc;
use std::time::Duration;
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Accessibility::HWINEVENTHOOK;
use windows::Win32::UI::WindowsAndMessaging::{EVENT_OBJECT_SHOW, OBJID_WINDOW};

/// How far below its place a new window starts, in units of the interface.
const RISE: f32 = 46.0;

/// What the windows are to look like.
#[derive(Clone, Debug, PartialEq)]
pub struct Look {
    pub which: Which,
    pub tint: f32,
    pub text: GlassText,
    /// What a window is taken for until it has been looked at.
    pub dark: bool,
    /// New windows come up with this, from below or, with the bar at the top, from above.
    pub spring: Option<Spring>,
    pub from_below: bool,
}

impl Look {
    /// How much of a window itself stays, 0–255. A menu is always the one that is read.
    fn cover(&self, h: isize, used: isize) -> u8 {
        glassed::cover(self.tint, self.text, h == used || glassed::is_menu(h))
    }
    fn tone(&self, dark: Option<bool>) -> Tone {
        let glow = match self.text {
            GlassText::Glass => 0.9,
            GlassText::Balanced => 0.2,
            GlassText::Clear => -0.4,
        };
        Tone { dark: dark.unwrap_or(self.dark), glow }
    }
}

/// Nobody has looked yet, or something was in the way; else 1 for dark and 2 for light.
const UNSEEN: u8 = 0;

struct Sheet {
    /// The other program's window, and ours behind it.
    front: isize,
    back: isize,
    place: Option<Place>,
    /// Shows a film, say: nothing may shine through then.
    full: bool,
    pane: Pane,
    /// What the glass was made for.
    tone: Tone,
    /// What the window looks like, written by the thread that looks.
    seen: Arc<AtomicU8>,
    _ear: Ear,
}

impl Sheet {
    fn new(gfx: &Gfx, front: isize, tone: Tone) -> windows::core::Result<Sheet> {
        let back = win::behind()?;
        let pane = Pane::new(gfx, hwnd(back), tone).inspect_err(|_| win::destroy(back))?;
        Ok(Sheet { front, back, place: None, full: false, pane, tone, seen: Default::default(), _ear: Ear::new(front, Some(heard)) })
    }
    /// Have a look at the window. Programs change their colours, so again whenever it is used.
    fn look_at(&self) {
        let (front, seen) = (self.front, self.seen.clone());
        smooth_platform::util::thread("tone", move || {
            // Once it has come up.
            std::thread::sleep(Duration::from_millis(700));
            if let Some(dark) = glassed::is_dark(front) {
                seen.store(if dark { 1 } else { 2 }, Relaxed);
            }
        });
    }
    /// Fit the glass to what has been seen.
    fn fit(&mut self, gfx: &Gfx, look: &Look, anew: bool) {
        let dark = Some(self.seen.load(Relaxed)).filter(|s| *s != UNSEEN).map(|s| s == 1);
        let tone = look.tone(dark);
        if (anew || tone != self.tone) && self.pane.style(gfx, tone).is_ok() {
            self.tone = tone;
        }
    }
    /// Go where the window in front is.
    fn follow(&mut self, cover: u8) {
        let full = wins::fullscreen(self.front).is_some();
        if full != self.full {
            self.full = full;
            glassed::thin(self.front, if full { 255 } else { cover }, glassed::SHORT);
        }
        let now = glassed::place(self.front).filter(|_| !full);
        if now == self.place && (now.is_none() || glassed::under(self.back, self.front)) {
            return;
        }
        let was = std::mem::replace(&mut self.place, now);
        match now {
            Some(p) => {
                win::lay_behind(self.back, self.front, p, was.is_none_or(|w| w.corners != p.corners));
                if was.is_none() {
                    let _ = self.pane.appear();
                }
            }
            None => win::visible(self.back, false),
        }
    }
}
impl Drop for Sheet {
    fn drop(&mut self) {
        win::destroy(self.back);
    }
}

struct Sheets {
    gfx: Rc<Gfx>,
    look: Look,
    all: Vec<Sheet>,
    /// Those that are not ours to change.
    refused: Vec<isize>,
    /// Frames of store apps that have come into view before.
    frames: Vec<isize>,
    /// The window that is used now.
    used: isize,
    _opens: Ear,
    _uses: Ear,
}

impl Sheets {
    /// Glass for one more window. `new`: it has just been opened.
    fn add(&mut self, h: isize, new: bool) {
        // One that is not to be seen can wait until it is.
        let Some(p) = glassed::place(h) else { return };
        // A menu stays where it is: the pointer is on it already.
        let spring = self.look.spring.filter(|_| new && p.corners == Corners::Round);
        if self.all.iter().any(|s| s.front == h) || self.refused.contains(&h) {
            return;
        }
        if !glassed::claim(h) {
            return self.refused.push(h);
        }
        match Sheet::new(&self.gfx, h, self.look.tone(None)) {
            Ok(mut s) => {
                // Whoever opens a window goes on with it.
                let cover = self.look.cover(h, if new { h } else { self.used });
                s.follow(cover);
                if p.corners != Corners::Small {
                    s.look_at();
                }
                let full = s.full;
                self.all.push(s);
                if full {
                    // Nothing lies behind it now, so nothing may shine through.
                    glassed::thin(h, 255, glassed::SHORT);
                } else if let Some(spring) = spring {
                    let far = if self.look.from_below { RISE } else { -RISE };
                    glassed::rise(h, cover, far, spring.settle(0.004), move |t| spring.sample(1.0, 0.0, 0.0, t).0);
                } else if p.corners == Corners::Small {
                    glassed::thin_menu(h, cover);
                } else {
                    glassed::thin(h, cover, glassed::SHORT);
                }
            }
            // Without glass behind it, it would only be hard to read.
            Err(_) => glassed::put_back_soon(vec![h]),
        }
    }
}

thread_local! {
    static SHEETS: RefCell<Option<Sheets>> = const { RefCell::new(None) };
}

fn told(obj: i32, child: i32, f: impl FnOnce(&mut Sheets)) {
    if obj == OBJID_WINDOW.0 && child == 0 {
        SHEETS.with(|s| {
            if let Ok(mut s) = s.try_borrow_mut() {
                if let Some(s) = s.as_mut() {
                    f(s);
                }
            }
        });
    }
}
/// A window moved. The sheet goes along at once: a detour through the list of events could be seen.
unsafe extern "system" fn heard(_: HWINEVENTHOOK, _: u32, h: HWND, obj: i32, child: i32, _: u32, _: u32) {
    told(obj, child, |s| {
        let cover = s.look.cover(id(h), s.used);
        if let Some(s) = s.all.iter_mut().find(|s| s.front == id(h)) {
            s.follow(cover);
        }
    });
}
/// A window came into view, anywhere.
unsafe extern "system" fn opened(_: HWINEVENTHOOK, event: u32, h: HWND, obj: i32, child: i32, _: u32, _: u32) {
    if obj == OBJID_WINDOW.0 && child == 0 && !h.is_invalid() {
        told(obj, child, |s| {
            if s.look.which.has(id(h)) {
                // Windows uses the window of a menu again for the next one.
                if glassed::is_menu(id(h)) && s.all.iter().any(|x| x.front == id(h)) {
                    glassed::thin_menu(id(h), s.look.cover(id(h), s.used));
                }
                // On the way to another desktop its windows come into view as well, but nobody has opened them.
                let frame = glassed::is_frame(id(h));
                let new = if frame { !s.frames.contains(&id(h)) } else { event == EVENT_OBJECT_SHOW };
                if frame && new {
                    s.frames.push(id(h));
                }
                s.add(id(h), new)
            }
        });
    }
}

/// Another window is used now: that one gets clearer, the one before gets its glass back.
unsafe extern "system" fn used(_: HWINEVENTHOOK, _: u32, h: HWND, obj: i32, child: i32, _: u32, _: u32) {
    told(obj, child, |s| {
        let before = std::mem::replace(&mut s.used, id(h));
        for x in s.all.iter().filter(|x| !x.full && (x.front == before || x.front == s.used)) {
            glassed::fade(x.front, s.look.cover(x.front, s.used));
        }
        if let Some(x) = s.all.iter().find(|x| x.front == s.used) {
            x.look_at();
        }
    });
}

/// Look at all windows. `None`: no glass. `true` while there is any, or may be soon.
pub fn sync(gfx: &Rc<Gfx>, look: Option<Look>, restyle: bool) -> bool {
    let Some(look) = look else {
        clear();
        return false;
    };
    SHEETS.with_borrow_mut(|s| {
        let s = s.get_or_insert_with(|| Sheets { gfx: gfx.clone(), look: look.clone(), all: vec![], refused: vec![], frames: vec![], used: wins::foreground(), _opens: Ear::opens(Some(opened)), _uses: Ear::uses(Some(used)) });
        let restyle = restyle || s.look != look;
        s.look = look.clone();
        let open = look.which.windows();
        s.refused.retain(|h| !restyle && glassed::exists(*h));
        s.frames.retain(|h| glassed::exists(*h));
        let mut gone = vec![];
        s.all.retain(|x| {
            let stays = open.contains(&x.front) || !restyle && glassed::exists(x.front);
            if !stays {
                gone.push(x.front);
            }
            stays
        });
        glassed::put_back_soon(gone);
        for h in open {
            s.add(h, false);
        }
        for x in s.all.iter_mut() {
            let cover = look.cover(x.front, s.used);
            // Or it was too busy until now.
            if restyle || !glassed::thinned(x.front) {
                // Whoever was still putting it back may have taken the mark away.
                glassed::claim(x.front);
                glassed::thin(x.front, if x.full { 255 } else { cover }, glassed::SHORT);
            } else if !x.full {
                glassed::fade(x.front, cover);
            }
            x.fit(gfx, &look, restyle);
            x.follow(cover);
        }
        !s.all.is_empty() || look.which.waits()
    })
}
/// Take the glass away and leave everything as it was.
pub fn clear() {
    if let Some(s) = SHEETS.take() {
        glassed::put_back_soon(s.all.into_iter().map(|s| s.front).collect());
    }
}
