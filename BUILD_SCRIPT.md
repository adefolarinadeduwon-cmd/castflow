# CastFlow - Master Build Script for Codex

**Version 0.2 · hand this entire file to Codex and tell it: "Follow BUILD_SCRIPT.md phase by phase, take your time, do not skip the gates."**

This script expands the original CastFlow master prompt (the PDF) with:
- the actual state of this repository,
- lessons reviewed from scrcpy, Deskreen, Sunshine, Moonlight and the official Android/MDN docs,
- the full product mode system (Performance, Streamer, Eco, Gaming, Presentation, Privacy, Multi-view, Low-data, Kiosk, Auto),
- a concrete feature catalog, model/asset/tool inventory, phase gates, benchmark protocol and release checklist.

---

## 0. Working agreement for Codex

1. **Read before writing.** Read this file, `protocol/PROTOCOL.md`, all `package.json` files and the existing source in `protocol/`, `signaling/`, `web/`, `desktop/`, `android/`, `ios/`.
2. **Continue, do not restart.** Working code already exists (see §2). Extend it; never delete verified code without a failing test that justifies it.
3. **One phase per run.** At the end of each phase: run the tests, fix failures, update `docs/DECISIONS.md`, commit, and report: *what works*, *what was verified on this machine*, *what remains blocked*.
4. **Never invent capability.** If a platform blocks something, document it, expose an honest fallback, continue with the supported scope.
5. **No paywall, account, ad, watermark or trial limit** in anything you ship.
6. **Do not bypass DRM, protected screens, OS permissions, trust prompts, platform security or store rules.**
7. **Measure, don't claim.** Every performance number in the UI must come from a real measurement. Modes are *requested targets*, never guarantees.
8. Prefer license-compatible dependencies and record every one in `docs/licensing.md`.

Environment facts of this machine (verified 2026-12-23): Windows, Node 24.18, npm workspaces, Python 3.11, Java 8, .NET 10. **No Rust, no Android SDK, no Xcode/macOS.** Android/iOS builds will be unverified here; that must be stated in their READMEs.

---

## 1. Mission and non-negotiables

CastFlow (working name) is a free, local-first, cross-platform screen-mirroring product: native Android and iOS senders, a Windows/macOS/Linux desktop receiver, a responsive browser receiver, phone-to-PC and phone-to-browser mirroring, wireless LAN and USB where the OS permits, peer-to-peer by default, no internet required for LAN use.

Quality bar: smooth, sharp, responsive for gaming, presentations, teaching and content creation. Experimental ceilings 2560×1440 and up to 240 fps exist **only after real-device benchmarks of the exact combination**; until then the settings are disabled with a reason.

---

## 2. Repository state (audit this first)

Root: `C:\Users\DELL\Downloads\castflow` (npm workspaces monorepo).

| Path | State | Notes |
| --- | --- | --- |
| `protocol/` | **Built and verified** | `PROTOCOL.md` v0.1 (roles, discovery, signaling, pairing, control, stats, profiles, honesty rules), `src/messages.ts` (all message/domain types), compiled to `dist/`. |
| `signaling/` | **Built and verified** | `src/pairing.ts` (rotating 6-digit codes, HMAC session tokens, per-IP rate limit), `src/sessions.ts` (idle→pairing→active→closed state machine, capacity 3), `src/server.ts` (HTTP + WebSocket relay + pairing + trusted devices + static hosting), `src/discovery.ts` (UDP broadcast on 47801), `src/store.ts` (receiver identity/secret/trusted devices), `src/lib.ts`, `src/index.ts` CLI. **10/10 tests pass** (`npm run test -w signaling`). |
| `web/` | **Partial** | Config, `index.html`, manifest and icon exist. `src/lib/format.ts`, `storage.ts`, `signaling.ts`, `stats.ts`, `webrtc.ts` are written. **No React components/pages/`main.tsx` yet - `npm run build -w web` currently fails.** Continue from here. |
| `desktop/` | **Scaffold only** | `package.json` with Electron/electron-builder config. Electron not installed yet. |
| `android/`, `ios/` | **Being scaffolded in parallel** | Treat whatever exists as reference scaffolding. Inspect it, keep what is correct, rewrite what is not. Neither can be compiled on this Windows machine. |
| `docs/`, `tests/`, `scripts/` | Empty | Fill them as phases complete. |

Key commands:

```powershell
npm install
npm run build -w protocol
npm run test -w signaling
npm run build -w web        # fails until the React app exists
npm run dev                 # scripts/dev.mjs not written yet
```

Architecture already decided and documented: WebRTC media (DTLS-SRTP), WebSocket signaling, UDP discovery, QR/manual-IP pairing, receiver-hosted session, HMAC short-lived tokens, TypeScript everywhere on the JS side, Electron desktop shell, native Android (Kotlin/MediaProjection) and iOS (Swift/ReplayKit) senders.

---

## 3. Reference review: what to learn from other casting apps

Reviewed from their official repositories/docs on 2026-12-23. **Copying code from GPL/AGPL projects into CastFlow is forbidden**; borrow ideas, not source.

### 3.1 scrcpy (Apache-2.0) - the performance benchmark
- Android mirroring over USB or TCP/IP with **no app installed on the phone**, no root.
- Focus: lightness, performance (30-120 fps depending on device), 1920×1080+, low latency (the project reports ~35-70 ms), ~1 s startup, no account/ads/internet.
- Features worth studying: audio forwarding (Android 11+), recording, virtual display, mirroring with the device screen off, configurable codec/size/fps/bitrate, webcam (V4L2) output, physical keyboard/mouse/gamepad injection, OTG mode, connection tunnels.
- **Borrow:** the "quality is a dial, latency is the product" philosophy; codec/size/fps/bitrate as first-class settings; USB and TCP share one stream abstraction; never leave software installed on the sender.
- **Do not borrow:** ADB-only assumptions for the default UX, or scrcpy's GPL-free claim shortcuts - CastFlow needs a consent-based on-device app.

