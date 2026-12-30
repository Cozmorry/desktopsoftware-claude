//! Files and text dragged onto the bar from other programs.
use crate::win::{push, Ev};
use smooth_platform::clipboard;
use smooth_platform::util::hwnd;
use std::cell::Cell;
use std::sync::atomic::Ordering::Relaxed;
use windows::core::*;
use windows::Win32::Foundation::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::DataExchange::RegisterClipboardFormatW;
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Ole::*;
use windows::Win32::System::SystemServices::MODIFIERKEYS_FLAGS;
use windows::Win32::UI::Shell::*;

#[implement(IDropTarget)]
struct Target {
    win: isize,
    /// Whether there is anything we can keep in what is being dragged.
    good: Cell<bool>,
    /// Draws the dragged picture under the pointer, as Explorer does.
    helper: Option<IDropTargetHelper>,
    /// What was told where it goes, and has to forget that when it leaves.
    over: std::cell::RefCell<Option<IDataObject>>,
}

fn format(cf: CLIPBOARD_FORMAT) -> FORMATETC {
    FORMATETC { cfFormat: cf.0, ptd: std::ptr::null_mut(), dwAspect: DVASPECT_CONTENT.0, lindex: -1, tymed: TYMED_HGLOBAL.0 as u32 }
}
fn files(d: &IDataObject) -> Vec<String> {
    unsafe {
        let Ok(mut m) = d.GetData(&format(CF_HDROP)) else { return vec![] };
        let v = if m.tymed == TYMED_HGLOBAL.0 as u32 { clipboard::dropped(HDROP(m.u.hGlobal.0)) } else { vec![] };
        ReleaseStgMedium(&mut m);
        v
    }
}
fn text(d: &IDataObject) -> Option<String> {
    unsafe {
        let mut m = d.GetData(&format(CF_UNICODETEXT)).ok()?;
        let s = if m.tymed == TYMED_HGLOBAL.0 as u32 { clipboard::text_in(m.u.hGlobal) } else { None };
        ReleaseStgMedium(&mut m);
        s
    }
}

thread_local! {
    /// Utility: what things dropped on a window go into, by its name: Explorer writes it below what is being dragged.
    static CALLED: std::cell::RefCell<std::collections::HashMap<isize, String>> = Default::default();
}
pub fn call(win: isize, name: &str) {
    CALLED.with_borrow_mut(|c| drop(c.insert(win, name.into())));
}
/// "Move to Games". Without a name what Windows says itself.
fn describe(d: &IDataObject, name: Option<&str>) {
    let line = |s: &str| {
        let mut b = [0u16; 260];
        b.iter_mut().zip(s.encode_utf16().take(259)).for_each(|(t, c)| *t = c);
        b
    };
    let say = match name {
        Some(name) => DROPDESCRIPTION { r#type: DROPIMAGE_MOVE, szMessage: line(&smooth_core::i18n::tr("Move to {}").replace('%', "%%").replace("{}", "%1")), szInsert: line(name) },
        None => DROPDESCRIPTION { r#type: DROPIMAGE_INVALID, szMessage: line(""), szInsert: line("") },
    };
    unsafe {
        let Ok(g) = GlobalAlloc(GMEM_MOVEABLE, size_of::<DROPDESCRIPTION>()) else { return };
        let p = GlobalLock(g) as *mut DROPDESCRIPTION;
        if p.is_null() {
            return;
        }
        p.write_unaligned(say);
        let _ = GlobalUnlock(g);
        let f = FORMATETC { cfFormat: RegisterClipboardFormatW(CFSTR_DROPDESCRIPTION) as u16, ..format(CF_HDROP) };
        let m = STGMEDIUM { tymed: TYMED_HGLOBAL.0 as u32, u: STGMEDIUM_0 { hGlobal: g }, ..Default::default() };
        if d.SetData(&f, &m, true).is_err() {
            let _ = GlobalFree(Some(g));
        }
    }
}

impl Target {
    fn effect(&self) -> DROPEFFECT {
        if self.good.get() {
            DROPEFFECT_COPY
        } else {
            DROPEFFECT_NONE
        }
    }
}
impl IDropTarget_Impl for Target_Impl {
    fn DragEnter(&self, d: Ref<IDataObject>, _: MODIFIERKEYS_FLAGS, pt: &POINTL, out: *mut DROPEFFECT) -> Result<()> {
        unsafe {
            let ok = !crate::take::OURS.load(Relaxed) && d.as_ref().is_some_and(|d| [CF_HDROP, CF_UNICODETEXT].iter().any(|f| d.QueryGetData(&format(*f)).is_ok()));
            self.good.set(ok);
            *out = self.effect();
            let name = CALLED.with_borrow(|c| c.get(&self.win).cloned());
            if let (true, Some(name), Some(d)) = (ok, name, d.as_ref()) {
                describe(d, Some(&name));
                self.over.replace(Some(d.clone()));
            }
            if let (Some(h), Some(d)) = (&self.helper, d.as_ref()) {
                let _ = h.DragEnter(hwnd(self.win), d, &POINT { x: pt.x, y: pt.y }, self.effect());
            }
        }
        if self.good.get() {
            push(Ev::Drag(self.win, Some((pt.x, pt.y))));
        }
        Ok(())
    }
    fn DragOver(&self, _: MODIFIERKEYS_FLAGS, pt: &POINTL, out: *mut DROPEFFECT) -> Result<()> {
        unsafe {
            *out = self.effect();
            if let Some(h) = &self.helper {
                let _ = h.DragOver(&POINT { x: pt.x, y: pt.y }, self.effect());
            }
        }
        if self.good.get() {
            push(Ev::Drag(self.win, Some((pt.x, pt.y))));
        }
        Ok(())
    }
    fn DragLeave(&self) -> Result<()> {
        if let Some(d) = self.over.take() {
            describe(&d, None);
        }
        if let Some(h) = &self.helper {
            unsafe {
                let _ = h.DragLeave();
            }
        }
        if self.good.get() {
            push(Ev::Drag(self.win, None));
        }
        Ok(())
    }
    fn Drop(&self, d: Ref<IDataObject>, _: MODIFIERKEYS_FLAGS, pt: &POINTL, out: *mut DROPEFFECT) -> Result<()> {
        unsafe { *out = self.effect() };
        self.over.take();
        if let Some(d) = d.as_ref().filter(|_| self.good.get()) {
            if let Some(h) = &self.helper {
                unsafe {
                    let _ = h.Drop(d, &POINT { x: pt.x, y: pt.y }, self.effect());
                }
            }
            let f = files(d);
            let t = if f.is_empty() { text(d) } else { None };
            push(Ev::Drop(self.win, f, t));
        }
        Ok(())
    }
}

/// Let things be dropped on a window.
pub fn accept(win: isize) {
    unsafe {
        let helper = CoCreateInstance(&CLSID_DragDropHelper, None, CLSCTX_INPROC_SERVER).ok();
        let t: IDropTarget = Target { win, good: Cell::new(false), helper, over: Default::default() }.into();
        let _ = RegisterDragDrop(hwnd(win), &t);
    }
}
pub fn refuse(win: isize) {
    unsafe {
        let _ = RevokeDragDrop(hwnd(win));
    }
}
