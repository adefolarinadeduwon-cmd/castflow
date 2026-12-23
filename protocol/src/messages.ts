/**
 * CastFlow protocol v0.1 - shared message and domain types.
 * Every transport (WebSocket signaling, UDP discovery) exchanges these shapes.
 */

export const PROTOCOL_VERSION = 1 as const;

export type Role = "sender" | "receiver";
export type Platform = "android" | "ios" | "windows" | "macos" | "linux" | "web" | "unknown";
export type CodecId = "H264" | "H265" | "AV1" | "VP8" | "VP9";
export type ProfileId = "battery" | "balanced" | "quality" | "gaming" | "experimental";

export interface Capabilities {
  codecs: CodecId[];
  maxWidth: number;
  maxHeight: number;
  maxFps: number;
  audio: boolean;
  hardwareEncode: boolean;
}

export interface PeerInfo {
  clientId: string;
  role: Role;
  deviceName: string;
  platform: Platform;
  capabilities?: Capabilities;
}

export interface ReceiverInfo {
  id: string;
  name: string;
  platform: Platform;
}

/* ------------------------------------------------------------------ */
/* Client -> server                                                    */
/* ------------------------------------------------------------------ */

export interface HelloMessage {
  type: "hello";
  v: typeof PROTOCOL_VERSION;
  clientId: string;
  deviceName: string;
  platform: Platform;
  appVersion: string;
  role: Role;
  capabilities?: Capabilities;
}

export interface PairRequestMessage {
  type: "pair_request";
  v: typeof PROTOCOL_VERSION;
  code: string;
}

export interface PairResponseMessage {
  type: "pair_response";
  requestId: string;
  approve: boolean;
  /** Persist the device in the receiver's trusted list. */
  remember?: boolean;
}

export interface JoinMessage {
  type: "join";
  v: typeof PROTOCOL_VERSION;
  sessionToken: string;
}

export type SignalKind = "offer" | "answer" | "ice";

