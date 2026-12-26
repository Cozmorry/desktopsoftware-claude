# Third-party notices

This file lists third-party projects whose code, configuration shape, or
assets are used by or adapted into Windows All-in-One Utility. It is kept in
sync manually for the reference configuration and generated in CI for the
full Rust dependency inventory (see `scripts/`).

## Win11Debloat

- Source: https://github.com/Raphire/Win11Debloat
- Copyright (c) 2020 Raphire (https://github.com/Raphire)
- License: MIT
- Usage in this project: the debloat/customization **data model** (app
  allowlist entries with recommendation and removal method; feature
  categories and groups) is modeled after Win11Debloat's configuration.
  No Win11Debloat code is executed at runtime. Adapted configuration data
  preserves this attribution.

```
MIT License

Copyright (c) 2020 Raphire (https://github.com/Raphire)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Smooth

- Source: https://github.com/fursonek/smooth, version 0.6.0
- By fursonek (https://github.com/fursonek) and Smooth contributors. Thank you
  for making the source public.
- License: GPL-3.0-only (its `motion`, `shapes` and `compose` crates: MIT or
  Apache-2.0). Full text: `vendor/smooth/LICENSE`
- Usage in this project: `utility-widgets.exe` is built from its source in
  `vendor/smooth`, with the changes listed in `vendor/smooth/CHANGES.txt`, and
  shipped next to the app as a separate program under the GPL-3.0. The app runs
  it and is not linked with it. The method that picks an accent colour from the
  wallpaper in `frontend/src/components/widgets/useWallpaper.ts` is adapted from
  the `shapes` crate, used under the Apache License 2.0.
