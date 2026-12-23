# Validation and benchmark log

Linux cloud, Chromium headless, synthetic desktop source. TypeScript check and Vite build succeeded. The server-mediated browser path displayed 1920 × 1080 media. The test checks advancing playback beyond four seconds and more than 15 total frames. One-second presentation samples fluctuated, including 0 and 20 fps. This is a functional check only. No sustained frame rate, input delay, hardware decoding or end-to-end latency result is established. Direct WebRTC exchanged descriptions but Chromium exposed no usable ICE candidates in this environment. Direct mode needs a separate LAN test.

Automated coverage includes narrow viewport overflow, fresh codes, approval, synthetic browser playback, clean window title and geometry, fullscreen entry and exit, pause/resume, rotation, screenshot and recording downloads, disconnect, abnormal signaling disconnect, ticket rotation, replay rejection and pre-approval message isolation. Neither a recorder nor a phone is simulated by these checks.

Android development package compiled using Kotlin 2.1.20, API 35, D8 8.9.35, Android build tools 35, OkHttp and the WebRTC AAR. APK signatures v2 and v3 verified. API 24 is the manifest floor. No device install, Play signing or Gradle pipeline verification. XcodeGen sources only for iOS. No physical PC performance, Wi-Fi, USB or Apple tests have run.

## Physical release gate

1. Record device, OS, CPU, GPU, RAM, codec, display refresh, sender quality, temperature, power, access point or cable and driver. Start on a 2 GB Celeron with Lite. Repeat on a modern PC and on Android 7, current Android and supported iPhones and iPads.
2. Decline consent, try an expired code, then approve a new session. Rotate, pause and resume. Verify protected content stays protected. Revoke projection, stop from either side, lock and sleep. Check capture indicators and absence of lingering video.
3. Test isolated LAN, load, temporary loss, access point changes, unplugging and reconnecting Ethernet or USB. Verify intentional stops cannot resume. Test session recovery and check whether a lost route needs fresh approval.
4. Run each supported mode for 30 minutes. Record actual resolution, capture, encode, receive, decode and presentation rates, jitter, loss, drops, peak memory, temperatures and A/V drift. Use a high-speed camera and a shared physical timer for glass-to-glass latency. Mark unavailable stats as unknown.
5. Verify clean capture, audio, aspect, privacy on disconnect, sustained recording and return from fullscreen in OBS, TikTok Studio and Streamlabs on each supported host. Compare frame pacing with and without recording.
6. Experimental browser requests for QHD, 8K and 120–480 fps require device validation before they can be described as supported performance. No remote input is implemented.

## Version 0.2

Five test files passed on Linux with Chromium. The browser test intercepted getDisplayMedia to verify the 7680 × 4320 at 480 fps request and simulated cancellation. Its separate playback path used synthetic 1080p media via the bridge. A 320 × 180 VP9 10-bit PQ test pattern was recognized as PQ in a local file. The interpolation test used 320 × 180 VP8 at 24 fps and software WebGL 2. Mode planning, adaptation thresholds, picture controls, privacy blackout, clean output and ticket recovery passed their scripted checks. No native 8K, 480 fps, end-to-end HDR or physical GPU benchmark is implied.
