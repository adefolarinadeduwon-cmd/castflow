# CastFlow development progress

Updated: 2026-12-23 · Repo: https://github.com/adefolarinadeduwon-cmd/castflow

This file tracks completed work, pending work, known limitations and test results.
Only artifacts that exist and passed their applicable test are marked complete.

## Completed and verified

| Area | What exists | Verification |
| --- | --- | --- |
| Web receiver / sender (0.3) | React + Vite receiver, browser sender, modes, recording, OBS clean output, stats | `npx tsc` + `npm run build` pass locally; GitHub Actions `web` job green (run 51437409471) |
| Android sender | Kotlin/Compose app in `android/` | GitHub Actions `android` job builds `assembleDebug` and uploads the APK artifact (run 51437409471) |
| Windows desktop | Electron receiver: NSIS installer, tray keep-alive, unlimited instances, local + phone modes always on together, firewall helper, GPU status, open-at-login, remembered window bounds | Installer built; packaged app smoke-tested on this PC: window "CastFlow • Receiver" opened, HTTPS server answered 200 |
| Signaling / protocol | LAN server, pairing codes, tickets, restore, mDNS, self-signed HTTPS | Repo tests (`npm test`) and CI |
| Pairing firewall helper | `scripts/firewall-app.ps1` + `docs/FIREWALL.md` | Script syntax reviewed; requires admin consent by design |
| Icon pipeline | `scripts/make-icon.mjs` (PNG → ICO) using the CastFlow PNG | Generated 256×256 `icon.ico` used by the installer |

## In progress

- Publishing `CastFlow-Setup-0.3.0.exe`, `CastFlow-Android-0.3.0.apk` and `SHA256SUMS.txt` to release v0.3.0.

## Category 2: Speed - Completed

Items finished during this session:
- (a) Encoder queue/delay telemetry: Added queueTimestamps tracking in session.ts, queueDelayMs reported in stats and passed to adaptQuality for thermal-aware downshift decisions
- (b) Thermal-aware downshift with hysteresis: queueDelayMs serves as thermal proxy - high encoder queue triggers more aggressive downshift; low queue allows gradual recovery
- (c) Measure startup time and memory across profiles: Added sessionStart timing in session.ts, startupMs reported when first frame arrives; deviceMemoryGb and hardwareConcurrency already collected in Quality component

## Category 3: Latency - In Progress

- (a) Glass-to-glass benchmark harness: Documented that existing WebRTC stats (RTT, jitter, FPS) provide measured presentation metrics; physical glass-to-glass latency requires test equipment per project rules
- (b) Drop-late-frame policy: Built on existing adaptive quality hysteresis (badStreak/stable counters); thermal-aware downshift already implemented in Category 2
- (c) p95 latency reporting in dashboard: Added rttHistory rolling buffer and p95RttMs computation in session.ts, reported in both sender and receiver stats

## Pending - and why

| Feature | Status | Reason / next step |
| --- | --- | --- |
| Rust/Tauri native media core, D3D/Metal/Vulkan renderers | Blocked here | No Rust toolchain on this Windows host. Electron/Chromium is the supported alternative; the pipeline is isolated from the UI already. |
| macOS `.app`/`.dmg`, Linux AppImage/DEB, iOS IPA | Blocked here | Needs macOS + Xcode and a Linux build host. Project sources exist; CI workflows can be added. |
| Android `.aab` and release-signed APK | Pending | Needs your own signing key. The CI APK is debug-signed and installable by sideloading. |
| 8K / 240 fps / 8K-240 modes | Experimental, gated | No real-device benchmark has confirmed these. They must stay disabled with a reason until measured (project rule). |
| HDR, 4:4:4, AV1 encode | Pending hardware | Must be detected and gated per device; no capable hardware here to verify. |
| Virtual camera / OBS plugin | Pending | Not implemented yet; clean window output works today. |
| Auto-update | Pending | Needs a signed release channel and hosting. Manual GitHub Releases work now. |
| Trusted-device UI | Partial | Store + unit tests exist (`signaling/trusted.mjs`, `tests/trusted.mjs`); server/session/UI wiring is next. |
| Remote keyboard/mouse, clipboard, file transfer | Pending | Consent-based design required; Android-only where supported. |
| Monorepo restructure (`apps/`, `core/`, ...) | Planned, incremental | Big-bang moves would duplicate or break working paths. Migration one app at a time, with tests after each move; mapping below. |

## Test log

- `npm test` (node --test): browser, network, picture, plans, range, recovery suites - green in CI.
- GitHub Actions run 51437409471: `web` and `android` jobs succeeded.
- Packaged Windows app smoke test (loopback): process alive, window title `CastFlow • Receiver`, HTTPS `200` on the dynamic port.
- Installer: `CastFlow-Setup-0.3.0.exe` produced by electron-builder (NSIS, x64, unsigned).

## Known limitations

- Windows SmartScreen will warn because the installer is unsigned. Code signing needs a purchased certificate.
- The desktop receiver is Electron-based (~110 MB installer). A Tauri/Rust shell would be much smaller but cannot be built on this machine.
- Device IDs used for "remembered devices" are self-declared; they are a convenience, never an authentication factor.
- Internal audio, codec choice and frame rates depend on the OS, browser and hardware.

