# Local performance measurement (measured, not claimed)

Latest run: 2026-12-24 13:50 UTC, headless Edge via Playwright on this Windows development machine. Machine specs (CPU/GPU/Wi-Fi) were not recorded - do not extrapolate these numbers to other devices.

Harness: `scripts/perf.mjs 10` with deterministic `ffmpeg testsrc2` 1920×1080 @ 60 fps Y4M as Chromium's fake capture device, receiver tab brought to foreground, `PerformanceObserver({type:"longtask"})` + `requestAnimationFrame` counter over 10 s.

Result (`docs/performance-local.json`):
- **Receiver: 60.8 rAF fps, 0 long tasks (>50 ms), max long task 0 ms.**
- Sender (background tab, rAF throttled): 21.6 rAF fps, 1 long task of 749 ms (screen-capture setup).

Optimizations in 0.4.7 that protect frame pacing:
- Sender adaptive quality now steps **frame rate, bitrate and resolution together** with 3-poll downshift / 30-poll recovery hysteresis (`web/adaptive.ts`), so an overburdened encoder drops to a sustainable 90/60/45/30 fps instead of stuttering at 120.
- Removed default CSS `filter` compositing pass and `rotate(0deg)` transform from the `<video>` element.
- Keyboard/fullscreen listeners registered once (no 1 Hz churn); stats state updates bail out when unchanged.
- Bridge `MediaRecorder` timeslice 250 ms (60% less main-thread chunk work than 100 ms).
- `backgroundThrottling: false` on the Electron receiver window.
- Dedicated capability-gated 120 FPS low-latency profile (10 Mbps, 5 ms jitter target, 2 Hz stats).

**Honest limits:** 120 fps requires a 120 Hz chain (source, encoder, network, decoder, display). Glass-to-glass latency and CPU/GPU utilisation are not measured by this harness; use the in-app benchmark export and the high-speed-camera protocol in `BUILD_SCRIPT.md` for those. No "guaranteed 120 fps" claim is made.
