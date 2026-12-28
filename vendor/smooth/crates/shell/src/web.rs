//! Utility: browsers. The search button's small window, private windows, and the voice chat's two buttons, which also
//! only start or bring forward a program.
use crate::app::{App, Tick};
use crate::state::*;
use crate::views::topic;
use smooth_core::config::{Edge, Island, WebSize};
use smooth_platform::browsers::{self, Browser, Kind};
use smooth_platform::{smallwin, util, wins};
use std::time::Duration;

/// A browser that has been started and whose window has not come yet.
pub struct Pending {
    id: &'static str,
    /// The windows that were open then.
    known: Vec<isize>,
    /// Where it is to be seen: x, y, width, height on the desktop.
    seen: (i32, i32, i32, i32),
    /// From how far below it comes, and how.
    spring: Option<(f32, smooth_motion::Spring)>,
}

/// How long a browser may take to show its window.
const PATIENCE: u64 = 20_000;
/// How far below its place the window starts, in units of the interface.
const RISE: f32 = 46.0;
const GAP: f32 = 10.0;

/// The browser an app of the bar or of Start is, and the path of its program.
pub fn browser_of(st: &State, id: &str) -> Option<(&'static Kind, String)> {
    // A web page installed as an app runs in the browser, but it is not the browser.
    if id.starts_with("steam:") || id.contains("_crx_") || id.contains('!') && !id.starts_with("Mozilla.") {
        return None;
    }
    let from_app = st.app(id).map(|a| a.target.clone());
    let from_id = id.contains(":\\").then(|| id.to_string());
    let from_pin = st.shortcuts.iter().find(|s| s.id == id).map(|s| s.program.clone());
    let from_window = st.wins.iter().find(|w| st.owner.get(&w.hwnd).is_some_and(|o| o == id)).map(|w| w.exe.clone());
    [from_app, from_id, from_pin, from_window].into_iter().flatten().find_map(|p| Some((browsers::kind_of(&p)?, p)))
}
/// What the browser itself calls it.
pub fn private_label(f: browsers::Family) -> &'static str {
    use smooth_core::i18n::tr;
    match f {
        browsers::Family::Edge => tr("New InPrivate window"),
        browsers::Family::Chrome => tr("New Incognito window"),
        _ => tr("New private window"),
    }
}

/// The browser the search button uses: the chosen one, else the one of Windows, else the first.
pub fn chosen(st: &State) -> Option<&Browser> {
    let by_id = st.browsers.iter().find(|b| b.kind.id == st.cfg.search.browser);
    by_id.or_else(|| st.browsers.iter().find(|b| b.default)).or(st.browsers.first())
}

/// Where the small window goes: `work` is the room for windows (left, top, right, bottom), `bar` the strip of the bar,
/// `x` the middle of the button. All in pixels; `k`: pixels for a unit of the interface.
pub fn place(work: (i32, i32, i32, i32), bar: (i32, i32, i32, i32), bottom: bool, x: i32, size: WebSize, k: f32) -> (i32, i32, i32, i32) {
    let gap = (GAP * k).round() as i32;
    let (l, mut t, r, mut b) = work;
    // Also where the bar keeps no space free.
    if bottom {
        b = b.min(bar.1);
    } else {
        t = t.max(bar.3);
    }
    let (room_w, room_h) = ((r - l).max(1), (b - t).max(1));
    let (w, h) = match size {
        WebSize::Small => (520.0, 460.0),
        WebSize::Medium => (660.0, 580.0),
        WebSize::Large => (900.0, 720.0),
        WebSize::Full => return (l, t, room_w, room_h),
    };
    let (w, h) = (((w * k) as i32).min(room_w - 2 * gap).max(1), ((h * k) as i32).min(room_h - 2 * gap).max(1));
    let left = (x - w / 2).clamp(l + gap, (r - w - gap).max(l + gap));
    let top = if bottom { b - h - gap } else { t + gap };
    (left, top, w, h)
}

impl App {
    /// Look up the browsers. A dozen keys of the registry, quick enough to do when somebody asks.
    pub fn load_browsers(&mut self) {
        self.st.browsers = browsers::installed();
        self.dirty |= topic::VIEW;
    }

    /// The small window that is still open.
    fn small_window(&self) -> Option<&wins::Win> {
        let (h, id) = self.web_window?;
        self.st.wins.iter().find(|w| w.hwnd == h && browsers::kind_of(&w.exe).is_some_and(|k| k.id == id))
    }

    /// A click on the search button.
    pub fn web_click(&mut self, monitor: isize) {
        self.load_browsers();
        let wanted = &self.st.cfg.search.browser;
        let Some(b) = self.st.browsers.iter().find(|b| b.kind.id == wanted).cloned() else {
            let ask = What::Widget(Island::Find);
            return if self.panel() == Some(&ask) { self.close(true) } else { self.open(ask, Some(monitor), None) };
        };
        match self.small_window().filter(|w| w.exe.eq_ignore_ascii_case(&b.exe) || browsers::kind_of(&w.exe).is_some_and(|k| k.id == b.kind.id)).map(|w| (w.hwnd, w.minimized)) {
            Some((h, minimized)) => {
                self.close(false);
                if self.st.active == h && !minimized {
                    wins::minimize(h);
                } else {
                    wins::activate(h);
                }
            }
            // Not another one while the first is still on its way.
            None if self.web_pending.as_ref().is_some_and(|p| p.id == b.kind.id) => {}
            None => self.web_open(&b, None, monitor),
        }
    }

