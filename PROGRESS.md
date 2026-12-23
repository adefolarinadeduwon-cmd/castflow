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
