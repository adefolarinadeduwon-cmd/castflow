# CastFlow — category-based development plan

Work is organised by **category**, not by broad phases. When a new phase is
requested, pick the category and continue from its "Next" list. No category is
considered complete until its checks pass and the release pipeline has shipped
it.

Release automation: `scripts/release-now.ps1 -Version X.Y.Z -Notes "..."`
builds → smoke-tests → installs on this PC → pushes `main` → creates the GitHub
release with SHA-256 checksums. Run it after every category fix.

## 1. Connections (current focus)
**Files**: `signaling/server.mjs`, `signaling/network.mjs`, `signaling/trusted.mjs`, `web/session.ts`, `web/Network.tsx`, `tests/stream.mjs`, `tests/security.mjs`, `tests/recovery.mjs`.
**Implemented**: QR + 6-digit + manual IP pairing; rotating single-use codes; trusted devices with revoke; exponential per-IP lockout; origin allow-list; LAN `/network.json`; mDNS in phone mode; hotspot/USB-tether detection; bridge relay with backpressure; trickle ICE; AutoRecover tickets; CSP + security headers.
**Next**: (a) automatic transport switch when direct ICE fails; (b) Windows firewall helper wired into a visible in-app button; (c) IPv6/IPv4 candidate pairing on dual-stack LANs; (d) real Android APK ↔ Windows EXE device test.
**Checks**: `npm test` (33+ tests incl. `stream.mjs`, `security.mjs`), `node --check signaling/server.mjs`.

## 2. Speed
**Files**: `web/plans.ts`, `web/optimize.ts`, `web/Quality.tsx`, `web/flex.ts`, `desktop/electron/main.mjs`.
**Implemented**: Lite auto-detect for low-memory/low-core PCs; Optimize Now with real `mediaCapabilities` probing; FlexEngine capability registry; hardware-decode reporting; reduced UI effects in Lite.
**Next**: (a) encoder queue/delay telemetry; (b) thermal-aware downshift with hysteresis; (c) measure startup time and memory across profiles.
**Checks**: `tests/optimize.mjs`, `tests/flex.mjs`, `npx tsc`.

## 3. Latency
**Files**: `web/session.ts`, `web/media.ts`, `web/plans.ts`, `web/benchmark.ts`.
**Implemented**: jitter-buffer target per mode; low-delay content hints; adaptive bitrate (loss/jitter thresholds); measured presented FPS and WebRTC RTT; benchmark JSON export.
**Next**: (a) glass-to-glass benchmark harness with high-speed camera protocol; (b) drop-late-frame policy in gaming mode; (c) p95 latency reporting in the dashboard.
**Checks**: `tests/benchmark.mjs`, `tests/browser.mjs`.

## 4. Video quality
**Files**: `web/plans.ts`, `web/Quality.tsx`, `web/interpolate.ts`, `web/Quality.tsx`, `docs/ALTERNATIVES.md`.
**Implemented**: profile ladder (Lite → Auto → Balanced → Eco → Gaming → QHD/4K/8K/240 experimental), codec priority H.264→H.265→AV1→VP9→VP8, fit/fill, rotation, picture controls, optional interpolation (off by default), release-channel gating for experimental targets.
**Next**: (a) capability-dependent 4K validation; (b) upscaling clearly labeled "enhanced", never native; (c) HDR tone mapping where supported.
**Checks**: `tests/range.mjs`, `tests/picture.mjs`, `tests/plans.mjs`.

## 5. Audio
**Files**: `web/audio.ts`, `web/session.ts`, `web/main.tsx`, `android/`, `ios/`.
**Implemented**: display audio via getDisplayMedia where supported, optional microphone mixing via Web Audio, receiver volume + mute, audio flag through bridge.
**Next**: (a) AudioMatrix level meters and independent channel gains; (b) audio delay slider; (c) native Android internal audio (AudioPlaybackCapture) and ReplayKit audio verification on real devices.
**Checks**: `tests/audio.mjs`, `tests/stream.mjs`, `tests/browser.mjs`.

## 6. Recording
**Files**: `web/main.tsx`, `web/benchmark.ts`.
**Implemented**: screenshot, recording with MP4→MKV→WebM negotiation, profile-derived bitrate, local downloads.
**Next**: (a) replay buffer; (b) pause/resume where supported; (c) storage check before long recordings; (d) direct-remux recording without re-encode.
**Checks**: `tests/browser.mjs` (download assertions).

## 7. Extra features
**Files**: `web/main.tsx`, `desktop/electron/main.mjs`, `scripts/firewall-app.ps1`.
**Implemented**: OBS-friendly clean output window (`CastFlow Output`), tray keep-alive, unlimited instances, open-at-login, GPU status, diagnostics export, black-screen detector, trusted-device UI, benchmark export, safe startup mode + startup log.
**Next**: (a) multi-view grid; (b) kiosk mode; (c) virtual camera / native OBS source; (d) auto-update channel.
**Checks**: `tests/recovery.mjs`, full `npm test`.

## 8. Packaging / distribution (cross-cutting)
**Implemented**: Windows NSIS Setup EXE (verified install/run/uninstall), Android APK + AAB via CI, macOS arm64 DMG, Linux AppImage + DEB via CI, portable receiver ZIP, SHA-256 checksums, GitHub Releases.
**Next**: Windows portable EXE, code signing, Apple notarization, macOS CI timeout fix.
**Checks**: `scripts/release-now.ps1`, `gh release view`.

## Work split (this session ↔ ChatGPT classic Codex)
- **This session (OpenCode)**: category-by-category fixes on Windows/web/signaling, automated tests, one-command release pipeline, installing latest EXE on this PC, GitHub publishing.
- **ChatGPT classic Codex**: pick one category at a time from the "Next" lists above; do NOT rebuild from scratch or duplicate modules; run `npm test` and `scripts/release-now.ps1` after every change; keep `PROGRESS.md`, `FEATURE_MATRIX.md`, `BUILD_STATUS.md` honest.
- **Merge point**: both work on `main`; before starting a category, run `git pull --rebase`; after finishing, run the full test suite and the Windows install smoke test. No direct-stream or DRM bypass, no ads/paywalls/watermarks/fake stats.
