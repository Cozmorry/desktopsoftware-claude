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

/// In stops of light.
const GLOW: f32 = 0.9;

pub struct Pane {
    _target: DesktopWindowTarget,
    sheet: SpriteVisual,
}

impl Pane {
    /// It follows the size of the window by itself.
    pub fn new(gfx: &Gfx, win: HWND, dark: bool) -> Result<Pane> {
        let c = &gfx.compositor;
        let target = unsafe { c.cast::<ICompositorDesktopInterop>()?.CreateDesktopWindowTarget(win, false)? };
        let sheet = c.CreateSpriteVisual()?;
        sheet.SetRelativeSizeAdjustment(Vector2 { X: 1.0, Y: 1.0 })?;
        target.SetRoot(&sheet)?;
        let p = Pane { _target: target, sheet };
        p.style(gfx, dark)?;
        Ok(p)
    }
    pub fn style(&self, gfx: &Gfx, dark: bool) -> Result<()> {
        let c = &gfx.compositor;
        let src = || CompositionEffectSourceParameter::Create(h!("behind"))?.cast::<IGraphicsEffectSource>();
        // The window in front lets only a little through, so that its text stays bright. What is behind it makes up for
        // that with more colour and, behind a dark window, more light.
        let colour = |amount| Ok::<_, Error>(Effect::saturation(src()?, amount));
        let brush = if dark {
            let glow = Effect::exposure(colour(1.7)?.cast()?, GLOW);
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
        let glow = Effect::exposure(Effect::saturation(src(), 1.7).cast().unwrap(), GLOW);
        c.CreateEffectFactory(&glow).unwrap().CreateBrush().unwrap();
    }
}
