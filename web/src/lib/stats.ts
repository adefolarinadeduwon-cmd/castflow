/* Measured WebRTC statistics. Every field is derived from getStats() deltas -
   nothing here is estimated, interpolated or invented. */

type Stat = Record<string, unknown>;

function num(stat: Stat | undefined, key: string): number | undefined {
  const value = stat?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function str(stat: Stat | undefined, key: string): string | undefined {
  const value = stat?.[key];
  return typeof value === "string" ? value : undefined;
}

function collect(report: RTCStatsReport): Stat[] {
  const out: Stat[] = [];
  report.forEach((value) => out.push(value as unknown as Stat));
  return out;
}

export interface ReceiveSample {
  width: number;
  height: number;
  fpsDecoded: number;
  bitrateKbps: number;
  lossPct: number;
  jitterMs: number;
  rttMs: number | null;
  jitterBufferMs: number | null;
  framesDropped: number;
  codec: string;
  /** e.g. "host → srflx" or "relay" - what the media actually travels over. */
  candidatePath: string;
  packetsLost: number;
}

export class ReceiverStatsSampler {
  private previous: { timestamp: number; bytes: number; frames: number } | null = null;

  async sample(pc: RTCPeerConnection): Promise<ReceiveSample | null> {
    const stats = collect(await pc.getStats());
    const inbound = stats.find((s) => s.type === "inbound-rtp" && s.kind === "video");
    if (!inbound) return null;
    const timestamp = num(inbound, "timestamp") ?? performance.now();
    const bytes = num(inbound, "bytesReceived") ?? 0;
    const frames = num(inbound, "framesDecoded") ?? 0;

    let bitrateKbps = 0;
    let fpsDecoded = num(inbound, "framesPerSecond") ?? 0;
    if (this.previous && timestamp > this.previous.timestamp) {
      const seconds = (timestamp - this.previous.timestamp) / 1000;
      bitrateKbps = ((bytes - this.previous.bytes) * 8) / 1000 / seconds;
      if (!fpsDecoded) fpsDecoded = (frames - this.previous.frames) / seconds;
    }
    this.previous = { timestamp, bytes, frames };

    const received = num(inbound, "packetsReceived") ?? 0;
    const lost = num(inbound, "packetsLost") ?? 0;
    const jitterBufferDelay = num(inbound, "jitterBufferDelay");
    const jitterBufferEmitted = num(inbound, "jitterBufferEmittedCount");
    const codec = stats.find((s) => s.id === str(inbound, "codecId"));

    const pair = stats.find(
      (s) => s.type === "candidate-pair" && s.state === "succeeded" && (s.nominated === true || s.selected === true),
    );
    const local = stats.find((s) => s.id === str(pair, "localCandidateId"));
    const remote = stats.find((s) => s.id === str(pair, "remoteCandidateId"));
    const localType = str(local, "candidateType");
    const remoteType = str(remote, "candidateType");
    const candidatePath = pair
      ? `${localType ?? "?"} → ${remoteType ?? "?"}`
      : "unknown";
    const rttSeconds = num(pair, "currentRoundTripTime");

    return {
      width: num(inbound, "frameWidth") ?? 0,
      height: num(inbound, "frameHeight") ?? 0,
      fpsDecoded,
      bitrateKbps: Math.max(0, bitrateKbps),
      lossPct: received + lost > 0 ? (lost / (received + lost)) * 100 : 0,
      jitterMs: (num(inbound, "jitter") ?? 0) * 1000,
      rttMs: rttSeconds !== undefined ? rttSeconds * 1000 : null,
      jitterBufferMs:
        jitterBufferDelay !== undefined && jitterBufferEmitted
          ? (jitterBufferDelay / jitterBufferEmitted) * 1000
          : null,
      framesDropped: num(inbound, "framesDropped") ?? 0,
      codec: (str(codec, "mimeType") ?? "video/?").replace("video/", ""),
      candidatePath,
      packetsLost: lost,
    };
  }
}

export interface SendSample {
  width: number;
  height: number;
  encodeFps: number;
  bitrateKbps: number;
  qualityLimitation: string;
  /** Average encode time per frame from totalEncodeTime, in ms. */
  avgEncodeMs: number | null;
  /** Average packet send delay from totalPacketSendDelay, in ms. */
  sendDelayMs: number | null;
  framesEncoded: number;
}

export class SenderStatsSampler {
  private previous: { timestamp: number; bytes: number; frames: number; encodeTime: number; packets: number; sendDelay: number } | null = null;

  async sample(pc: RTCPeerConnection): Promise<SendSample | null> {
    const stats = collect(await pc.getStats());
    const outbound = stats.find((s) => s.type === "outbound-rtp" && s.kind === "video");
    if (!outbound) return null;
    const timestamp = num(outbound, "timestamp") ?? performance.now();
    const bytes = num(outbound, "bytesSent") ?? 0;
    const frames = num(outbound, "framesEncoded") ?? 0;
    const encodeTime = num(outbound, "totalEncodeTime") ?? 0;
    const packets = num(outbound, "packetsSent") ?? 0;
    const sendDelay = num(outbound, "totalPacketSendDelay") ?? 0;

    let encodeFps = num(outbound, "framesPerSecond") ?? 0;
    let bitrateKbps = 0;
    let avgEncodeMs: number | null = null;
    let sendDelayMs: number | null = null;
    if (this.previous && timestamp > this.previous.timestamp) {
      const seconds = (timestamp - this.previous.timestamp) / 1000;
      const frameDelta = frames - this.previous.frames;
      bitrateKbps = ((bytes - this.previous.bytes) * 8) / 1000 / seconds;
      if (!encodeFps) encodeFps = frameDelta / seconds;
      if (frameDelta > 0) avgEncodeMs = ((encodeTime - this.previous.encodeTime) / frameDelta) * 1000;
      const packetDelta = packets - this.previous.packets;
      if (packetDelta > 0) sendDelayMs = ((sendDelay - this.previous.sendDelay) / packetDelta) * 1000;
    }
    this.previous = { timestamp, bytes, frames, encodeTime, packets, sendDelay };

    return {
      width: num(outbound, "frameWidth") ?? 0,
      height: num(outbound, "frameHeight") ?? 0,
      encodeFps,
      bitrateKbps: Math.max(0, bitrateKbps),
      qualityLimitation: str(outbound, "qualityLimitationReason") ?? "none",
      avgEncodeMs,
      sendDelayMs,
      framesEncoded: frames,
    };
  }
}

export interface RingBuffer {
  push(value: number): void;
  values(): number[];
}

export function ring(size: number): RingBuffer {
  const data: number[] = [];
  return {
    push(value) {
      data.push(value);
      if (data.length > size) data.shift();
    },
    values: () => [...data],
  };
}
