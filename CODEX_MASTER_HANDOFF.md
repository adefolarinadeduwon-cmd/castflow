# CASTFLOW — MASTER HANDOFF FOR CHATGPT CODEX (CLASSIC)

**Give this single file to Codex with: "Continue CastFlow from this file, category by category, until P-final. Do not rebuild from scratch."**

---

## 1. Identity and non-negotiables

Product: **CastFlow** — "Your Screen. Your Stream. No Limits."
Free, local-first screen mirroring / gaming capture / streaming studio for Android, iPhone, Windows, macOS, Linux and browsers.

**Never violate:**
- Free local features forever: no subscriptions, paywalls, ads, watermarks, casting time limits, artificial quality limits or mandatory accounts.
- No simulated UI, fake connections or fabricated performance numbers. Only measured stats.
- No DRM/protected-content bypass, no OS permission bypass, no game/anti-cheat injection.
- Experimental 8K / 240 fps / HDR stay locked (Experimental channel + real benchmark) and upscaled/interpolated output must never be labeled native capture.
- Preserve working features; no big-bang restructure, no duplicate modules.
- Report only what actually built and passed a test.

## 2. Exact current state (2026-12-24, 2 AM WAT)

| Item | Value |
| --- | --- |
| Repo | `C:\Users\DELL\Downloads\castflow` (`git main`) |
| GitHub | https://github.com/adefolarinadeduwon-cmd/castflow (public, MIT) |
| Releases | https://github.com/adefolarinadeduwon-cmd/castflow/releases (latest **v0.5.3**, installed on this PC) |
| Installed on this PC | `C:\Users\DELL\AppData\Local\Programs\CastFlow\CastFlow.exe` (double-click, native window, no browser/terminal) |
| Handoff folder | `C:\Users\DELL\Downloads\CastFlow-Handoff` (copy of latest EXE + checksums + status docs) |
| Auth | `gh` logged in as `adefolarinadeduwon-cmd` with `repo` + `workflow`; `gh auth setup-git` done |
| Environment | Windows 11, Node 24, Edge at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`. **No Rust, no Android SDK, no Xcode/macOS.** Android/iOS/macOS/Linux builds run on GitHub Actions. |
| Tests | `npm test` → **50/50 pass** with local server running and `CHROME` set to Edge. **Always run `npm run build` before `npm test`** (the test server serves `dist/`). |
| Security | `npm audit`: 0 vulnerabilities; strict CSP + nosniff + anti-framing; origin allow-list; exponential pairing lockout |
| Release pipeline | `scripts/release-now.ps1` (build → smoke test → install on this PC → commit/push → GitHub release + SHA-256) |

**Current split (hand-in-hand):** OpenCode completed Connections reliability (0.3.5), Recording + replay buffer (0.3.6, 0.3.9), Latency p50/p95 dashboard (0.3.7), in-app Windows Firewall button (0.3.8) and Firefox/Safari frame detection fix (0.4.0), re-offer recovery (0.4.1), connection history (0.4.2), automatic Android USB device detection + graphical USB debugging wizard (0.4.3), measured late-frame pacing telemetry (0.4.4), bounded pairing-attempt memory (0.4.5), merged best of the attached 0.4 build + high-FPS optimizations (0.4.6: native OS capture picker + Windows loopback audio, strict cert fingerprint verification, multi-size icon, auto-update metadata, Connection details menu, no default CSS filter pass, backgroundThrottling off, capability-gated 120 FPS profile), high-FPS optimization pass (0.4.7: adaptive FPS+bitrate+resolution controller with hysteresis, 250 ms bridge timeslice, single-registration listeners, no-op stats bailout; measured 1080p60 synthetic receiver 60.8 rAF fps / 0 long tasks over 10 s in `docs/performance-local.md`), bug-fix rounds 0.4.8–0.5.3 (absolute dist path, native picker origin normalization, VP8-over-VP9 codec ladder, ICE restart guard, replay-buffer chunk isolation, WebM source-buffer fallback, 120 FPS un-gated in Stable, malformed-message fuzz test). Default startup verified on the installed app: dual-stack `::`, HTTPS 200, `network.json` lists Wi-Fi/hotspot adapters with valid cert coverage. Codex should take **Speed**, **Video quality**, **Audio** or **Extra features** from §6, never duplicate OpenCode's work, and always `git pull --rebase` before starting.

## 3. First commands (before any edit)

```powershell
cd C:\Users\DELL\Downloads\castflow
git pull --rebase
git status
git log --oneline -8
node --check signaling/server.mjs
npx tsc
$srv = Start-Process node -ArgumentList "signaling/server.mjs" -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2
$env:CHROME = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
npm test
taskkill /PID $srv.Id /T /F
```
Expected: 34/34 (or more) pass. If any fail, fix them before adding features.

## 4. After EVERY fix or update (mandatory, automatic)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/release-now.ps1 -Version 0.3.6 -Notes "Concise description"
```
This builds the web receiver, sets the desktop version, packages the NSIS EXE (with retry for Windows Defender DLL locks), runs a clean install → native window → HTTPS 200 smoke test, installs and launches the latest build at `C:\Users\DELL\AppData\Local\Programs\CastFlow`, commits & pushes `main`, and creates the GitHub release with checksums. Use `-SkipBuild` only when the exact EXE already exists.

