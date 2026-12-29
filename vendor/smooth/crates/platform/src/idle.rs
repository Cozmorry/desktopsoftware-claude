//! Utility: tells when nobody has touched a key or the mouse for so long, and when somebody does again.
use crate::util::last_input;
use crate::Post;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::time::Duration;
use windows::Win32::System::SystemInformation::GetTickCount;

/// Since the last key press or mouse move, in milliseconds.
pub fn idle() -> u32 {
    unsafe { GetTickCount() }.wrapping_sub(last_input())
}
/// Is that idle, with `after` seconds to wait, and when is it time to look again?
pub fn next(after: u32, awake: bool, idle: u32) -> (bool, Duration) {
    let limit = after.saturating_mul(1000);
    if idle < limit {
        return (false, Duration::from_millis((limit - idle + 15) as u64));
    }
    // Somebody who comes back should not have to wait. While the display is off there is nothing to see.
    (true, Duration::from_millis(if awake { 90 } else { 1000 }))
}

/// A thread that looks, for as long as this is kept.
pub struct Watch(Sender<(u32, bool)>);
impl Watch {
    /// `after`: seconds. `awake`: the display is on and nobody is locked out.
    pub fn new(after: u32, awake: bool, post: Post<bool>) -> Self {
        let (to, from) = channel();
        crate::util::thread("idle", move || {
            let (mut after, mut awake, mut was) = (after, awake, false);
            loop {
                let (now, wait) = next(after, awake, idle());
                if now != was {
                    was = now;
                    post(now);
                }
                match from.recv_timeout(wait) {
                    Ok(n) => (after, awake) = n,
                    Err(RecvTimeoutError::Timeout) => {}
                    Err(RecvTimeoutError::Disconnected) => return,
                }
            }
        });
        Watch(to)
    }
    pub fn tell(&self, after: u32, awake: bool) {
        let _ = self.0.send((after, awake));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_looks_no_more_often_than_it_has_to() {
        assert_eq!(next(30, true, 0), (false, Duration::from_millis(30_015)));
        assert_eq!(next(30, true, 29_000), (false, Duration::from_millis(1015)));
        assert!(next(30, true, 30_000).0 && next(30, true, 30_000).1 < Duration::from_millis(100), "and is back at once");
        assert!(next(30, false, 99_000).1 >= Duration::from_secs(1));
    }
}