### 3.2 Deskreen CE (AGPL-3.0) - browser receiver lessons
- Electron + WebRTC streams a computer screen into **any device with a browser**; QR pairing; multiple viewers; end-to-end encryption; cross-platform desktop.
- **Borrow (ideas only):** QR-first pairing, browser as the universal receiver, viewer count UI, E2EE option.
- **Do not copy:** AGPL code. Reimplement independently.

### 3.3 Sunshine (GPL-3.0) - capture/encode matrix
- Host for Moonlight clients with **hardware encoding on AMD (AMF), Intel (QuickSync), NVIDIA (NVENC), Apple (VideoToolbox), VAAPI** and software fallback.
- Capture per OS: DXGI Desktop Duplication / Windows.Graphics.Capture (Windows), KMS/DRM, X11, Wayland wlroots, XDG portal (Linux), ScreenCaptureKit (macOS).
- Pairing from a web UI, low-latency tuning, gamepad emulation, HDR.
- **Borrow:** capability detection per OS/GPU, a settings UI that disables unsupported encoders with reasons, pairing from localhost or a phone, host/client separation.
- **Do not copy:** GPL source.

### 3.4 Moonlight (GPL-3.0) - receiver quality bar
- Hardware-accelerated decode on Windows/macOS/Linux, H.264/HEVC/AV1, YUV 4:4:4, HDR, 7.1 surround, gamepad + pointer capture, mDNS discovery engine.
- **Borrow:** codec fallback ladder, 4:4:4/HDR as *gated* options, pointer/keyboard capture UX, mDNS discovery.
- **Do not copy:** GPL source.

### 3.5 Official platform docs (verified)
- **Android MediaProjection** (developer.android.com/media/grow/media-projection): Android 14 app screen sharing; a projection token is one-use (one `createVirtualDisplay()` per session); user consent required for every session; foreground service type `mediaProjection` + `FOREGROUND_SERVICE_MEDIA_PROJECTION`; size from `WindowMetrics`; handle `onCapturedContentResize()`, `onStop()`; Android 15 QPR1 status-bar chip can stop the session and screen lock auto-stops it. Never fight these.
- **MDN getDisplayMedia**: secure context, transient user activation, permission cannot persist, options (`systemAudio`, `surfaceSwitching`, `selfBrowserSurface`, `preferCurrentTab`, `monitorTypeSurfaces`). Browser sending on plain-HTTP LAN is therefore blocked - offer HTTPS/WSS or native senders instead.
- **Apple**: `ScreenCaptureKit` is the macOS screen-capture API; on iOS whole-device broadcast capture goes through `ReplayKit` (`RPBroadcastSampleHandler`). Verify exact API availability against the Xcode SDK on a Mac; do not guess.

### 3.6 OS-native casting protocols (for casting without a mobile app)

Verified against official docs/repos on 2026-12-23:

- **Miracast / Wi-Fi Display** is what many Android phones call "Cast Screen", "Smart View" or "Wireless display", and what Windows calls "Projecting to this PC". Microsoft exposes a real receiver API: `Windows.Media.Miracast.MiracastReceiver` (Windows 10 1903+, **requires Wi-Fi Direct**). Open-source sink/source reference: **MiracleCast** (LGPL-2.1/GPL-2.0; Linux; wpa_supplicant P2P + GStreamer).
- **AirPlay** is what iPhone "Screen Mirroring" uses. **UxPlay** (GPL-3.0) is an AirPlay mirror server for Linux/macOS/Windows and proves interoperability is possible; treat it as an external GPL component, never copy or bundle it into CastFlow. macOS itself ships an AirPlay Receiver.
- **Google Cast** (Chromecast) uses mDNS `_googlecast._tcp` plus Cast V2/streaming. There is no official open receiver SDK for screen mirroring: treat it as experimental reverse engineering with a legal review.
- **Wi-Fi Direct vs phone hotspot**: Miracast usually needs Wi-Fi Direct and can conflict with a phone hotspot because many phones have one Wi-Fi radio. Detect and explain; never promise both at once.
- These built-in protocols are **compatibility bridges**, not CastFlow's own transport. The guaranteed path stays the CastFlow sender/browser sender.

---

## 4. Feature system and modes (the heart of the product)

Every mode is **a named preset over real knobs**, and the UI must show a "what this mode actually changes" report. A mode may never fake frames, upscale silently, or claim a number it did not measure.

### 4.1 Knob vocabulary
`capture resolution/fps`, `codec`, `encoder bitrate/keyframe interval/preset`, `contentHint`, `degradationPreference`, `jitter-buffer target`, `adaptive bitrate aggressiveness`, `stats poll rate`, `UI effects`, `wake lock`, `screen dim`, `preview rate`, `recording quality`, `audio processing`, `input forwarding`, `privacy/visibility`.

### 4.2 The modes

