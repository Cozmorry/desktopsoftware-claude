//! Utility: glass behind the windows of other programs, so they look and move like the panels of this one.
//!
//! Each of those windows has a window of ours right behind it, of the same size, that shows what is behind both of them,
//! blurred. The window itself is made to let a little of that through. A new one comes up with a spring.
use crate::win;
use smooth_compose::gfx::Gfx;
use smooth_compose::pane::Pane;
use smooth_motion::Spring;
use smooth_platform::glassed::{self, Corners, Ear, Place, Which};
use smooth_platform::wins;
use smooth_platform::util::{hwnd, id};
use std::cell::RefCell;
use std::rc::Rc;
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Accessibility::HWINEVENTHOOK;
use windows::Win32::UI::WindowsAndMessaging::OBJID_WINDOW;

/// How far below its place a new window starts, in units of the interface.
const RISE: f32 = 46.0;

/// What the windows are to look like.
#[derive(Clone, Debug, PartialEq)]
pub struct Look {
    pub which: Which,
    /// How much of the window itself stays, 0–255.
    pub cover: u8,
    pub dark: bool,
    /// New windows come up with this, from below or, with the bar at the top, from above.
    pub spring: Option<Spring>,
    pub from_below: bool,
}

struct Sheet {
    /// The other program's window, and ours behind it.
    front: isize,
    back: isize,
    place: Option<Place>,
    /// Shows a film, say: nothing may shine through then.
    full: bool,
    pane: Pane,
    _ear: Ear,
}

impl Sheet {
    fn new(gfx: &Gfx, front: isize, dark: bool) -> windows::core::Result<Sheet> {
        let back = win::behind()?;
        let pane = Pane::new(gfx, hwnd(back), dark).inspect_err(|_| win::destroy(back))?;
        Ok(Sheet { front, back, place: None, full: false, pane, _ear: Ear::new(front, Some(heard)) })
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
    _opens: Ear,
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
        match Sheet::new(&self.gfx, h, self.look.dark) {
            Ok(mut s) => {
                s.follow(self.look.cover);
                self.all.push(s);
                if let Some(spring) = spring {
                    let (cover, far) = (self.look.cover, if self.look.from_below { RISE } else { -RISE });
                    glassed::rise(h, cover, far, spring.settle(0.004), move |t| spring.sample(1.0, 0.0, 0.0, t).0);
                } else if p.corners == Corners::Small {
                    glassed::thin_menu(h, self.look.cover);
                } else {
                    glassed::thin(h, self.look.cover, glassed::SHORT);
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
        let cover = s.look.cover;
        if let Some(s) = s.all.iter_mut().find(|s| s.front == id(h)) {
            s.follow(cover);
        }
    });
}
/// A window came into view, anywhere.
unsafe extern "system" fn opened(_: HWINEVENTHOOK, _: u32, h: HWND, obj: i32, child: i32, _: u32, _: u32) {
    if obj == OBJID_WINDOW.0 && child == 0 && !h.is_invalid() {
        told(obj, child, |s| {
            if s.look.which.has(id(h)) {
                // Windows uses the window of a menu again for the next one.
                if glassed::is_menu(id(h)) && s.all.iter().any(|x| x.front == id(h)) {
                    glassed::thin_menu(id(h), s.look.cover);
                }
                s.add(id(h), true)
            }
        });
    }
}

/// Look at all windows. `None`: no glass. `true` while there is any, or may be soon.
pub fn sync(gfx: &Rc<Gfx>, look: Option<Look>, restyle: bool) -> bool {
    let Some(look) = look else {
        clear();
        return false;
    };
    SHEETS.with_borrow_mut(|s| {
        let s = s.get_or_insert_with(|| Sheets { gfx: gfx.clone(), look: look.clone(), all: vec![], refused: vec![], _opens: Ear::opens(Some(opened)) });
        let restyle = restyle || s.look != look;
        s.look = look.clone();
        let open = look.which.windows();
        s.refused.retain(|h| !restyle && glassed::exists(*h));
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
            // Or it was too busy until now.
            if restyle || !glassed::thinned(x.front) {
                glassed::thin(x.front, if x.full { 255 } else { look.cover }, glassed::SHORT);
            }
            if restyle {
                let _ = x.pane.style(gfx, look.dark);
            }
            x.follow(look.cover);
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