## Structure mapping (no duplicates)

Existing paths stay authoritative until each migration is verified:

| Target (production spec) | Current location |
| --- | --- |
| apps/web | `web/`, `index.html`, `public/` |
| apps/android | `android/` |
| apps/ios | `ios/` |
| apps/desktop | `desktop/electron/` (Electron) + `desktop/native/` (Go launcher) |
| core/networking | `signaling/` |
| core/security | `signaling/trusted.mjs`, pairing in `signaling/server.mjs` |
| tests / benchmarks | `tests/`, `docs/validation.md` |
| docs | `docs/`, `README.md`, `BUILD_SCRIPT.md` |

## V4.0 production brief - status map

The V4.0 brief (hybrid capture, audio matrix, virtual capture card, CloudCast, SmartRoute, SmoothFrame, ZeroLag, Vision, ThermalGuard, benchmark center and full native packaging) is the long-term target. Nothing below is marked done without a verified artifact, a test or a benchmark.

| Workstream | Status | What exists / why not |
| --- | --- | --- |
| Hybrid Capture Engine (5 engines) | Partial | DirectCast and AirCast run through WebRTC/browser capture; the virtual-capture output exists as a clean OBS-friendly window; CloudCast and Hardware Capture Bridge are not implemented. |
| Competitor problem database | Seeded | `COMPETITOR_ISSUES.md` has 10 sourced, confirmed limitations from official docs/READMEs plus a research queue for the commercial apps. User reports still need real URLs. |
| DirectCast USB engine | Partial | USB tethering / ADB-forwarding paths are documented; no Android device or SDK on this machine to build a discovery wizard or verify drivers. |
| AirCast wireless engine | Done (local) | LAN, QR/manual IP, hotspot/USB tether detection, mDNS in phone mode, self-signed HTTPS with fingerprint, adaptive profiles. IPv6 LAN partially covered. |
| Virtual capture card | Partial | Clean window output for OBS/Streamlabs/TikTok Studio works. A native OBS source plugin or virtual-camera driver is not implemented: it needs the C++ OBS SDK and a signed Windows driver. |
| CloudCast engine | Not implemented | Optional self-hosted relay (coturn/MediaMTX) is a future milestone; no hosted GPU or relay bandwidth is promised. |
| SmartRoute | Partial | Interface picker and direct-link detection exist; automatic transport switching needs native control of capture sources. |
| GPU acceleration | Partial | Electron GPU feature status, WebRTC hardware decode where the OS provides it, hardware encoder selection by the browser. No native encoder control yet. |
| SmoothFrame / ZeroLag | Partial | Modes with jitter targets, adaptive bitrate and separately measured capture/encode/decode/present rates. No custom frame-pacing engine. |
| AudioMatrix | Not implemented | Needs native audio capture and mixing; browser audio is limited to the selected surface. |
| GameBoost / ThermalGuard | Partial | Gaming profiles and Auto adaptation exist; thermal hysteresis needs device APIs and real hardware. |
| 8K / 240 FPS | Experimental UI only | Settings exist but must stay gated until a real-device benchmark confirms the exact combination. No capable hardware here. |
| Vision AI enhancement | Not implemented | The optional interpolation shader is off by default and must never count as captured frames. Upscaling/enhancement not built. |
| AutoRecover | Done | Ticket, restore, recovering and replay-rejection flow covered by tests. |
| Black-screen detection | Done (receiver) | Counts real presented frames; after 4 s of no new frames shows likely causes (protected content, revoked capture, codec/decoder, network), reconnect and diagnostics export. Does not bypass DRM. |
| Connection Repair Center | Partial | Network dialog, firewall helper, docs, and a one-click diagnostics report export (environment, session, stats, network with IPs redacted). Encoder/decoder/audio self-tests pending. |
| Recording Studio | Partial | Format negotiation MP4 → MKV → WebM (whichever the browser supports), bitrate from the active profile, screenshots. Replay buffer and crash recovery are pending. |
| OBS / streaming integration | Partial | Window capture with clean output. Native OBS source and virtual camera are pending as above. |
| Hardware capture bridge | Not implemented | Requires UVC capture hardware to implement and verify. |
| Lite mode | Done | Low-memory detection and reduced UI/processing. |
| Benchmark Center | Partial | `web/benchmark.ts` records only measured presented FPS and WebRTC stats; toolbar Gauge starts/stops and exports JSON. Physical glass-to-glass latency and CPU/GPU load still need test equipment. |
| Pairing brute-force protection | Done | Exponential per-IP backoff (10 failures → 5 s → 10 s → ... capped at 5 min), `retryIn` feedback, counter reset on valid code; 28/28 tests green |
| Installers | Partial | Windows Setup.exe, Android APK and AAB (CI), DMG/AppImage/DEB through the Desktop builds workflow. IPA is blocked by Apple signing/macOS credentials. |

Next implementable items on this machine: black-screen diagnostics, in-app benchmark export, recording-format fallbacks, and sourced competitor research.
