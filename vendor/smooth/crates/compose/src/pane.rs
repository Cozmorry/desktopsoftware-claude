//! Utility: a sheet of glass that fills a window of its own, without tint, rim or content. It lies behind a window of
//! another program that lets it shine through.
use crate::effect::Effect;
use crate::gfx::Gfx;
use crate::glass::span;
use std::time::Duration;
use windows::core::*;
use windows::Graphics::Effects::IGraphicsEffectSource;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::WinRT::Composition::ICompositorDesktopInterop;
use windows::UI::Composition::Desktop::DesktopWindowTarget;
use windows::UI::Composition::*;
use windows_numerics::Vector2;

/// How the glass fits the window in front of it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tone {
    /// The window itself is dark, whatever the colours of this program are.
    pub dark: bool,
    /// In stops of light, only behind a dark window. More is more glass, but takes contrast from grey text.
    pub glow: f32,
}

pub struct Pane {
    _target: DesktopWindowTarget,
    sheet: SpriteVisual,
}

impl Pane {
    /// It follows the size of the window by itself.
    pub fn new(gfx: &Gfx, win: HWND, tone: Tone) -> Result<Pane> {
        let c = &gfx.compositor;
        let target = unsafe { c.cast::<ICompositorDesktopInterop>()?.CreateDesktopWindowTarget(win, false)? };
        let sheet = c.CreateSpriteVisual()?;
        sheet.SetRelativeSizeAdjustment(Vector2 { X: 1.0, Y: 1.0 })?;
        target.SetRoot(&sheet)?;
        let p = Pane { _target: target, sheet };
        p.style(gfx, tone)?;
        Ok(p)
    }
    pub fn style(&self, gfx: &Gfx, tone: Tone) -> Result<()> {
        let c = &gfx.compositor;
        let src = || CompositionEffectSourceParameter::Create(h!("behind"))?.cast::<IGraphicsEffectSource>();
        // The window in front lets only a little through, so that its text stays bright. What is behind it makes up for
        // that with more colour: unlike more light, that takes little from the text.
        let colour = |amount| Ok::<_, Error>(Effect::saturation(src()?, amount));
        let brush = if tone.dark {
            let glow = Effect::exposure(colour(2.0)?.cast()?, tone.glow);
            c.CreateEffectFactory(&glow).or_else(|_| c.CreateEffectFactory(&colour(1.8)?))?.CreateBrush()?
        } else {
            c.CreateEffectFactory(&colour(1.5)?)?.CreateBrush()?
        };
        brush.SetSourceParameter(h!("behind"), &c.CreateHostBackdropBrush()?)?;
        self.sheet.SetBrush(&brush)
    }
    /// Appear once the window in front has grown to its place.
    pub fn appear(&self) -> Result<()> {
        let a = self.sheet.Compositor()?.CreateScalarKeyFrameAnimation()?;
        a.InsertKeyFrame(0.0, 0.0)?;
        a.InsertKeyFrame(1.0, 1.0)?;
        a.SetDelayTime(span(Duration::from_millis(90)))?;
        a.SetDelayBehavior(AnimationDelayBehavior::SetInitialValueBeforeDelay)?;
        a.SetDuration(span(Duration::from_millis(180)))?;
        self.sheet.StartAnimation(h!("Opacity"), &a)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::System::WinRT::*;

    /// Windows checks an effect only when it is made, and knows fewer of them than Direct2D.
    #[test]
    fn windows_knows_the_effects_of_the_glass() {
        let options = DispatcherQueueOptions { dwSize: size_of::<DispatcherQueueOptions>() as u32, threadType: DQTYPE_THREAD_CURRENT, apartmentType: DQTAT_COM_STA };
        let _queue = unsafe { CreateDispatcherQueueController(options) }.unwrap();
        let c = Compositor::new().unwrap();
        let src = || CompositionEffectSourceParameter::Create(h!("behind")).unwrap().cast::<IGraphicsEffectSource>().unwrap();
        c.CreateEffectFactory(&Effect::saturation(src(), 1.5)).unwrap();
        for stops in [-0.4, 0.2, 0.9] {
            let glow = Effect::exposure(Effect::saturation(src(), 2.0).cast().unwrap(), stops);
            c.CreateEffectFactory(&glow).unwrap().CreateBrush().unwrap();
        }
    }
}
