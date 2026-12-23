# CastFlow → ChatGPT Codex handoff (2 AM)

Repo: `C:\Users\DELL\Downloads\castflow`
Public GitHub: https://github.com/adefolarinadeduwon-cmd/castflow
Public downloads: https://github.com/adefolarinadeduwon-cmd/castflow/releases/tag/v0.3.0
Profile: `adefolarinadeduwon-cmd`, git user configured with GitHub noreply email, `gh` authenticated with `repo` + `workflow` scopes and `gh auth setup-git` done.

## State at handoff

- `main` is pushed through commit `9a0d91c`; check `git log --oneline -8` and `git status` first.
- **Windows installer packaging bug FIXED and verified**: `desktop/electron/main.mjs` extracts the ASAR-bundled receiver to `~/.castflow/app-runtime` on startup (electron-builder's ASAR integrity step strips `node_modules` from `extraResources`). **Release v0.3.1** has the freshly built `CastFlow-Setup-0.3.1.exe` with all latest fixes (benchmark export, exponential pairing lockout, hardened origin allow-list, CSP, trusted devices, black-screen diagnostics, one-click optimizer, channel gating). Verified clean install → `CastFlow • Receiver` → HTTPS 200 → clean uninstall (`f2ea3258…`). Linux AppImage + DEB also built green on CI and attached to v0.3.1.
- **28/28 tests green**, `npx tsc` clean, `npm run build` clean, `npm audit` 0 vulnerabilities. macOS DMG on v0.3.0 (arm64, unsigned); macOS CI job times out at 15m - needs investigation.
- Tests: `npm test` → 25/25 pass locally (needs `node signaling/server.mjs` running and `CHROME` pointed at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`).
- `npx tsc` and `npm run build` pass. `npm audit`: 0 vulnerabilities.
- Windows installer built with electron-builder NSIS, verified installed → launched → served HTTPS → uninstalled cleanly. NOTE: a late packaging fix (ASAR runtime extraction in `desktop/electron/main.mjs`) was being verified when the handoff was scheduled - re-run the install smoke test before publishing that EXE.
- Public release v0.3.0 contains: Windows Setup EXE, Android APK, Android AAB, macOS arm64 DMG, portable receiver ZIP, SHA256SUMS.txt. Linux AppImage/DEB workflow was fixed (homepage metadata + PNG icon + ASAR staging) but not yet green - re-run `gh workflow run desktop.yml`.

## Read these first, in order

1. `PROGRESS.md` - honest completed / pending / blocked status.
2. `V6` / `V5` / `V4` specs are in the chat; the corresponding status maps live in `FEATURE_MATRIX.md`, `BUILD_STATUS.md`, `COMPETITOR_ISSUES.md`, `docs/ALTERNATIVES.md`, `SECURITY_AUDIT.md`, `COMPATIBILITY_DATABASE.json`, `PROGRESS.md`.
3. `BUILD_SCRIPT.md` - phase gates and benchmark/honesty rules.
4. `web/flex.ts`, `web/optimize.ts` - FlexEngine + one-click optimizer (real code, unit-tested).
5. `desktop/electron/main.mjs`, `scripts/stage-electron.mjs` - Windows receiver packaging.

## Non-negotiable rules

- Free local features: no ads, subscriptions, paywalls, watermarks, time limits or mandatory accounts.
- No fake stats, no fake frames counted as captured, no "zero latency" / "guaranteed 240 fps" claims. Experimental 8K/240 fps stay locked unless Experimental channel + real benchmark.
- No DRM or OS permission bypass.
- Preserve working features; run builds and tests after each change; do not duplicate modules or restructure in a big bang.
- Never claim an artifact exists unless it was built and verified.

## Immediate next tasks (in priority order)

1. Finish verifying the ASAR runtime extraction fix in `desktop/electron/main.mjs` with a clean install/uninstall smoke test; upload the working EXE to release v0.3.0 and refresh SHA256SUMS.txt.
2. Re-run `gh workflow run desktop.yml` for Linux AppImage/DEB and macOS; attach any green artifacts to the release.
3. P0 reliability on phone-to-PC: verify real Android APK pairing against the Windows app; fix audio/connection gaps found.
4. V6 §10/§18/§20 additions: in-app benchmark export, trustworthy lockout, crash diagnostics bundle.
5. Keep `PROGRESS.md`, `FEATURE_MATRIX.md` and `BUILD_STATUS.md` updated with evidence.

## Environment limits

No Rust, Android SDK, Xcode or macOS on this Windows machine. Android builds run on GitHub Actions; iOS needs a Mac. Do not pretend those were tested locally.
