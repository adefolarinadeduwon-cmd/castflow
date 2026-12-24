# FEATURE_MATRIX

Legend: **Verified** (artifact or test exists) · **Built, unverified** (compiles, no
hardware test) · **Planned** · **Blocked** (hardware, OS, credentials, toolchain).
Details and reasons live in `PROGRESS.md`, alternatives in `docs/ALTERNATIVES.md`.

| Area | Feature | Status | Implementation | Alternative |
| --- | --- | --- | --- | --- |
| Receiver | Pairing: QR, 6-digit code, manual IP | Verified | WebSocket signaling | mDNS discovery |
| Receiver | Direct WebRTC receive | Verified (synthetic browser test) | Chromium WebRTC | Local server bridge |
| Receiver | Pause/resume/rotate/stop, fit/fill, fullscreen | Verified | React UI | - |
| Receiver | Live stats: resolution, fps, bitrate, loss, jitter, RTT | Verified | `getStats()` + rVFC | - |
| Receiver | Screenshot | Verified | Canvas | - |
| Receiver | Recording | Built, unverified | MediaRecorder, MP4→MKV→WebM with telemetry (queue delay, startup time) | External OBS recording |
| Receiver | Black-screen detection + diagnostics export | Verified (build + unit) | FlexEngine + overlay | - |
| Receiver | Previously approved devices | Built, unverified | `trusted.mjs` + UI | - |
| Receiver | Multi-view, kiosk | Planned | - | Browser windows |
| Desktop | Windows installer (NSIS) | Verified (smoke test) | Electron 45 | Portable zip |
| Desktop | Tray, multi-instance, both modes at once | Verified (code + smoke) | Electron main | - |
| Desktop | Hardware acceleration status | Built, unverified | `app.getGPUFeatureStatus()` | Browser chrome://gpu |
| Desktop | macOS DMG (arm64) | Built, unverified | electron-builder on CI | Manual build |
| Desktop | Linux AppImage / deb | Blocked | electron-builder on CI | Run from source |
| Android | APK (debug) | Built, unverified | Kotlin/Compose + WebRTC | Browser sender |
| Android | AAB | Built, unverified | Gradle bundleRelease | APK |
| Android | USB device discovery, audio forwarding | Planned | MediaProjection + ADB optional | USB tethering |
| iOS | Sender app | Blocked | Swift/ReplayKit source | AirPlay bridge |
| Capture | DirectCast (USB/tether) | Planned | Native sender | USB tethering + app |
| Capture | AirCast (wireless LAN) | Verified (local) | WebRTC | Browser sender |
| Capture | Virtual capture output | Built, unverified | Clean OBS-friendly window | OBS window capture |
| Capture | Hardware capture bridge (UVC) | Planned | - | Physical capture card + OBS |
| Capture | CloudCast | Planned | Self-hosted media server | Local only |
| Audio | System/internal audio | Built, unverified | getDisplayMedia audio | External audio input |
| Audio | AudioMatrix mixer | Planned | - | OS mixer |
| AI | Frame interpolation | Built, unverified, off by default | WebGL shader | None |
| AI | AI upscaling | Planned | ONNX Runtime + model | GPU scaling (labelled) |
| Video | 8K / 240 fps / HDR | Blocked (unverified hardware) | Settings exist, gated | Desktop upscaling (labelled) |
| Platform | FlexEngine capability registry | Verified (7 unit tests) | `web/flex.ts` | - |
| Platform | Benchmark center | Planned | - | `docs/validation.md` |

Rule: a feature moves to Verified only with a test result attached.
