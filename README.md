**Downloads:** [GitHub Releases](https://github.com/adefolarinadeduwon-cmd/castflow/releases) (Windows installer, Android APK) | [live web receiver](https://castflow-receiver.goofyfirefly4.chatgpt.site/)

[Free downloads](https://castflow-receiver.goofyfirefly4.chatgpt.site/) Â· [GitHub and build guide](GITHUB.md)

# CastFlow 0.3 Â· Free desktop receiver

Extract the entire archive. Install Node.js 24 and Chrome (Chromium on Linux). Keep the terminal open while casting. Stop with Ctrl+C.

**No phone app** â€” Run Start.cmd on Windows or `sh Start.sh` on macOS/Linux. Choose Built-in cast. First receive the phone screen through Windows Wireless Display, macOS AirPlay Receiver or a compatible external receiver. Then grant window capture permission and select the receiver window. If audio is available, select it in the sharing dialog and unmute in CastFlow. Keep the captured window visible.

**Phone browser** â€” Only on a trusted private network, run Phone.cmd or `sh Phone.sh`. This enables HTTPS/WSS on port 4173 across interfaces and advertises _castflow._tcp with Bonjour. Do not forward the port publicly. Pairing requires user approval. A generated certificate may require manual trust on both devices. Its public copy is ~/.castflow/receiver.crt. Verify its SHA-256 fingerprint against the terminal via an independent channel. Never share receiver.pem, which includes the private key. Some phones reject self-signed certificates. Prefer a trusted certificate covering the selected IP or use your private DNS name and open it manually. Run `node desktop/launch.mjs --cert fullchain.pem --key key.pem` with your own files.

**Network** â€” Open Network on the PC at https://127.0.0.1:4173. Choose the LAN adapter, phone hotspot or USB tether. The picker remembers the interface in this browser and refreshes every ten seconds. Possible tether labels are estimates. Verify the network before scanning. Restart Phone after a new address appears to regenerate the certificate if needed. Carrier restrictions, hotspot isolation or power saving can interrupt casting. Miracast may need the hotspot turned off.

**Windows** â€” Allow Node.js on private networks only. An optional administrator helper, firewall.ps1, opens TCP 4173 for Node from the local subnet on private profiles. Run with -WhatIf to preview or -Remove to revoke. Direct WebRTC also needs peer traffic allowed by your firewall. Use the browser server mode only on a trusted server.

| Phone method | Computer | Status |
| --- | --- | --- |
| Smart View / Miracast | Windows Wireless Display | Experimental window capture. Needs Wi-Fi Direct and the optional feature |
| iPhone Screen Mirroring | Mac with AirPlay Receiver | Experimental screen capture with macOS permission |
| AirPlay on Windows/Linux | Separately installed UxPlay | External receiver, unverified |
| Miracast on Linux | Separately installed MiracleCast | External receiver, unverified |
| Google Cast | All | Native discovery unsupported. External receiver required |
| Browser screen sharing | All | Requires getDisplayMedia and trusted HTTPS. Usually absent in phone browsers including iOS Safari |
| Hotspot / USB networking | All | Requires an accessible IP route. No USB debugging required |

CastFlow does not bundle UxPlay or MiracleCast or implement their discovery protocols. Do not capture protected content. Chrome, Node and optional receiver software are separate installations.

Plan and capability matrix

|Endpoint|Path|Validation needed|
|---|---|---|
|Android 7+|MediaProjection + libwebrtc Surface capture, platform encoder factory|physical consent, codec, rotation and OEM testing|
|iOS/iPadOS|ReplayKit broadcast upload extension + WebRTC|Xcode signing, device, audio and extension memory limits|
|Windows/macOS/Linux|Chromium app window and local Node server|OS packaging and GPU testing|
|Modern web|React receiver, optional desktop browser display capture|secure context, LAN ICE reachability|
|Cable|IP over user-configured USB tether or Ethernet|drivers, host routing, carrier and device support|

Build media negotiation first, then consent and pairing, mobile adapters, stats, receiver controls and integration tests. No remote input. ScreenCaptureKit targets Mac capture here. Use ReplayKit for iOS system broadcasts. No Android SDK, Apple SDK or physical phones present on this Linux host. Test transport with synthetic content, never infer hardware performance.

## Run the receiver

Use Node.js 24. From the project root run `npm ci`, `npm run build` and `npm start`. Open http://127.0.0.1:4173. For a dedicated Chromium window, run `node desktop/launch.mjs` instead of npm start. Set BROWSER to the Chrome or Chromium executable if necessary. Each receiver tab has an independent code. Use multiple windows for multiple devices.

For a two-tab test, select Share this screen. Enter the receiver code, request a connection, then accept on the receiver. Choose a screen or another window on the sender. If no direct route exists, pair again and enable local server mode before sharing. This mode uses WebM via the signaling server, which can read the video. Only use it with a server you trust. Loopback HTTP is for same-machine testing. Never expose an unencrypted server on a LAN.

## Connect a phone

Host on a computer on the phone's network. Supply an HTTPS certificate trusted by both devices with a hostname matching your local DNS entry. A public certificate with local DNS is one option. Android's default trust policy may reject user-installed CAs. Keep private keys outside the project. Example for a POSIX shell

```sh
HOST=0.0.0.0 CERT=/secure/fullchain.pem KEY=/secure/key.pem PUBLIC_URL=https://cast.example.org:4173 npm start
```

Use the same HTTPS address on your computer and in the Android app. Permit TCP 4173 and peer WebRTC traffic on the private network. Disable client isolation only on networks you administer. The cloud preview requires browser authentication and is unsuitable as the APK's signaling address.

1. Install the development APK on a test device. For a local build, open android/ in Android Studio with SDK 35, JDK 17 and Gradle 8.11.1. Run `gradle :app:assembleDebug`. For release, use your own signing configuration and test the release variant.
2. Enter the HTTPS address and six digits. Select Share screen and grant Android's system prompt. Accept the matching request on the receiver within 30 seconds. Stop from the app, notification, or receiver. Never accept an unknown sender.
3. For wired use, connect a data-capable cable and enable supported USB networking, or use a USB Ethernet adapter. Check the receiver address routes over the cable and disable Wi-Fi for a controlled wired test. The USB tab gives setup instructions. It cannot force interface selection. No ADB, direct USB driver or proprietary Lightning streaming is included.
4. For wireless gaming, use a wired receiver and a nearby uncongested 5 or 6 GHz access point if available. Gaming targets 1080p120 on browser senders and 720p60 on recent Android builds. Try Eco for browser capture at 720p30 under congestion. Compare round-trip time, jitter, frame drops and displayed rate. Network RTT excludes capture, encode, display and input latency.

## iOS developer build

On macOS install XcodeGen and Xcode, replace the sample bundle identifiers and app group consistently in ios/, then run `cd ios && xcodegen generate`. Open CastFlow.xcodeproj, assign a signing team to both targets, enable their shared app group and test on a provisioned device. Enter the HTTPS address and code, prepare the broadcast and start via the system picker. Approve on the receiver. Stop via Control Center. The source targets iOS 16+. iOS 5 has no ReplayKit broadcast extension. This project has not been built on Apple hardware. TestFlight and store releases require appropriate developer enrollment.

## Tests and limitations

Run `npm test` with the local server running and Chromium and FFmpeg installed. Set CHROME to its executable. Use `DIRECT=1 node tests/browser.mjs` to require direct WebRTC. See [validation](docs/validation.md) and [protocol](protocol/README.md).

The receiver supports fit/fill, rotation, fullscreen (F), audio mute (M), screenshot (S) and recording (R). Files are saved locally in source orientation. Browser audio depends on the selected surface and OS. Mobile senders are video-only. The web receiver is a responsive browser app. Desktop uses the same engine. Native desktop packages, hardware decoder guarantees, trusted-device storage, automatic discovery, remote input, built-in QR scanner and offline web installation are pending. A camera scan opens the browser pairing page. Native senders use manual entry.

No account, ad, watermark, relay subscription or fee is required. Hosting, certificates, Apple enrollment and store signing/distribution may have costs.

## Recorder setup and low-memory PCs

For the prebuilt receiver ZIP, extract the entire folder and use Start.cmd on Windows or `sh Start.sh` on macOS/Linux. Install Node.js 24 and Chrome (Chromium on Linux) first. No npm install or compilation is required for this archive. If the browser executable cannot be located, open http://127.0.0.1:4173 while the server is running. Stop with Ctrl+C. The same HTTPS configuration applies to phone casting.

Select **Capture output** once connected or press O. The window title changes to **CastFlow Output**. In OBS or Streamlabs add Window Capture, or use TikTok Studio's window source. Pick this window and capture the client area. F switches fullscreen for a display source. Capture application audio separately where available. Use O or double-click to return and X to stop. Pause or disconnect blanks the output until you leave clean mode. Keep the window visible and avoid capturing the recorder preview itself. This is a window source, not a virtual camera, HDMI device or game hook.

Lite requests 960Ã—540 at 24 fps and reduces the local WebM encoder target to 1.25 Mbps. Auto-selects Lite when a browser reports 2 GiB or less or at most two logical processors, unless a saved preference overrides it. Check manually if the browser hides device specs. Android 7â€“9 uses conservative settings up to 720p/30. The receiver uses one video surface in both modes. The OS and browser schedule hardware decoding and compositing where available. Enable browser hardware acceleration, avoid running simultaneous local and external recording, and close unused tabs. Local recording holds chunks until stop. Use the external recorder for long sessions. A 2 GB Celeron is a test target, not a verified minimum.

## CastFlow 0.2 picture and performance

* Select the quality button next to Capture output before starting. 8K requests 7680 Ã— 4320 at 60 fps, 480 fps requests 1280 Ã— 720, and 8K Â· 480 requests both. These experimental constraints are passed to browser capture. They do not change a phone's native mirroring protocol. Choose Lite or Balanced if the browser refuses, overheats or stutters.
* Choose Local sources at the bottom to preview an existing receiver window or a video file. The file plays locally on repeat. On a computer already running a compatible AirPlay or Miracast receiver, connect your phone there first and select its window in CastFlow. CastFlow does not implement AirPlay, Google Cast or Miracast discovery.
* Choose Picture to correct brightness, contrast and saturation. Auto correct samples the current frame locally. Native color resets adjustments and leaves HDR handling to the browser. Look for PQ or HLG in View details. A decoder reporting PQ does not prove the display is operating in HDR. The WebM fallback uses VP8 and SDR.
* Motion interpolation is experimental. The optional WebGL 2 shader predicts intermediate images using a learned local motion classifier. It is intended for SDR material at 12â€“41 fps up to 1080p. Higher input rates skip prediction. It can produce ghosting and increase latency. Leave it off for competitive gameplay. Generated submissions are counted separately and may miss the display refresh. No DLSS, game engine hooks or vendor SDK is included.
* Press B to mute and hide the receiver locally. Click the black area to restore. This does not suspend capture, network transmission or an ongoing recording. Use X to end the session. External window capture includes picture adjustments. Internal screenshots and recordings use the underlying stream.
* View details exports a JSON snapshot. The quality panel shows a VP9 capability estimate. Actual codecs may differ. The browser chooses hardware or software decoding. WebGL requests a high-performance context and may run in software.
