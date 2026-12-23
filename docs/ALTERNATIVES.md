# Alternatives when a primary technology is unavailable

Status legend: **Implemented** · **Available by configuration** · **Documented** ·
**Not implemented** · **Blocked here** (hardware, OS, credentials or toolchain).

| Limitation | Primary technology | Alternative solution | CastFlow status |
| --- | --- | --- | --- |
| Android USB casting fails | ADB/scrcpy | Native MediaProjection over USB tethering | Implemented (app + tethering path); device test pending |
| iPhone USB casting unavailable | Supported native connection | ReplayKit over USB tethering where supported, or local Wi-Fi | Documented; iPhone USB tethering gives an IP route, ReplayKit still required |
| iPhone screen control unavailable | Remote touch control | View-only casting with physical phone controls | Implemented (view-only by design; no remote input promised) |
| Phone cannot capture native 8K | Native screen capture | Desktop GPU upscaling to 8K | Not implemented; if added it must be labeled "upscaled", never native 8K |
| Phone cannot produce 240 FPS | Native high-FPS capture | Optional desktop frame interpolation | Partially: optional shader interpolation exists, off by default, never counted as captured frames |
| Hardware encoding unavailable | GPU encoder | Alternative hardware encoder or software encoding | Implemented by WebRTC/Chromium fallback; dashboard shows the actual decoder |
| Wi-Fi connection unstable | WebRTC | USB, Ethernet or local hotspot | Implemented (hotspot/USB tether detection, interface picker) |
| Automatic discovery fails | mDNS | QR code or manual IP pairing | Implemented (QR + manual IP always available) |
| Internal audio unavailable | Native audio capture | Alternative audio routing or external audio input | Partial: browser depends on the selected surface and OS; no mic forwarding yet |
| Teammate voice chat missing | Internal audio forwarding | Bluetooth or external audio routing | Documented; protected/inaccessible audio is never promised |
| Virtual capture card unavailable | Native virtual camera | OBS source plugin or shared-memory output | Partial: clean OBS-friendly window output works; native plugin/virtual camera not implemented |
| Cloud GPU processing too expensive | Hosted GPU server | Local GPU processing or self-hosted server | Documented (local by default; CloudCast is optional and self-hosted) |
| Browser cannot capture phone screen | Browser capture API | Native mobile companion application | Implemented (Android/iOS sender apps; browser capture only where supported) |
| Internet unavailable | CloudCast | Fully offline local casting | Implemented (LAN, hotspot and USB tethering need no internet) |
| High-resolution casting overheats phone | Native high-resolution encoding | Lower-resolution capture with desktop enhancement | Partial: thermal-aware profiles; desktop enhancement is not implemented |
| AV1 unsupported | AV1 | H.265 or H.264 | Implemented (capability ladder in the profile plan; H.264 first) |
| Recording causes lag | Real-time re-encoding | Direct recording of the encoded stream | Not implemented; the receiver records the decoded stream with MediaRecorder |
| iOS build unavailable on Windows | Xcode | macOS build machine or macOS CI runner | Blocked here: desktop DMG builds on macOS CI, the iOS app needs Xcode + Apple signing |
| Screen-capture permission revoked | Existing capture session | Request authorization again | Implemented (system stop handling, prompt, AutoRecover) |
| Protected content appears black | Screen capture | Explain the restriction, support permitted content only | Implemented (black-screen detector explains it; no bypass) |