    /// Open the small window, or show a page in the one that is open.
    pub fn web_open(&mut self, b: &Browser, url: Option<String>, monitor: isize) {
        let open = self.small_window().filter(|w| browsers::kind_of(&w.exe).is_some_and(|k| k.id == b.kind.id)).map(|w| w.hwnd);
        let exe = b.exe.clone();
        self.expect();
        self.close(false);
        if let Some(h) = open {
            wins::activate(h);
            let Some(url) = url else { return };
            let args = browsers::tab_args(&url);
            util::thread("browser", move || {
                // A page goes to the window that was used last, once this one has come forward.
                std::thread::sleep(Duration::from_millis(250));
                util::run(&exe, &args, false);
            });
            return;
        }
        let args = browsers::window_args(b.kind.family, url.as_deref());
        if let Some(screen) = self.screen(monitor) {
            if let Some((work, k)) = smallwin::screen(monitor) {
                let bottom = self.st.cfg.bar.edge == Edge::Bottom;
                let button = screen.island(Island::Find).map(|r| screen.m.x + (r.cx() * screen.scale) as i32);
                let x = button.unwrap_or(screen.m.x + screen.m.w / 2);
                let seen = place(work, screen.area(&self.st), bottom, x, self.st.cfg.search.window, k);
                let spring = self.motion.panel().map(|s| (if bottom { RISE * k } else { -RISE * k }, s));
                let known = self.st.wins.iter().map(|w| w.hwnd).collect();
                self.web_pending = Some(Pending { id: b.kind.id, known, seen, spring });
                self.later(Tick::Web, PATIENCE);
            }
        }
        util::thread("browser", move || {
            util::run(&exe, &args, false);
        });
    }

    /// The list of windows has changed: is the one that was started among them?
    pub fn web_arrived(&mut self) {
        let Some(p) = &self.web_pending else { return };
        let new = self.st.wins.iter().find(|w| !w.minimized && !p.known.contains(&w.hwnd) && browsers::kind_of(&w.exe).is_some_and(|k| k.id == p.id));
        let Some(h) = new.map(|w| w.hwnd) else { return };
        let Some(p) = self.web_pending.take() else { return };
        self.cancel(Tick::Web);
        self.web_window = Some((h, p.id));
        let spring = p.spring.map(|(far, s)| (far, s.settle(0.004), Box::new(move |t| s.sample(1.0, 0.0, 0.0, t).0) as _));
        smallwin::show_at(h, p.seen, spring);
    }

    pub fn private_window(&mut self, exe: String) {
        let Some(args) = browsers::kind_of(&exe).and_then(|k| browsers::private_args(k.family)) else { return };
        self.expect();
        self.close(false);
        util::thread("browser", move || {
            util::run(&exe, &args, false);
        });
    }

    /// Bring the program of the call forward. One that has only its tray icon comes up when it is started again.
    pub fn voice_open(&mut self) {
        let Some(exe) = self.st.voice.as_ref().map(|c| c.exe.clone()) else { return };
        let file = |p: &str| p.rsplit('\\').next().unwrap_or_default().to_lowercase();
        let window = self.st.wins.iter().find(|w| file(&w.exe) == file(&exe)).map(|w| w.hwnd);
        self.expect();
        self.close(false);
        match window {
            Some(h) => wins::activate(h),
            None => util::thread("open", move || {
                util::open(&exe);
            }),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: (i32, i32, i32, i32) = (0, 0, 1920, 1080);
    const BAR: (i32, i32, i32, i32) = (0, 1020, 1920, 1080);

    #[test]
    fn the_window_stands_above_the_bar_near_its_button() {
        assert_eq!(place(WORK, BAR, true, 800, WebSize::Medium, 1.0), (470, 430, 660, 580));
        assert_eq!(place(WORK, BAR, true, 30, WebSize::Medium, 1.0).0, 10, "not over the left edge");
        assert_eq!(place(WORK, BAR, true, 1910, WebSize::Small, 1.0).0, 1390, "nor the right one");
        assert_eq!(place(WORK, (0, 0, 1920, 60), false, 960, WebSize::Medium, 1.0).1, 70);
    }
    #[test]
    fn it_never_leaves_the_work_area() {
        for size in [WebSize::Small, WebSize::Medium, WebSize::Large, WebSize::Full] {
            for k in [1.0, 1.5, 2.0, 3.0] {
                let work = (-1280, 0, 0, 672);
                let (x, y, w, h) = place(work, (-1280, 640, 0, 720), true, -640, size, k);
                assert!(x >= work.0 && y >= work.1 && x + w <= work.2 && y + h <= 640, "{size:?} {k}: {x} {y} {w} {h}");
            }
        }
        assert_eq!(place(WORK, BAR, true, 0, WebSize::Full, 1.0), (0, 0, 1920, 1020));
    }
}
