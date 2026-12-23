# Security audit

Date: 2026-12-23 · Scope: `signaling/`, `web/`, `desktop/electron/`, build outputs.
Method: source review of the first-party code, header/response checks against the running
receiver, full browser regression test, `npm audit`. This is a lightweight self-audit, not
a third-party penetration test.

## Summary

No critical or high findings in first-party code. One hardening gap was found and fixed.
Several risks are accepted because they come from the operating system or the LAN trust
model, and are documented instead of being hidden.

## Findings

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| S-1 | Medium | The served receiver UI had no Content-Security-Policy, `X-Content-Type-Options` or anti-framing header. | **Fixed**: `script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `media-src 'self' blob:`, `connect-src 'self' ws: wss:`, `frame-ancestors 'none'`, plus `nosniff` and `X-Frame-Options: DENY`. Verified with curl headers and the full browser test. |
| S-2 | Medium | The Windows installer and macOS DMG are unsigned (SmartScreen/Gatekeeper warn). | **Accepted**: fixing it needs a purchased code-signing certificate and Apple notarization. SHA-256 checksums are published on the release. The app never asks users to bypass OS warnings. |
| S-3 | Low | A 6-digit pairing code could be guessed. | **Mitigated**: codes are single-use, rotate every 120 s, and an IP is cut off after 10 attempts in the window. Recommendation: exponential lockout instead of a plain close. |
| S-4 | Low | Remembered "trusted" device IDs are self-declared by the sender. | **By design**: they are a convenience label; the pairing code and receiver approval remain the security boundary. Documented in the UI and store. |
| S-5 | Low | Local server (bridge) mode lets the signaling server read decoded media. | **By design**: requires an explicit checkbox, is labeled "the server can read the stream", and is only for trusted servers. Direct WebRTC is the default. |
| S-6 | Info | Static receiver files are served without authentication on the LAN. | **By design**: the UI contains no secrets. Pairing happens over the WebSocket with a code. |
| S-7 | Info | The APK is debug-signed; the macOS DMG is not notarized. | **Accepted**: release signing needs the owner's keys. Documented on the release. |

## Positive controls verified

- WebSocket origin check, 4 MiB payload cap, strict static path allow-list (no traversal).
- Session tokens are random UUIDs, in-memory, short-lived, and replay is rejected (tested).
- Self-signed certificate with a printed SHA-256 fingerprint for comparison.
- No account, telemetry or analytics; media stays local by default.
- Protected/DRM content is never bypassed; the black-screen detector explains it.

## Dependency audit

`npm audit` on 2026-12-23: **0 vulnerabilities**.

## Next actions

1. Code-signing certificate for Windows (and Apple Developer signing for macOS).
2. Exponential pairing lockout with a persistent counter.
3. Third-party review of the WebRTC session handling before a 1.0 release.