| Mode | Capture | Encode / network | Receiver UI | Power | Honest note shown in UI |
| --- | --- | --- | --- | --- | --- |
| **Auto** (default) | starts Balanced | steps down on loss > 2%, jitter high, thermal throttle or decode drops; steps up only after 30 s stable | normal | normal | "Auto picks the highest *sustainable* profile; it never exceeds the negotiated one." |
| **Performance** | highest supported res/fps | max bitrate of the profile, lowest jitter target, hardware paths, keyframe 1 s | stats at 2 Hz, animations off | high (warn) | "Lowest latency, highest heat and battery use." |
| **Balanced** | 1080p60 | 8 Mbps, default buffer | normal | normal | "Default quality." |
| **Eco** | 720p30 cap | 2.5 Mbps, hardware decode only, stats 0.5 Hz, no preview effects | dimmed, reduced motion | low: release wake lock when idle, cooperative suspend, optional pause when content is static | "Lower heat and battery; visibly less sharp." |
| **Gaming** | 1080p up to 120 fps | motion hint, low buffer, high bitrate, optional consented input | minimal overlay | high | "Needs a 120 Hz chain; actual FPS is shown." |
| **Presentation / Reader** | native resolution, maintain-resolution | text priority, 1-2 s keyframes, static-scene bitrate saving | pointer highlight, high-contrast captions | normal | "Sharpness first; motion may look less fluid." |
| **Streamer** | unchanged | unchanged | **clean output window**: no pairing code, IPs, device names, toasts, stats or debug chrome; stable window title; optional chroma background; pairing window uses content protection where supported (`BrowserWindow.setContentProtection(true)` on Windows/macOS) | normal | "Hides CastFlow UI from capture; it cannot hide your phone's own status bar." |
| **Privacy / Blackout** | paused | track disabled, audio muted | instant black overlay; restore requires an explicit click; hotkey; casting indicator | low | "The stream pauses; the last frame is not shown." |
| **Multi-view** | per sender | unchanged | grid of up to N senders, per-tile stats, one audio focus, per-tile fullscreen | normal | "Capacity is limited by device performance." |
| **Low-data / Hotspot** | 480p30-720p | ≤ 1-2 Mbps, longer keyframe interval | compact | normal | "For metered hotspots; quality drops." |
| **Kiosk / Signage** | Balanced | unchanged | fullscreen, no chrome, auto-reconnect, auto-restart, optional schedule; exit via secret gesture | normal | "Designed for unattended screens; local network only." |
| **Audio-only** (nice-to-have) | audio track only | Opus/AAC | big controls | low | "For music/podcasts; no video." |

Implementation rule: `ModeEngine` computes a `ModePlan { profile, jitterMs, statsHz, uiEffects, wakeLock, input, privacy }`; sender and receiver apply their side; the UI displays the plan in a details popover. Unit-test the planner for every mode and for capability gating.

### 4.3 Feature catalog and priorities

**P0 - must exist for a usable MVP**
- Pairing: QR + 6-digit code + manual IP; trusted-device list with revoke; reconnect.
- Receiver: connect, start, pause, resume, rotate, stop; fullscreen; fit/fill; mute/volume; preview; live stats (capture/encode/receive/decode/display fps, resolution, bitrate, loss, jitter, RTT, jitter-buffer ms, dropped frames); error states.
- Profiles: Battery, Balanced, Quality (gated), Gaming (gated); Auto mode.
- Local: screenshot, recording (WebM), keyboard shortcuts.
- Security: pairing confirmation, short-lived tokens, DTLS-SRTP, visible indicator, instant stop, minimal logs.
- Android sender (MediaProjection consent, foreground service, H.264, internal audio where allowed).
- iOS sender via ReplayKit broadcast extension (best effort; document OS limits).
- Browser receiver PWA; Electron desktop receiver; LAN + hotspot; direct P2P.
- Docs: README, architecture, threat model, compatibility matrix, licensing.

**P1 - makes it genuinely good**
- Streamer mode + OBS-friendly clean window; Eco mode; Multi-view; Low-data mode; Kiosk mode.
- Browser sender page (`/#/send`) with honest secure-context warnings.
- Stats export (JSON/CSV), session log, "mode report" panel.
- Presentation/Reader mode; pointer highlight; static-content optimization.
- Benchmark harness and a filled benchmark template.
- Self-hosted HTTPS (cert/key flags) so browser capture works on LAN.
- Android clipboard sync (opt-in), file drop (opt-in), screen-off mirroring where the OS allows.
- Desktop: tray, always-on-top, single instance, autostart option, signed installer config.
- mDNS/Bonjour advertisement in addition to UDP broadcast.

**P2 - experimental, gated, never marketed before benchmarks**
- QHD 60, 120 fps, 240 fps, and QHD+240 combined (each only after the §9 protocol passes on the exact device pair).
- HDR, 10-bit, YUV 4:4:4.
- Remote input/control (Android only, explicit consent, never on iOS without MDM).
- Virtual display / extended desktop (Android 14 app sharing; desktop virtual display driver).
- Virtual camera output (OBS-compatible) on desktop.
- Audio-only mode, replay buffer, multi-receiver fan-out.
- iOS wired networking path (USB-C Ethernet adapters); Lightning mirroring is not promised.
- Hardware capture-card input as an alternative source.

### 4.4 Extra feature ideas worth implementing (from the reviews)
- **Connection quality badge** (excellent/good/weak) computed from loss/jitter/RTT, with a tooltip explaining which metric triggered it.
- **"What changed" toast** whenever Auto switches profile, with the reason (loss, thermal, decode drop).
- **Thermal guard**: read battery temperature where the OS exposes it; step down before the OS kills the encoder.
- **Static-scene saver**: detect unchanged frames via encoder stats and lower bitrate/fps politely (never interpolate).
- **Pointer spotlight** for teaching/presentations.
- **Countdown + clap/flash test** for latency benchmarking (a white flash on sender + high-speed camera on receiver).
- **Replay buffer** (last 30 s) for gaming highlights.
- **Session QR for joining as a viewer** vs. pairing as a sender - two different scopes.
- **Trust list with device fingerprints** and "last seen".
- **Network path inspector**: shows `host → srflx` vs relay, Wi-Fi SSID if the browser/OS exposes it (it usually does not - say "unavailable" honestly).
- **One-click diagnostics bundle** (logs redacted, stats snapshot, device matrix row) for bug reports.
- **Accessibility mode**: high contrast, reduced motion, keyboard-only navigation, ARIA labels, captions for status changes.
- **Auto-reconnect with backoff** and an explicit "resume where it left off" state machine.
- **Session recording metadata** (JSON sidecar with device, codec, resolution, fps, drops).
- **Multi-language UI** (start with EN, structure for i18n).

