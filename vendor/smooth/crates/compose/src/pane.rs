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
        let src = CompositionEffectSourceParameter::Create(h!("behind"))?;
        // The window in front takes most of the colour away, so there is more of it here than in other glass.
        let fx = Effect::saturation(src.cast::<IGraphicsEffectSource>()?, if dark { 1.8 } else { 1.5 });
        let brush = c.CreateEffectFactory(&fx)?.CreateBrush()?;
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
