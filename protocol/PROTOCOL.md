# CastFlow Protocol v0.1

Status: **draft, implemented in `protocol/src/messages.ts` and `signaling/`**.
Transport is local-first: WebSocket signaling on the LAN, WebRTC media
(DTLS-SRTP always; optional frame-level E2EE), UDP broadcast discovery.

## 1. Roles

| Role | Description |
| --- | --- |
| `sender` | Captures a screen (Android, iOS, browser, desktop) and publishes media. |
| `receiver` | Views media (web page, Electron desktop app). Also the pairing authority. |

A receiver instance is the *host*: it owns the signaling server secret, shows
the pairing code and approves devices. Senders are guests.

## 2. Discovery (UDP, optional)

Receivers broadcast on UDP port **47801** every 3 s:

```json
{ "cf": 1, "type": "advertise", "id": "<receiverId>", "name": "DESKTOP-A1",
  "platform": "windows", "port": 47800, "secure": false, "pairing": true }
```

Senders may broadcast `{ "cf": 1, "type": "probe" }`; receivers answer unicast
with the same `advertise` payload. Discovery is a convenience only: QR and
manual IP entry must always work. Web browsers cannot send UDP, so they use the
QR/URL flow.

## 3. Signaling (WebSocket)

Endpoint: `ws://<receiver-host>:47800/ws` (or `wss://` when the receiver is
served over HTTPS). Every message is a JSON object with a `type` field and
protocol version `v: 1`.

### 3.1 Handshake

```
sender → server   { type: "hello", v: 1, clientId, deviceName, platform, appVersion, role: "sender", capabilities }
server → sender   { type: "welcome", v: 1, serverVersion, clientId, iceServers: [], receiver: { id, name, platform } }
```

`capabilities`:

```ts
{
  codecs: ("H264" | "H265" | "AV1" | "VP8" | "VP9")[],
  maxWidth: number, maxHeight: number, maxFps: number,
  audio: boolean, hardwareEncode: boolean
}
```

### 3.2 Pairing

The receiver displays a **6-digit code** valid for 60 s (rotating; the previous
code is accepted for one extra period as grace). Codes are one-time.

```
sender → server   { type: "pair_request", v: 1, code: "482913" }
server → receiver { type: "pair_pending", requestId, deviceName, platform }
receiver → server { type: "pair_response", requestId, approve: true, remember: false }
server → sender   { type: "pair_result", approved: true, sessionToken, expiresAt }
server → sender   { type: "pair_result", approved: false, reason: "denied" | "bad_code" | "rate_limited" }
```

Rules:
- 5 failed attempts per IP per minute, then `rate_limited` for 30 s.
- If the receiver has "auto-approve" enabled, the server still requires a valid
  code and records the approval in the UI log; `pair_pending` is skipped.
- `sessionToken` is HMAC-SHA256 signed by a per-install receiver secret:
  `{ sid, cid, jti, iat, exp }`, default lifetime 12 h, revoked on demand.
- Remembered devices are keyed by `clientId` + public device info and can be
  revoked from the receiver UI.

### 3.3 Session

```
sender → server   { type: "join", v: 1, sessionToken }
server → sender   { type: "joined", sessionId, peers: [{ clientId, role, deviceName }] }
server → receiver { type: "peer_joined", peer: { clientId, role, deviceName } }
sender → server   { type: "signal", to: "<receiverClientId>", kind: "offer", payload: { sdp } }
server → receiver { type: "signal", from: "<senderClientId>", kind: "offer", payload: { sdp } }
receiver → sender { type: "signal", kind: "answer", payload: { sdp } }   (relayed)
both   ⇄ server   { type: "signal", kind: "ice", payload: { candidate, sdpMid, sdpMLineIndex } }
```

The server relays `signal` and `control` between session members; it never
parses SDP beyond size validation.

### 3.4 Control plane

Relayed to the other peer(s) of the session:

```json
{ "type": "control", "action": "pause" | "resume" | "rotate" | "stop" |
  "set_profile" | "request_keyframe", "value": 90 }
```

`set_profile` value is a profile id (see §5). The sender applies it to the
encoder and reports what it actually achieved in its stats.

### 3.5 Stats feedback

The receiver sends measured reception stats once per second so the sender can
adapt bitrate. These are **measurements, not guarantees**:

```json
{ "type": "stats", "fpsDisplayed": 59.2, "fpsDecoded": 59.4, "bitrateKbps": 8120,
  "lossPct": 0.2, "jitterMs": 4.1, "rttMs": 12, "width": 1920, "height": 1080 }
```

`fpsDisplayed` is counted from actual presented frames
(`requestVideoFrameCallback`), never from duplicated or interpolated frames.

### 3.6 Errors and lifecycle

```
{ "type": "error", "code": "bad_token" | "rate_limited" | "session_full" |
  "bad_message" | "peer_gone" | "not_paired", "message": "human readable" }
{ "type": "ping", "t": 1234 }  /  { "type": "pong", "t": 1234 }
```

Close codes: `4001` pairing failed, `4002` token expired/revoked, `4003`
protocol violation, `4009` receiver shutting down. Peers send `{type:"bye"}`
before closing. Max message size: 256 KB (SDP can be large).

## 4. Media

- WebRTC `RTCPeerConnection`, video first, optional audio.
- Codec preference: **H.264** (hardware-friendly, broad receiver support),
  then H.265/AV1 only if both sides advertised them, VP8/VP9 fallback for
  browsers without H.264.
- Sender tuning: `contentHint = "detail"` for text/slides,
  `"motion"` for games; `degradationPreference = "maintain-resolution"` for
  presentations and `"balanced"` for gaming.
- Congestion control: WebRTC's native GCC; sender caps `maxBitrate` per profile
  and reacts to `stats` loss/jitter by stepping down, never up beyond the
  negotiated profile.
- Jitter buffer: browsers own it; the native receivers configure
  `playout-delay` (min/max) per profile. Gaming = low delay, Quality = smooth.

## 5. Profiles

| id | Resolution | FPS | Bitrate target | Available when |
| --- | --- | --- | --- | --- |
| `battery` | 720p | 30 | 2.5 Mbps | always |
| `balanced` | 1080p | 60 | 8 Mbps | sender supports 1080p60 |
| `quality` | QHD (2560×1440) | 60 | 16 Mbps | sender + receiver + codec + display support it |
| `gaming` | up to 1080p | 120 | 12 Mbps | device reports ≥ 120 Hz and encoder support |
| `experimental` | up to QHD | up to 240 | 30 Mbps | **all** components report support and a benchmark confirmed the exact combination |

Unavailable profiles are disabled in the UI with the reason shown. A profile is
a *requested target*: the dashboard shows what was actually captured, encoded,
decoded and displayed.

## 6. Latency and honesty

- Reported latency is only what was measured: network RTT from ICE stats, and
  glass-to-glass only from an external high-speed-camera benchmark.
- No message may claim "zero latency", "guaranteed 240 fps", or "zero dropped
  frames". The UI surfaces measured values and p95 where a benchmark exists.