Then **refresh the handoff folder**: copy `release-assets\CastFlow-Setup-<version>.exe` and `SHA256SUMS-<version>.txt` into `C:\Users\DELL\Downloads\CastFlow-Handoff` and update `CODEX_MASTER_HANDOFF.md` §2.

## 5. Architecture (do not duplicate or replace)

```
protocol/          shared message/domain types + PROTOCOL.md (v0.1)
signaling/         server.mjs (HTTP/HTTPS + WS relay, pairing, bridge, origin guard),
                   network.mjs (interfaces/direct-link/self-signed cert),
                   trusted.mjs (persistent approved devices + tests)
web/               main.tsx (React receiver + sender UI), session.ts (pairing/WebRTC/bridge/AutoRecover),
                   media.ts, plans.ts, flex.ts (FlexEngine capability registry),
                   optimize.ts (one-click optimizer), benchmark.ts (measured-only),
                   audio.ts (mic mixing), Network.tsx, Quality.tsx, style.css
desktop/electron/  main.mjs (Electron receiver: tray, multi-instance, ASAR runtime extraction),
                   recovery.mjs (StartupGuard safe mode + redacted log), package.json (electron-builder)
scripts/           release-now.ps1 (the pipeline), stage-electron.mjs, firewall-app.ps1, make-icon.mjs
tests/             15 test files: browser, stream, security, recovery, optimize, flex, benchmark,
                   audio, trusted, plans, range, picture, network, recovery
docs/              ALTERNATIVES.md, FIREWALL.md, TECH_STACK.md, validation.md, licensing/
status docs        PROGRESS.md, CATEGORIES.md, FEATURE_MATRIX.md, BUILD_STATUS.md,
                   COMPETITOR_ISSUES.md, SECURITY_AUDIT.md, COMPATIBILITY_DATABASE.json
```

Key design decisions:
- Receiver is Electron 45 + Chromium; local receiver + phone HTTPS pairing run **together**, no mode menu, unlimited instances, tray keep-alive.
- Packaging: `scripts/stage-electron.mjs` puts `dist`, `signaling` and runtime `node_modules` INSIDE the Electron app (`receiver/**/*`) so `main.mjs` extracts them into `~/.castflow/app-runtime` on startup (ASAR integrity strips `node_modules` from `extraResources`).
- Signaling supports both direct WebRTC (preferred, encrypted) and an opt-in local-server WebM bridge (server can read media — labeled in UI).
- Mode profiles in `web/plans.ts`; FlexEngine in `web/flex.ts` picks primary/secondary/compatibility/low-resource implementations; Optimize Now in `web/optimize.ts` uses real `mediaCapabilities` probes.

## 6. Category roadmap — work ONE category at a time until P-final

Full details in `CATEGORIES.md`. Status below is honest at handoff:

| # | Category | Implemented | Next (do these in order) |
| --- | --- | --- | --- |
| 1 | **Connections** | QR/6-digit/manual IP, trusted devices + revoke, exponential lockout (valid codes always bypass), origin allow-list, LAN `/network.json`, mDNS, hotspot/USB-tether detection, safe bridge relay, trickle ICE, automatic bridge fallback, AutoRecover tickets, CSP | (a) Windows firewall helper wired to a visible in-app button; (b) IPv4/IPv6 dual-stack candidate pairing; (c) real Android APK ↔ Windows EXE device test; (d) connection history UI |
| 2 | **Speed** | Lite auto-detect, Optimize Now, FlexEngine, device/GPU status, low-end capping at 720p30 | (a) encoder/decoder queue telemetry; (b) thermal-aware downshift with hysteresis; (c) startup time + memory benchmarks |
| 3 | **Latency** | jitter-buffer target, content hints, adaptive bitrate, presented FPS + RTT stats, measured benchmark JSON export | (a) drop-late-frame policy in Gaming mode; (b) p95 latency in dashboard; (c) glass-to-glass protocol with high-speed camera (never claim unverified numbers) |
| 4 | **Video quality** | profile ladder, codec priority H.264→VP8, fit/fill, rotation, picture controls, optional interpolation (off by default), experimental channel gating | (a) capability-gated 4K validation; (b) clearly labeled GPU upscaling (never native 8K); (c) HDR tone mapping where supported |
| 5 | **Audio** | display audio, optional microphone mixing (`web/audio.ts`), receiver volume/mute, audio flag through bridge | (a) AudioMatrix level meters + per-channel gains/mute/solo; (b) audio delay slider; (c) Android AudioPlaybackCapture + ReplayKit audio on real devices |
| 6 | **Recording** | screenshot, MP4→MKV→WebM negotiation, profile-derived bitrate | (a) replay buffer; (b) pause/resume; (c) storage pre-check; (d) direct stream remux without re-encode |
| 7 | **Extra features** | clean OBS output window, tray, multi-instance, open-at-login, GPU status, diagnostics export, black-screen detector, trusted-device UI, benchmark export, StartupGuard safe mode + redacted startup log | (a) multi-view grid; (b) kiosk mode; (c) virtual camera / native OBS source; (d) auto-update channel |
| 8 | **Packaging** | Windows Setup EXE, Android APK + AAB (CI), macOS arm64 DMG, Linux AppImage + DEB (CI), portable ZIP, SHA-256 | (a) Windows portable EXE; (b) code signing + Apple notarization (needs credentials); (c) fix macOS CI timeout; (d) signed iOS IPA (needs Mac + Apple account) |

