# BUILD_STATUS

Updated 2026-12-23. Only artifacts that exist are listed.

| Artifact | Where | Size | Verified |
| --- | --- | --- | --- |
| Windows installer `CastFlow-Setup-0.3.0.exe` | GitHub release v0.3.0 | ~113 MB | Yes - clean install, unpacked runtime from ASAR, launched native window, HTTPS 200, uninstaller removed all files and shortcuts |
| Linux AppImage / DEB | GitHub release v0.3.0 / CI artifact | ~100 MB each | Built by `desktop.yml` on ubuntu-latest |
| Android APK `CastFlow-Android-0.3.0.apk` | GitHub release v0.3.0 | ~49 MB | CI build only (debug-signed, no device test) |
| Android AAB | Release v0.3.0 (once uploaded) / CI artifact | - | CI build only, unsigned |
| macOS DMG (arm64) | Release v0.3.0 (once uploaded) | ~119 MB | CI build only, not notarized |
| Portable receiver `CastFlow-Receiver-0.3.zip` | GitHub release v0.3.0 | ~1 MB | Browser-based, needs Node + Chrome/Edge |
| Web receiver | `dist/` (built by `npm run build`) | - | Typecheck + Vite build pass |
| SHA-256 checksums | `SHA256SUMS.txt` on the release | - | Generated from the uploaded files |
| Linux AppImage / DEB | Not yet | - | Blocked: `.deb` metadata fixed, CI re-run pending |
| iOS IPA | Not yet | - | Blocked: needs macOS, Xcode and Apple signing |
| OBS plugin / virtual camera | Not yet | - | Needs C++ OBS SDK and a signed driver |

Build commands and gates: `BUILD_SCRIPT.md`. Environment limits and pending work:
`PROGRESS.md`.
