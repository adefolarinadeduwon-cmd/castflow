# Handoff brief for ChatGPT classic — CastFlow

**Do not rebuild the project. Do not duplicate modules. Do not edit blindly.**
Work category by category using `CATEGORIES.md`. One category per run, then
build, test, install on this PC and publish.

## Where everything is

- Repo: `C:\Users\DELL\Downloads\castflow` (`git main`, already authenticated with `gh`).
- GitHub: https://github.com/adefolarinadeduwon-cmd/castflow
- Releases: https://github.com/adefolarinadeduwon-cmd/castflow/releases/tag/v0.3.4
- Latest Windows EXE: `release-assets\CastFlow-Setup-0.3.4.exe` (also installed on this PC at `C:\Users\DELL\AppData\Local\Programs\CastFlow`).
- Handoff folder with a copy of the EXE + checksums: `C:\Users\DELL\Downloads\CastFlow-Handoff`

## First 5 commands (run these before any edit)

```
cd C:\Users\DELL\Downloads\castflow
git status
git log --oneline -8
node --check signaling/server.mjs
$srv = Start-Process node -ArgumentList "signaling/server.mjs" -PassThru -WindowStyle Hidden; $env:CHROME="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"; npm test; taskkill /PID $srv.Id /T /F
```

Expected: **35/35 tests pass** (or more). If any fail, fix them first.

## The automatic release command (after EVERY fix)

```
powershell -ExecutionPolicy Bypass -File scripts/release-now.ps1 -Version 0.3.5 -Notes "What changed"
```

It: typechecks → builds web → sets version → builds the NSIS EXE (with retry
for Windows Defender file locks) → clean install/smoke test/HTTPS 200 → installs
the latest build on this PC and launches it → commits & pushes `main` → creates
the GitHub release with SHA-256 checksums. Use `-SkipBuild` only if the EXE for
that exact version already exists.

## Rules

- Free local features forever: no subscription, ads, watermarks, paywalls, time limits, mandatory accounts.
- No fake stats, no fake frames counted as captured, no "zero latency" or
  "guaranteed 240 fps". Experimental 8K/240 stay locked unless the Experimental
  channel is chosen and the exact device pair is benchmarked.
- Never bypass DRM, OS permissions or capture consent.
- Preserve working code; update `PROGRESS.md`, `FEATURE_MATRIX.md`, `BUILD_STATUS.md` with evidence.
- Environment: Windows, Node 24, Edge, `gh` authenticated (repo + workflow scopes). No Rust, Android SDK or Xcode. Android/iOS/macOS builds run on GitHub Actions.

## Category ownership

See `CATEGORIES.md`. Start with **Connections** or whichever category the user
names. Pull (`git pull --rebase`) before starting so OpenCode and Codex changes
merge cleanly. Report what was verified, not what was intended.