**Order:** finish the current category's "Next" list → full `npm test` + `npx tsc` → `scripts/release-now.ps1` → update status docs → move to next category. Repeat until every P0/P1/P2 item is either verified or explicitly blocked with a documented supported alternative. P3 (8K/240/AI) stays experimental and gated.

## 7. Sources and references already reviewed

- Official: `developer.android.com/media/grow/media-projection` (one-use token, consent each session, foreground service type), `developer.mozilla.org/.../getDisplayMedia` (secure context + transient activation), `learn.microsoft.com/.../windows.media.miracast.miracastreceiver` (Wi-Fi Direct required).
- Open source (ideas only, **never copy GPL/AGPL code**): scrcpy (Apache-2.0), Deskreen (AGPL), Sunshine (GPL), Moonlight (GPL), UxPlay (GPL, AirPlay), MiracleCast (LGPL, Miracast).
- `COMPETITOR_ISSUES.md` has 10 sourced, confirmed limitations + research queue for DouWan, AirDroid Cast, ApowerMirror, LetsView, Reflector, AirServer, Vysor, Mirroring360, LonelyScreen, iMyFone MirrorTo, MirrorGo, Samsung Smart View, Phone Link, AnyDesk. Add only real URLs and dates; never invent reviews.
- `docs/ALTERNATIVES.md` maps every "primary technology unavailable" case to a practical alternative with an honest status.
- `docs/TECH_STACK.md` maps scrcpy, FFmpeg, GStreamer, WebRTC, Pion, MediaMTX, coturn, libimobiledevice, OBS, Real-ESRGAN, RIFE, SDL, Tauri, PipeWire, ONNX Runtime, SRT with licensing notes.

## 8. Coordination with the other agent (OpenCode)

- **Both agents work on the same `main` branch.** Run `git pull --rebase` before starting any category and after finishing.
- OpenCode owns Windows/Web/signaling category fixes, test suite, one-command release pipeline, installing the EXE on this PC and GitHub publishing.
- Codex (you) owns category implementation from §6, especially Connections, Speed, Latency, Audio, Recording and Extra Features; you also use `release-now.ps1` so every fix is installed and published immediately.
- Do **not** touch `HANDOFF_TO_CHATGPT_CODEX.md`, `CODEX_BRIEF.md` or this file except to update the version/status in §2 after a release.
- If you hit a platform blocker (no Xcode/Android SDK/Rust/signing key), mark it Blocked in `FEATURE_MATRIX.md`, implement the best supported alternative, and continue with the next category.

## 9. Final acceptance checklist (P-final)

- [ ] All P0 items in V6 verified on real hardware where applicable, else documented with supported alternatives.
- [ ] `npm test` green (34+ tests), `npx tsc` clean, `npm audit` 0 vulnerabilities.
- [ ] Every release has a real installer/artifact, checksums and an honest notes section; no claim without a test or build.
- [ ] `PROGRESS.md`, `FEATURE_MATRIX.md`, `BUILD_STATUS.md`, `COMPATIBILITY_DATABASE.json` and `SECURITY_AUDIT.md` match reality.
- [ ] Latest EXE installed on this PC at `C:\Users\DELL\AppData\Local\Programs\CastFlow` and published on GitHub Releases.
- [ ] No ads, paywalls, watermarks, fake stats, DRM bypass or "zero latency" claims anywhere.

**Begin now with §3, then §6 category 1, and keep going until P-final.**
