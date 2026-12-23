# COMPETITOR_ISSUES.md

Development database of documented problems in screen-casting products, and what
CastFlow does about them.

**Rules**
- No invented reviews or quotes. Every entry must have a real source URL and a date.
- Distinguish **confirmed technical limitation** (official docs or project README) from
  **individual user report** (a single review or issue - needs reproduction).
- Do not copy proprietary code. GPL/AGPL projects are reference only.
- An entry is only `Fixed` with a regression test and a verification result.

**Fields**: ID · application · source URL · date · platform · category · symptoms ·
possible causes · severity (Critical/High/Medium/Low/Expected) · proposed CastFlow
solution · implementation status · regression test · verification.

## Confirmed limitations (seeded 2026-12-23)

| ID | App / component | Source | Platform | Category | Symptom | Cause | Sev. | CastFlow solution | Status | Regression test | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C-001 | UxPlay (AirPlay mirror server) | https://github.com/FDH2/UxPlay (README) · 2026-12-23 | iOS sender → any receiver | Protected content | Video from the Apple TV app is black while audio plays | Apple FairPlay video DRM cannot be decrypted | Expected | Explain protected content in the black-screen detector; never retry-loop or bypass | Implemented (diagnostic overlay) | Cast a DRM-protected video; expect a clear message and no recovery loop | Pending real device |
| C-002 | Android MediaProjection | https://developer.android.com/media/grow/media-projection · 2026-12-23 | Android sender | Permissions | Second capture on the same token throws `SecurityException` | The projection token is one-use per session | High | One virtual display per token; request consent again for a new session | Implemented (verify in `android/`) | Stop and restart casting → new consent dialog | Pending device |
| C-003 | Android MediaProjection | same | Android 14+ | Reliability | Stream dies on screen lock or when the user taps the system chip | OS auto-stops the projection | High | Handle `onStop()`, prompt to restart, AutoRecover the UI | Implemented (verify in `android/`) | Lock the phone mid-cast → receiver shows recovery, re-consent offered | Pending device |
| C-004 | Browser `getDisplayMedia` | https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia · 2026-12-23 | All browsers | Permissions | "Share" button does nothing on `http://192.168.x.x` | Secure context + transient activation required; permission cannot persist | High | HTTPS/WSS phone mode with self-signed cert, clear trust instructions; native sender otherwise | Implemented (`Phone.cmd`, `--https`) | Open over plain HTTP LAN → clear warning; over HTTPS → capture works | Verified by design; device test pending |
| C-005 | Miracast / Windows Wireless Display | https://learn.microsoft.com/en-us/uwp/api/windows.media.miracast.miracastreceiver · 2026-12-23 | Android → Windows | Connectivity | Phone cannot find the PC; "Projecting to this PC" missing | Miracast requires Wi-Fi Direct hardware and the Wireless Display optional feature | Medium | Detect and explain; fall back to CastFlow over Wi-Fi/hotspot/browser | Documented (`docs/FIREWALL.md`, receiver UI) | Ethernet-only PC → UI explains instead of failing silently | Pending hardware |
| C-006 | Miracast + phone hotspot | https://github.com/albfan/miraclecast (P2P via wpa_supplicant) · 2026-12-23 | Android → Windows | Connectivity | Discovery fails while the hotspot is on | One Wi-Fi radio shared by hotspot and Wi-Fi Direct | Medium | Explain the conflict; prefer CastFlow direct over the hotspot when both ends are CastFlow | Documented | Enable hotspot → warning shown; CastFlow direct still works | Pending device |
| C-007 | AirPlay on Windows/Linux | https://github.com/FDH2/UxPlay · 2026-12-23 | iOS → Windows/Linux | Availability | iPhone Screen Mirroring does not list the PC | No native AirPlay receiver; UxPlay is GPL and not bundled | Medium | Guide to a separately installed receiver, or use the CastFlow iOS app; on macOS capture the built-in AirPlay Receiver | Documented | Windows without UxPlay → UI offers the CastFlow iOS app path | Verified in UI |
| C-008 | scrcpy (USB) | https://github.com/Genymobile/scrcpy (README) · 2026-12-23 | Android → desktop | Setup | Requires USB debugging enabled and authorized | ADB is the transport | Medium | CastFlow app needs only the MediaProjection consent dialog; USB tethering documented without ADB | Alternative implemented | Fresh Android device → CastFlow connects without developer options | Pending device |
| C-009 | scrcpy / Moonlight / Sunshine (performance context) | respective READMEs · 2026-12-23 | Desktop | Performance | Users expect console-like smoothness | Encode/decode/capture/network costs | Medium | Show separate measured capture/encode/decode/present rates; adaptive profiles; never claim a guaranteed rate | Implemented (stats dashboard) | Compare requested vs measured FPS in every mode | Continuous |
| C-010 | Deskreen | https://github.com/pavlobu/deskreen (AGPL-3.0) · 2026-12-23 | Desktop | Licensing | Cannot reuse its code in a permissive project | AGPL | Low | Independent implementation; reference ideas only | Done | License audit shows no copied AGPL code | Verified |

## Pending research queue

Fetch and record sourced entries for: DouWan, AirDroid Cast, ApowerMirror, LetsView,
Reflector, AirServer, Vysor, Mirroring360, LonelyScreen, iMyFone MirrorTo, Wondershare
MirrorGo, Samsung Smart View, Microsoft Phone Link, AnyDesk.

For each: open the official support pages and the public issue trackers, record the
exact URL and date, classify as confirmed limitation or user report, and add a
regression test column. Commercial apps rarely publish code, so prefer their help
centre and public reviews with links - never paraphrase without a source.

## Known environment causes (not app bugs)

- Router AP/client isolation blocks phone → PC traffic. Use the phone hotspot or USB tethering.
- Windows Firewall blocks inbound LAN traffic until allowed on the Private profile.
- VPN adapters can steal the route; disable during testing.
- Charging-only USB cables carry no data.