export interface SignalMessage {
  type: "signal";
  to?: string;
  from?: string;
  kind: SignalKind;
  payload: { sdp?: string; candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
}

export type ControlAction =
  | "pause"
  | "resume"
  | "rotate"
  | "stop"
  | "set_profile"
  | "request_keyframe";

export interface ControlMessage {
  type: "control";
  action: ControlAction;
  value?: number | string;
}

/**
 * Sender -> receiver. Honest, measured sender-side numbers. A field the
 * platform cannot measure is omitted rather than faked.
 */
export interface SenderStatsMessage {
  type: "sender_stats";
  captureFps: number;
  encodeFps: number;
  bitrateKbps: number;
  width: number;
  height: number;
  profile?: ProfileId;
  encoderQueueMs?: number;
  qualityLimitation?: string;
}

export interface StatsFeedbackMessage {
  type: "stats";
  fpsDisplayed: number;
  fpsDecoded: number;
  bitrateKbps: number;
  lossPct: number;
  jitterMs: number;
  rttMs: number;
  width: number;
  height: number;
}

export interface PingMessage {
  type: "ping";
  t: number;
}

export interface PongMessage {
  type: "pong";
  t: number;
}

export interface ByeMessage {
  type: "bye";
}

export type ClientMessage =
  | HelloMessage
  | PairRequestMessage
  | PairResponseMessage
  | JoinMessage
  | SignalMessage
  | ControlMessage
  | SenderStatsMessage
  | StatsFeedbackMessage
  | TrustedListRequestMessage
  | TrustedRevokeMessage
  | PingMessage
  | ByeMessage;

/* ------------------------------------------------------------------ */
/* Server -> client                                                    */
/* ------------------------------------------------------------------ */

export interface WelcomeMessage {
  type: "welcome";
  v: typeof PROTOCOL_VERSION;
  serverVersion: string;
  clientId: string;
  iceServers: Array<{ urls: string; username?: string; credential?: string }>;
  receiver: ReceiverInfo;
}

export interface PairPendingMessage {
  type: "pair_pending";
  requestId: string;
  deviceName: string;
  platform: Platform;
}

export interface PairResultMessage {
  type: "pair_result";
  approved: boolean;
  sessionToken?: string;
  expiresAt?: number;
  reason?: "denied" | "bad_code" | "rate_limited" | "expired";
}

/** Server -> receiver only: the current rotating pairing code and QR URLs. */
export interface PairingCodeMessage {
  type: "pairing_code";
  code: string;
  expiresAt: number;
  webUrl: string;
  nativeUrl: string;
}

export interface TrustedDevice {
  clientId: string;
  deviceName: string;
  platform: Platform;
  addedAt: number;
  lastSeenAt: number;
}

export interface TrustedListRequestMessage {
  type: "trusted_list_request";
}

export interface TrustedListMessage {
  type: "trusted_list";
  devices: TrustedDevice[];
}

export interface TrustedRevokeMessage {
  type: "trusted_revoke";
  clientId: string;
}

export interface JoinedMessage {
  type: "joined";
  sessionId: string;
  peers: PeerInfo[];
}

export interface PeerJoinedMessage {
  type: "peer_joined";
  peer: PeerInfo;
}

export interface PeerLeftMessage {
  type: "peer_left";
  clientId: string;
}

export interface ErrorMessage {
  type: "error";
  code: ErrorCode;
  message: string;
}

export type ErrorCode =
  | "bad_token"
  | "rate_limited"
  | "session_full"
  | "bad_message"
  | "peer_gone"
  | "not_paired"
  | "protocol_mismatch";

export type ServerMessage =
  | WelcomeMessage
  | PairingCodeMessage
  | PairPendingMessage
  | PairResultMessage
  | TrustedListMessage
  | JoinedMessage
  | PeerJoinedMessage
  | PeerLeftMessage
  | SignalMessage
  | ControlMessage
  | SenderStatsMessage
  | StatsFeedbackMessage
  | ErrorMessage
  | PingMessage
  | PongMessage;

export type AnyMessage = ClientMessage | ServerMessage;

/* ------------------------------------------------------------------ */
/* Discovery                                                           */
/* ------------------------------------------------------------------ */

export const DISCOVERY_PORT = 47801;
export const DEFAULT_HTTP_PORT = 47800;

export interface DiscoveryAdvertise {
  cf: typeof PROTOCOL_VERSION;
  type: "advertise";
  id: string;
  name: string;
  platform: Platform;
  port: number;
  secure: boolean;
  pairing: boolean;
}

export interface DiscoveryProbe {
  cf: typeof PROTOCOL_VERSION;
  type: "probe";
}

export type DiscoveryMessage = DiscoveryAdvertise | DiscoveryProbe;

/* ------------------------------------------------------------------ */
/* Profiles                                                            */
/* ------------------------------------------------------------------ */

export interface ProfileSpec {
  id: ProfileId;
  label: string;
  width: number;
  height: number;
  fps: number;
  maxBitrateBps: number;
  experimental: boolean;
  description: string;
}

export const PROFILES: Record<ProfileId, ProfileSpec> = {
  battery: { id: "battery", label: "Battery", width: 1280, height: 720, fps: 30, maxBitrateBps: 2_500_000, experimental: false, description: "720p / 30 · lowest heat and power" },
  balanced: { id: "balanced", label: "Balanced", width: 1920, height: 1080, fps: 60, maxBitrateBps: 8_000_000, experimental: false, description: "1080p / 60 · best default" },
  quality: { id: "quality", label: "Quality", width: 2560, height: 1440, fps: 60, maxBitrateBps: 16_000_000, experimental: false, description: "QHD / 60 · sharp text, needs capable devices" },
  gaming: { id: "gaming", label: "Gaming", width: 1920, height: 1080, fps: 120, maxBitrateBps: 12_000_000, experimental: false, description: "up to 1080p / 120 · needs a 120 Hz chain" },
  experimental: { id: "experimental", label: "Experimental", width: 2560, height: 1440, fps: 240, maxBitrateBps: 30_000_000, experimental: true, description: "up to QHD / 240 · only after real-device benchmarks" },
};

/** Reason an unavailable profile is disabled, or null when available. */
export function profileAvailability(profile: ProfileSpec, caps: Capabilities | null): string | null {
  if (!caps) return "waiting for sender capabilities";
  if (profile.width > caps.maxWidth || profile.height > caps.maxHeight) {
    return `sender caps at ${caps.maxWidth}×${caps.maxHeight}`;
  }
  if (profile.fps > caps.maxFps) return `sender caps at ${caps.maxFps} fps`;
  if (profile.experimental) return "experimental · enabled only after end-to-end benchmark on this exact device pair";
  return null;
}
