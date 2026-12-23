<p align="center">
  <img src="web/public/icon.svg" alt="CastFlow logo" width="96" height="96" />
</p>

<h1 align="center">CastFlow</h1>

<p align="center">
  <strong>Free, local-first screen mirroring.</strong><br/>
  Android and iPhone → PC and browser. No account, no ads, no watermark, no paywall.
</p>

<p align="center">
  <a href="#status">Status</a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#platform-support">Platform support</a> ·
  <a href="#privacy--security">Privacy</a> ·
  <a href="#license">License</a>
</p>

---

## Status

**Early development.** The protocol and the signaling server are implemented and tested
(10/10 tests). The browser receiver, Electron desktop receiver and the Android/iOS senders
are being built. There are no downloadable releases yet - when there are, they will be on
the [Releases](../../releases) page of this repository, free of charge.

We never advertise a capability we have not measured. QHD and 240 fps are *experimental
ceilings* that stay disabled until a real-device benchmark of the exact combination passes.

## Features

| Area | What CastFlow does |
| --- | --- |
| Mirroring | Phone → PC, phone → browser, browser → PC |
| Transport | Local peer-to-peer WebRTC over Wi-Fi LAN, phone hotspot, USB tethering; optional self-hosted relay |
| No app needed | Browser sender over HTTPS; OS-native cast bridges (Miracast / AirPlay) where the platform allows |
| Privacy | No account, no cloud, no telemetry; DTLS-SRTP encrypted; pairing code + short-lived tokens |
| Quality | Honest live stats: captured / encoded / decoded / displayed FPS, resolution, bitrate, loss, jitter, RTT |
| Modes | Auto, Performance, Balanced, Eco, Gaming, Presentation, Streamer, Privacy, Multi-view, Low-data, Kiosk |
| Extras | Recording, screenshots, fullscreen, fit/fill, rotation, multi-device viewing, OBS-friendly output |

Everything above is free forever. No feature is ever moved behind a subscription.

## Quick start

Requirements: Node 24+, npm 10+.

```bash
git clone <repo-url>
cd castflow
npm install
npm run build -w protocol
npm run test -w signaling
```

Run the receiver (serves the web UI on port 47800 once the web app is built):

```bash
npm run start -w signaling
```

Desktop app (once `desktop/main.js` exists):

```bash
npm run desktop
```

Android: open `android/` in Android Studio (SDK 35, JDK 17).
iOS: open `ios/` in Xcode (macOS + Xcode 16+, XcodeGen).

The complete engineering plan for contributors and coding agents is in
[`BUILD_SCRIPT.md`](BUILD_SCRIPT.md); the wire protocol is in
[`protocol/PROTOCOL.md`](protocol/PROTOCOL.md).

## Platform support

| Sender | Receiver | Status |
| --- | --- | --- |
| Android app | Desktop / web | In development |
| iPhone / iPad app | Desktop / web | In development (ReplayKit broadcast) |
| Phone browser (HTTPS) | Desktop / web | Planned |
| Android built-in Cast Screen (Miracast) | Windows "Projecting to this PC" → CastFlow | Experimental bridge |
| iPhone built-in Screen Mirroring (AirPlay) | macOS AirPlay Receiver → CastFlow | Experimental bridge |

See [`docs/compatibility-matrix.md`](docs/compatibility-matrix.md) when it lands: every
row carries a support level and a reason, never a promise.

## Privacy & security

- Everything stays on your local network. No internet is required for LAN casting.
- Media is WebRTC-encrypted (DTLS-SRTP). Pairing uses a rotating 6-digit one-time code,
  HMAC-signed short-lived session tokens and device revocation.
- A visible casting indicator and an instant stop exist on both ends.
- CastFlow never bypasses DRM, protected screens, OS permissions or trust prompts.

See [`SECURITY.md`](SECURITY.md) for reporting vulnerabilities.

## Project layout

```
protocol/    shared types + PROTOCOL.md
signaling/   LAN signaling server, pairing, discovery, static host
web/         React receiver PWA + browser sender
desktop/     Electron receiver (Windows/macOS/Linux)
android/     Kotlin sender
ios/         Swift sender
docs/        architecture, threat model, benchmarks, decisions
```

## Contributing

Pull requests are welcome - read [`CONTRIBUTING.md`](CONTRIBUTING.md) first. Good first
issues will be labelled `good first issue` once the repo is public.

## License

MIT - see [`LICENSE`](LICENSE). Third-party notices are collected in `docs/licensing.md`
as dependencies are added.