### 4.5 No-app casting, OS-native bridges and direct link

Goal: casting should work with **no mobile app installed** wherever the platform allows it, and the fastest network path (the phone's own hotspot) should be first-class.

#### 4.5.1 Three tiers (all shown in the UI, each with its support level)

| Tier | What the phone needs | Support level | Reality |
| --- | --- | --- | --- |
| **A - CastFlow sender** | Android/iOS app | **Supported** | Full control, stats, modes, audio, reconnect. |
| **B - Browser sender** | Any modern phone browser over HTTPS | **Supported where `getDisplayMedia` exists** | No install. Android Chrome can capture the screen. **iOS Safari does not expose whole-screen `getDisplayMedia`** - use the app or AirPlay. |
| **C - OS-native cast** | Phone's built-in Cast/AirPlay/Miracast | **Experimental bridge** | Depends on OS, adapter and protocol compatibility. Never promised. |

Browser sending requires a secure context: serve the receiver over **HTTPS/WSS** (self-signed accepted by the user, or a real certificate) so a phone browser can capture. Receiving works over plain HTTP.

#### 4.5.2 OS-native cast matrix

| Phone built-in | Protocol | Windows receiver | macOS | Linux |
| --- | --- | --- | --- | --- |
| Android "Cast Screen" / "Smart View" | Miracast | Windows "Projecting to this PC" (needs Wi-Fi Direct adapter + Wireless Display feature), then CastFlow captures that window; native `MiracastReceiver` prototype later | n/a | External MiracleCast (LGPL) → capture its window/pipeline |
| Android Cast (Chromecast icon) | Google Cast | Experimental Cast receiver (legal review) or external bridge | same | same |
| iPhone "Screen Mirroring" | AirPlay | External UxPlay (GPL, user-installed) → capture its window; do not bundle | macOS built-in AirPlay Receiver → ScreenCaptureKit capture | External UxPlay |
| Phone browser | HTTPS web sender | **Supported** | **Supported** | **Supported** |

Implementation order:
1. **HTTPS/WSS mode** (`--https`, auto-generated self-signed cert in the data dir, or `--cert/--key`): QR switches to `https://`; document trusting the certificate once on the phone; keep HTTP for receivers that only watch.
2. **Interface picker + QR correctness**: enumerate interfaces (Wi-Fi, Ethernet, hotspot, USB tether, VPN, loopback), let the user pick which one the QR advertises, remember per SSID where readable. **Never put 127.0.0.1 or a VPN IP in a QR.**
3. **Windows OS-cast capture bridge**: use Electron `desktopCapturer` to list window sources; let the user pick the "Connect"/"Projecting to this PC"/AirPlay window and route it into the CastFlow preview/recording. No protocol reimplementation, no DRM bypass; the window must stay visible.
4. **Native `MiracastReceiver` prototype** (Windows 10 1903+, packaged app with Wi-Fi Direct): only if the API is usable from a packaged desktop app; otherwise document the built-in receiver + capture path as the supported solution.
5. **macOS AirPlay capture**: capture the built-in AirPlay Receiver display via ScreenCaptureKit with the user's screen-recording permission.
6. **External bridges**: document UxPlay (AirPlay, GPL) and MiracleCast (Miracast, LGPL) as user-installed optional tools; CastFlow never bundles GPL code. Chromecast support is P2 with a legal review.

Honest labels: "Android built-in cast (Miracast) - experimental, needs Wi-Fi Direct"; "iPhone mirroring - via AirPlay bridge"; "No app needed: open this URL on your phone".

#### 4.5.3 Direct link: phone hotspot or USB tethering

Why it is faster: when the PC joins the **phone's own hotspot**, traffic goes phone → PC in one Wi-Fi hop, with no router, no AP/client isolation and no internet dependency. USB tethering is the same idea over a cable without ADB.

- **Detection (heuristics, always overridable, never assumed)**: iPhone hotspot commonly `172.20.10.0/28`; Android tethering commonly `192.168.42.x` (USB) or `192.168.43.x` (Wi-Fi); adapter names like `Remote NDIS`, `RNDIS`, `Apple Mobile Device Ethernet`, `Ethernet`. Show gateway, interface name, IP and type; let the user mark an interface "Direct link".
- **UI**: network card in Settings and on the pairing panel; "Direct link" badge; "Use for QR" action; QR regenerates when the network changes.
- **Tuning**: a single-hop path can justify higher bitrate and a smaller jitter buffer in Gaming/Performance modes - but still measure and show real values.
- **Risks to show**: phone battery/heat, hotspot power-save, some phones isolate hotspot clients (probe with a UDP exchange and warn), and Miracast usually cannot run simultaneously with the hotspot on a single-radio phone. Cellular data is not used for LAN traffic, but the phone may still meter hotspot traffic - say so.
- **USB tethering** is not "USB debugging": no ADB, no trust prompt, works on iPhone (Personal Hotspot via USB) and Android where the carrier/OS allows it.

#### 4.5.4 Feature priorities for this section
- **P0**: HTTPS/WSS mode; interface picker + correct QR host; firewall helper; direct-link detection UI; browser sender page; honest support labels.
- **P1**: Windows OS-cast window capture bridge; macOS AirPlay capture; mDNS/Bonjour `_castflow._tcp`; wake lock; multi-interface QR; remembered network per SSID.
- **P2**: native `MiracastReceiver`; Cast receiver; bundled cert management; AirPlay capture on Windows via external bridge.

### 4.6 Real-world failure points to fix (checklist)

1. **Windows Firewall** blocks 47800/47801 → first-run prompt, `scripts/firewall.ps1`, documented `netsh advfirewall` rules.
2. **QR encodes 127.0.0.1 or a VPN IP** → advertise only a reachable LAN/hotspot IP, with a picker.
3. **Router AP/client isolation** → explain the symptom ("phone can't reach PC") and suggest the phone hotspot or USB tethering.
4. **Mixed content** → HTTPS page must use WSS; self-signed certs must be trusted on the phone or the WS silently fails.
5. **Autoplay policy** → start muted with a "tap to unmute" affordance.
6. **Codec mismatch** (Safari without VP9, Firefox without H.264) → capability ladder + show the negotiated codec.
7. **Hotspot IP changes** → re-scan interfaces on network change, regenerate QR, reconnect with backoff.
8. **PC display sleep while receiving** → Wake Lock API in the browser, `powerSaveBlocker` in Electron.
9. **IPv6-only networks** → dual-stack listen, bracketed IPv6 URL in the UI.
10. **"Projecting to this PC" missing** → install the "Wireless Display" optional feature; Wi-Fi Direct adapter required; Ethernet-only PCs cannot Miracast.
11. **iOS local-network permission** → `NSLocalNetworkUsageDescription` + Bonjour services in Info.plist, or discovery fails silently.
12. **Android 13+ notification permission** for the casting foreground service.
13. **System audio limits** → `getDisplayMedia` audio is platform-dependent; document per OS.
14. **H.264 profile mismatch** → fall back to baseline and renegotiate.
15. **Clock drift** → use monotonic/RTP timestamps for latency, never wall-clock subtraction.
16. **Reconnect storm** → exponential backoff with jitter and a visible "reconnecting in Ns".
17. **Multiple NICs** → bind to all, advertise one, show which one is in the QR.
18. **Stale service worker** → version the PWA cache and offer "update available".

---

## 5. Architecture and stack

### 5.1 Monorepo
```
castflow/
  protocol/      shared TypeScript message + domain types, PROTOCOL.md
  signaling/     Node WS signaling, pairing, session state machine, discovery, static host
  web/           React + Vite receiver PWA and browser sender page
  desktop/       Electron receiver (Windows/macOS/Linux), embeds the signaling server
  android/       Kotlin sender (MediaProjection + WebRTC)
  ios/           Swift sender (ReplayKit broadcast extension + WebRTC)
  docs/          architecture, threat model, compatibility, benchmarks, decisions, licensing
  tests/         cross-component integration and E2E tests
  scripts/       dev, build, benchmark, diagnostics helpers
```

### 5.2 Media pipeline
`capture → timestamp → hardware encode → packetize → DTLS-SRTP (optional frame-level E2EE) → jitter buffer → hardware decode → GPU present`.
- Codec ladder: H.264 first (High/Main/Baseline as supported), HEVC/AV1 only when both ends advertise, VP8/VP9 browser fallback.
- Low-delay encoder settings: no B-frames, short GOP (1-2 s), CBR-ish with capped bitrate, slice mode where available.
- Bounded queues everywhere; drop frames instead of growing latency.
- Adaptive bitrate: receiver sends measured stats once per second; sender steps bitrate down on loss/jitter and up only within profile caps after stability.
- Two jitter-buffer profiles: `gaming` (minimum delay) and `quality` (smoothness).

### 5.3 Transport and discovery
- WebRTC for media (LAN P2P; STUN/TURN optional and self-hostable, never required for LAN).
- WebSocket signaling; UDP broadcast discovery on 47801; mDNS/Bonjour optional addition.
- USB: document honestly per platform. Android can use ADB port forwarding for debugging-enabled devices or a USB-tethered network interface; iOS can use USB-C Ethernet/network paths where the OS exposes them. No universal USB promise. The web app cannot open a USB path - it uses the desktop bridge.

### 5.4 Security model
Pairing code (6 digits, rotating, one-time), receiver approval (auto on valid code by default; optional manual approval), HMAC-signed short-lived session tokens bound to client + session, revocation, trusted-device list, DTLS-SRTP always, optional E2EE, visible casting indicator, instant stop, no background capture, redacted logs. Threat model must cover: hostile LAN peer, code brute force, token replay, MITM during pairing, malicious receiver UI, path traversal, oversized/malformed messages, screen-capture of the pairing UI (mitigate with content protection in Streamer mode).

---

## 6. Models, assets and tools inventory

### 6.1 Models / media profiles
| Item | Use | License / source |
| --- | --- | --- |
| H.264 Baseline/Main/High | universal video codec | ITU-T standard; WebRTC/MediaCodec/VideoToolbox implementations |
| HEVC (H.265) | optional better quality/bitrate | ITU-T; hardware only where supported |
| AV1 | optional decode-first | Alliance for Open Media (royalty-free) |
| Opus / AAC | audio | Opus BSD, AAC via platform codecs |
| WebRTC GCC congestion control | adaptive bitrate | built into WebRTC (BSD) |
| ZXing (Apache-2.0) | QR decode on Android | Apache-2.0 |
| BarcodeDetector (browser) | QR decode in the web sender where supported | W3C API |
| RNNoise (BSD-3) | optional mic noise suppression | BSD-3 |
| Silero VAD (MIT) | optional audio-only mode gating | MIT |
| No AI model is required for core mirroring | - | - |

Super-resolution, denoise or frame-generation models are **not** part of v1: they can look impressive but risk fake detail. If added later, they must be labeled and never counted as captured frames.

### 6.2 Assets
| Asset | Spec | License |
| --- | --- | --- |
| Logo/icon | `web/public/icon.svg` (teal cast mark on graphite), monochrome + maskable variants | project-owned |
| Color tokens | bg `#0A0C0D`, surface `#14181B`, teal `#2EE6C8`, teal-dark `#14B8A6`, text `#E6F0EF`, muted `#8A9A98` | project-owned |
| Fonts | Inter (UI), Rajdhani or Space Grotesk (display), JetBrains Mono (metrics) | SIL OFL |
| Icons | Lucide | ISC |
| Sounds | short connect/disconnect/pair chimes, subtle | generate in-house or CC0 only |
| Illustrations | empty states (phone to laptop, QR), single-weight line style | project-owned |

### 6.3 Tools
| Area | Tool | Notes |
| --- | --- | --- |
| JS runtime | Node 24 + npm workspaces | verified here |
| Web | React 18, Vite 6, TypeScript 5.7 | MIT |
| Signaling | `ws` | MIT |
| QR | `qrcode` | MIT |
| Desktop | Electron 33+, electron-builder | MIT |
| Tests | `node:test` + `tsx`, Playwright | MIT/Apache-2.0 |
| Android | Android Studio, SDK 35, JDK 17, Kotlin, Compose, OkHttp, kotlinx.serialization, WebRTC Android artifact | verify artifact version on a dev machine |
| iOS | Xcode 16+, XcodeGen, SwiftUI, ReplayKit, WebRTC SPM | requires macOS |
| Media QA | ffmpeg/ffprobe, OBS Studio, Wireshark | careful with ffmpeg build license |
| Network simulation | Clumsy (Windows) or `tc netem` (Linux) | MIT/GPL tools, dev only |
| CI | GitHub Actions | free for public repos |

---

## 7. Protocol

`protocol/PROTOCOL.md` is the source of truth (v0.1). Keep it in sync with `messages.ts`. Additions allowed in later phases must be versioned and backward compatible: TLS, E2EE key exchange, mode messages, benchmark metadata, mDNS. Never silently change a field's meaning.

---

## 8. Phase plan with gates

Do the phases in order. Each gate is a stop: report, then continue.

### Phase 0 - Audit and baseline (do this first)
- Read the repo, run `npm install`, `npm run build -w protocol`, `npm run test -w signaling`.
- Record the actual tool versions and the capability matrix seed in `docs/DECISIONS.md`.
- Create `docs/` files listed in Phase 1 if missing.
- **Gate:** signaling tests still green; a written baseline report exists.

### Phase 1 - Documentation and protocol completion
- Write `docs/architecture.md`, `docs/threat-model.md`, `docs/compatibility-matrix.md`, `docs/benchmark-template.md`, `docs/licensing.md`, `docs/DECISIONS.md`.
- Add the session state-machine diagram and message sequence diagrams (pair, join, offer/answer, pause, reconnect).
- Define support levels: `Supported`, `Experimental`, `Requires hardware`, `Unsupported`.
- **Gate:** every feature in this script appears in the matrix with a support level and a reason; no unsupported claim.

### Phase 2 - Signaling hardening
- TLS option (`--cert`/`--key`) for HTTPS/WSS (needed for browser capture on LAN).
- mDNS/Bonjour advertisement (keep UDP broadcast as fallback).
- Heartbeat/timeout, reconnect with backoff, session resume, token revocation on trusted-device revoke.
- Better pairing UI events, pairing expiry, manual-approval toggle, receiver name setting.
- Backpressure and message-size guards; fuzz malformed messages.
- Tests: token expiry/replay, rate limit, reconnect replacement, multi-sender capacity, oversized messages, path traversal, IPv6 loopback.
- **Gate:** `npm run test -w signaling` with ≥ 20 meaningful tests, all green.

### Phase 3 - Web receiver MVP (finish `web/`)
- Build `src/main.tsx`, `App.tsx`, router (`#/`, `#/pair`, `#/send`), hooks (`useCastSession`, `useDisplayedFps`), components: TopBar, PairingPanel (QR + code + countdown + copy), DeviceList, PreviewStage, ControlsBar, PerfDashboard, Sparkline, ProfilePicker, SettingsDrawer, ApprovalDialog, EmptyState, Toasts.
- Wire the existing `SignalingClient`, `ReceiverEngine`, `ReceiverStatsSampler`.
- Implement receiver controls + keyboard shortcuts (F, M, Space, R, S, C, Esc), fullscreen, fit/fill, rotation, mute/volume, screenshot, recording, multi-sender tabs, reconnect, error messages, PWA service worker.
- **Gate:** `npm run build -w web` succeeds; Playwright loopback test (browser sender tab → receiver) shows > 0 presented frames and a populated dashboard; manual screenshots attached to the report. If the environment cannot capture, document exactly why and cover with unit tests instead of pretending.

### Phase 4 - Browser sender (`#/send`)
- Host/port/code form, QR scan via `BarcodeDetector` when available, `getDisplayMedia` with `preferCurrentTab`, `selfBrowserSurface: "exclude"`, `surfaceSwitching: "include"`, systemAudio include.
- Secure-context warning with the honest fallback (native app or localhost).
- Profile application (`applyConstraints`, `setParameters`), sender stats (`SenderStatsSampler`), pause/resume/stop, `sender_stats` messages.
- **Gate:** sender → receiver end-to-end on localhost; numbers agree between both dashboards within tolerance.

### Phase 5 - Desktop receiver (Electron)
- `main.js`: single instance, starts `CastFlowServer` from `@castflow/signaling`, loads the receiver UI over localhost HTTP, tray, menus, global shortcuts, always-on-top, fullscreen, content protection for the pairing window, clean streamer window, OBS-friendly stable title.
- `preload.cjs`: minimal contextBridge API (platform, versions, always-on-top, open paths).
- Packaging: `electron-builder` NSIS for Windows; macOS/Linux config present but unbuilt. Document unsigned-installer SmartScreen behavior and signing costs.
- **Gate:** `npm run desktop` works; a browser sender pairs and mirrors; `npm run dist:desktop` produces an installer if the environment allows the download.

### Phase 6 - Android sender
- Complete the scaffold: Compose UI in CastFlow style, pairing (QR + code + IP), discovery, WebRTC offer/answer/ICE, MediaProjection via `ScreenCapturerAndroid`, foreground service with `mediaProjection` type, consent each session, rotation, stats, profiles/modes, reconnect, trusted receivers, internal-audio attempt with honest fallback.
- Respect the verified Android docs: one virtual display per token, `onStop()` cleanup, `onCapturedContentResize()`, status-bar chip, screen-lock auto-stop.
- **Gate:** on a machine with SDK + real device: `./gradlew assembleDebug` passes and a real phone mirrors to the desktop receiver. On this machine: document unverified and provide the CI workflow. Never claim it was built here.

### Phase 7 - iOS sender
- XcodeGen project, app + Broadcast Upload Extension + App Group, ReplayKit sample handling, WebRTC encode, signaling client, QR scan, stats, profiles/modes, orientation/audio handling, README with signing and extension-memory limits.
- **Gate:** on a Mac with Xcode + a real iPhone/iPad: build, broadcast, mirror. On this machine: document unverified. Provide a GitHub Actions macOS workflow that builds without signing.

### Phase 8 - Modes, performance and benchmarks
- Implement `ModeEngine` + all modes in §4, capability gating, and the "what changed" report.
- Write `scripts/bench/` harness: records device pair, OS, codec, resolution, fps, network, thermal state, dropped frames, p50/p95 latency; exports JSON/CSV.
- Implement adaptive bitrate, thermal backoff, static-scene saver, low-latency/quality buffers.
- Run the acceptance protocol (§9). Fill `docs/benchmark-report.md` with **measured** numbers only.
- **Gate:** 1080p60 soak ≥ 30 min with < 1% dropped frames in controlled conditions (engineering target - report actual), p50/p95 latency recorded. QHD/120/240 remain disabled unless their exact combination passed.

### Phase 9 - Security, QA and long-run tests
- Execute the threat-model checklist and the test matrix in §11; write `docs/qa-report.md` with pass/fail and evidence.
- Fuzz signaling; test permission refusal/revoke, protected content (expect black), network isolation, disconnects, cable removal, rotation, sleep, audio drift, weak network, multi-sender, 2 h soak, thermal.
- **Gate:** no open critical/high security finding; known limitations documented.

### Phase 10 - Packaging, CI and release
- GitHub Actions: web build + signaling tests; Android `assembleDebug`; iOS `xcodebuild` on macOS without signing; Electron NSIS; docs link check.
- Write the top-level `README.md` (install, run, free-forever statement, store fees/notarization costs, self-host relay note), `docs/RELEASE.md`, compatibility table, license notices.
- **Gate:** a fresh clone can run `npm install && npm test && npm run build` and the desktop app starts. List every artifact produced and every artifact blocked by missing credentials.

### Phase 11 - No-app casting, OS bridges and direct link
- Implement HTTPS/WSS mode (`--https` with a generated self-signed certificate, or `--cert/--key`), QR scheme switching and phone certificate-trust instructions.
- Implement the interface picker, advertise-host selection, QR regeneration on network change, and the direct-link detector for phone hotspot / USB tethering (iPhone `172.20.10.0/28`, Android tether ranges, `Remote NDIS`-style adapters) with a manual override.
- Add `scripts/firewall.ps1` + docs for Windows Firewall ports 47800/47801.
- Desktop: OS-cast capture bridge using `desktopCapturer` (capture the built-in "Projecting to this PC"/Connect/AirPlay window into CastFlow); content protection for the pairing UI; wake lock while receiving.
- macOS: capture the built-in AirPlay Receiver display with ScreenCaptureKit (permission flow documented).
- Docs: external AirPlay/Miracast bridges (UxPlay GPL, MiracleCast LGPL) as user-installed options only; never bundle GPL code. Add a legal-review note for Chromecast.
- Compatibility matrix rows for every OS-cast path and for direct link; a clear "Experimental" label where protocol compatibility is involved.
- Tests: unit tests for interface selection and QR host correctness (must never be localhost/VPN); manual Windows OS-cast test if a Wi-Fi Direct adapter is available.
- **Gate:** on Windows with a Wi-Fi Direct-capable adapter and an Android phone, the phone's built-in Cast Screen is visible through "Projecting to this PC" and CastFlow captures it into the preview. If the adapter lacks Wi-Fi Direct, document it and show the fallback (phone hotspot + browser sender or app). Never claim universal built-in-cast support.

---

## 9. Performance measurement protocol

1. **Glass-to-glass latency** (the only latency claim allowed): 240 fps high-speed camera filming (a) a visual timer/flash on the sender screen and (b) the receiver display; count frames between flash and change; report p50 and p95 over ≥ 30 samples; record phone, OS, codec, resolution/fps, receiver, display refresh, network/cable, thermal state.
2. **Network RTT and jitter buffer**: from WebRTC stats, labeled separately - never add them up and call it glass-to-glass.
3. **Dropped frames**: `framesDecoded` vs presented frames (`requestVideoFrameCallback.presentedFrames`), plus `framesDropped` from stats.
4. **Soak**: 30 min for each profile; log thermal throttling and battery temperature where available.
5. **Benchmark matrix**: 720p/1080p/QHD × 30/60/90/120/144/240 (where supported) × Wi-Fi/USB/hotspot × H.264/HEVC/AV1(if supported).
6. Fill `docs/benchmark-template.md`; a mode is enabled only if its exact row passed.

Acceptance targets are engineering goals, not promises: 1080p60 stable for 30 min; wired median < 35 ms; good LAN median < 70 ms; < 1% dropped frames in controlled conditions; always report p95.

---

## 10. Security requirements (checklist)

- [ ] Pairing requires a valid rotating code; one-time; rate-limited; lockout after 5 failures.
- [ ] Session tokens are HMAC-signed, short-lived, bound to session + client, revocable, and expire.
- [ ] Media is DTLS-SRTP encrypted; E2EE optional and documented.
- - [ ] Receiver approval is visible; trusted devices can be revoked; revoking kills tokens.
- [ ] Casting indicator always visible; stop is instant and local.
- [ ] No capture before consent; no background capture; no hidden recording.
- [ ] Logs are minimal and redact codes/tokens/IPs by default.
- [ ] Static server blocks path traversal; WS validates size/type; no eval; CSP on the web app.
- [ ] Threat model covers hostile LAN peer, MITM, replay, malicious receiver UI, captured pairing screen.

---

## 11. Test matrix

| Area | Cases |
| --- | --- |
| Pairing | valid/invalid/expired code, grace code, brute force, approval, denial, remember, revoke |
| Token | forged, expired, replayed after revoke, wrong client, wrong session |
| Session | join before pair, capacity, multi-sender, reconnect replacement, peer leaves mid-offer |
| Media | offer/answer, ICE trickle, pause/resume, rotate, stop, codec fallback, audio sync |
| Network | loss 1/5/10%, latency 50/200 ms, jitter, bandwidth 2/10 Mbps, reconnect, isolation |
| Device | rotation, sleep/wake, lock screen, permission revoke, screen off, thermal, battery low |
| UI | fit/fill, fullscreen, shortcuts, multi-view, streamer mode hides code, privacy blackout |
| Security | malformed JSON, oversized SDP, path traversal, origin, XSS in device names |
| Long-run | 30 min, 2 h, memory growth, FD/connection leaks |

---

## 12. Definition of done

- All P0 features implemented and tested; P1 implemented or explicitly deferred with a reason.
- `npm test` green; Android/iOS gates either green on real hardware or honestly documented as unverified with CI configs.
- `docs/benchmark-report.md` and `docs/qa-report.md` contain measured results, not marketing.
- No paywall/account/ads/watermark anywhere.
- QHD/240 disabled with reasons unless the exact combination passed.
- README lets a new developer build in one page; licensing is complete.
- The app looks like CastFlow (graphite + teal, consistent type, no template smell).

---

## 13. Honest-claims guardrails (enforce in code review)

Never ship text like: "zero latency", "no lag", "guaranteed 240 fps", "lossless", "universal USB mirroring", "works with every phone", "consoles/DRM content mirroring". Always: "measured X fps / Y ms on Z device pair", "up to N, when supported", "experimental".

---

## 14. Commands cheat sheet

```powershell
# repo root
npm install
npm run build -w protocol
npm run test -w signaling
npm run build -w web
npm run dev                 # once scripts/dev.mjs exists
npm run desktop             # once desktop/main.js exists
npm run dist:desktop        # installer

# HTTPS receiver (phone browser sending needs a secure context)
npm run start -w signaling -- --https
# Windows firewall (run once as admin, once scripts/firewall.ps1 exists)
powershell -ExecutionPolicy Bypass -File scripts/firewall.ps1
# check which interface/IP the QR should advertise
ipconfig

# android (on a dev machine with SDK 35 + JDK 17)
cd android; ./gradlew assembleDebug

# ios (on macOS with Xcode)
cd ios; xcodegen generate; open CastFlow.xcodeproj
```

---

## 15. Appendix A - Benchmark record template

```
Date:
Device pair:            sender model / OS | receiver model / OS / GPU
Codec:                  H264 | HEVC | AV1 | VP8 | VP9
Profile / mode:         battery | balanced | quality | gaming | experimental | custom
Resolution / FPS:       requested | actual
Bitrate:                requested | actual avg / peak
Network:                Wi-Fi 5/6/7 or USB or hotspot | SSID band | RTT / loss
Thermal state:          start / mid / end  (battery temp if available)
Latency glass-to-glass: p50 / p95 / samples
Dropped frames:         decoded vs presented | framesDropped
Duration:               minutes | reconnect count
Verdict:                PASS | FAIL | CONDITIONAL  (reason)
```

## 16. Appendix B - Compatibility matrix template

```
Platform              Sender            Receiver       USB                 Wireless      OS-cast (no app)                  Direct link
Android 10+           app / browser     web/desktop    ADB forward/tether  supported     Miracast via Windows/AirPlay-n/a   hotspot + USB tether
iPhone/iPad           ReplayKit / -     web/desktop    USB tether (IP)     supported     AirPlay bridge (macOS best)        hotspot + USB tether
Windows               browser / own app desktop/web    n/a                 supported     n/a (it is the receiver)           n/a
macOS                 browser / own app desktop/web    n/a                 supported     AirPlay Receiver capture          n/a
Linux                 browser / own app desktop/web    n/a                 supported     MiracleCast/UxPlay external       n/a
```

Support levels: Supported | Experimental | Requires hardware | Unsupported. Every row needs the reason and the date it was verified.

---

**Final instruction to Codex: take your time. Do not report a feature as done because the UI exists; report it done when a test or a real device demonstrated it. If you get blocked, write the reason in `docs/DECISIONS.md` and move to the next supported item.**
