import type { ClientMessage, ProfileSpec, SignalKind } from "@castflow/protocol";

export type SignalPayload = Extract<ClientMessage, { type: "signal" }>["payload"];

function baseConfig(iceServers: RTCIceServer[]): RTCConfiguration {
  return {
    iceServers,
    bundlePolicy: "max-bundle",
    rtcpMuxPolicy: "require",
    iceCandidatePoolSize: 2,
  };
}

export function iceServersFromWelcome(servers: Array<{ urls: string; username?: string; credential?: string }>): RTCIceServer[] {
  return servers.map((s) => ({ urls: s.urls, username: s.username, credential: s.credential }));
}

/* ------------------------------------------------------------------ */
/* Receiver: answers offers from senders, keeps one PC per sender.     */
/* ------------------------------------------------------------------ */

interface ReceivePeer {
  pc: RTCPeerConnection;
  pendingIce: RTCIceCandidateInit[];
  stream: MediaStream | null;
}

export interface ReceiverEngineOptions {
  iceServers?: RTCIceServer[];
  lowLatency?: () => boolean;
  sendSignal: (to: string, kind: SignalKind, payload: SignalPayload) => void;
  onStream: (peerId: string, stream: MediaStream | null) => void;
  onState: (peerId: string, state: RTCPeerConnectionState) => void;
}

export class ReceiverEngine {
  private readonly peers = new Map<string, ReceivePeer>();

  constructor(private readonly options: ReceiverEngineOptions) {}

  async handleSignal(from: string, kind: SignalKind, payload: SignalPayload): Promise<void> {
    if (kind === "ice") {
      const peer = this.peers.get(from);
      const candidate: RTCIceCandidateInit = {
        candidate: payload.candidate,
        sdpMid: payload.sdpMid ?? undefined,
        sdpMLineIndex: payload.sdpMLineIndex ?? undefined,
      };
      if (!candidate.candidate) return;
      if (peer?.pc.remoteDescription) await peer.pc.addIceCandidate(candidate).catch(() => {});
      else peer?.pendingIce.push(candidate);
      return;
    }
    if (kind === "offer" && payload.sdp) await this.handleOffer(from, payload.sdp);
  }

  private async handleOffer(from: string, sdp: string): Promise<void> {
    let peer = this.peers.get(from);
    if (!peer) {
      peer = this.createPeer(from);
      this.peers.set(from, peer);
    }
    await peer.pc.setRemoteDescription({ type: "offer", sdp });
    const answer = await peer.pc.createAnswer();
    await peer.pc.setLocalDescription(answer);
    this.options.sendSignal(from, "answer", { sdp: answer.sdp ?? "" });
    for (const candidate of peer.pendingIce.splice(0)) {
      await peer.pc.addIceCandidate(candidate).catch(() => {});
    }
  }

  private createPeer(peerId: string): ReceivePeer {
    const pc = new RTCPeerConnection(baseConfig(this.options.iceServers ?? []));
    const peer: ReceivePeer = { pc, pendingIce: [], stream: null };
    pc.onicecandidate = (event) => {
      const c = event.candidate;
      if (!c) return;
      this.options.sendSignal(peerId, "ice", {
        candidate: c.candidate,
        sdpMid: c.sdpMid,
        sdpMLineIndex: c.sdpMLineIndex,
      });
    };
    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      peer.stream = stream;
      if (this.options.lowLatency?.()) {
        // Non-standard hint, Chrome/Electron only, guarded.
        const receiver = event.receiver as RTCRtpReceiver & { playoutDelayHint?: number };
        try {
          receiver.playoutDelayHint = 0;
        } catch {
          /* unsupported: keep the browser's jitter buffer */
        }
      }
      this.options.onStream(peerId, stream);
    };
    pc.onconnectionstatechange = () => this.options.onState(peerId, pc.connectionState);
    return peer;
  }

  closePeer(peerId: string): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.pc.close();
    this.peers.delete(peerId);
    this.options.onStream(peerId, null);
  }

  closeAll(): void {
    for (const id of [...this.peers.keys()]) this.closePeer(id);
  }

  get(peerId: string): RTCPeerConnection | undefined {
    return this.peers.get(peerId)?.pc;
  }
}

/* ------------------------------------------------------------------ */
/* Sender: one PC, one offer, profile application.                     */
/* ------------------------------------------------------------------ */

export interface SenderEngineOptions {
  iceServers?: RTCIceServer[];
  sendSignal: (to: string, kind: SignalKind, payload: SignalPayload) => void;
  onState: (state: RTCPeerConnectionState) => void;
  onEnded: () => void;
}

export class SenderEngine {
  private pc: RTCPeerConnection | null = null;
  private stream: MediaStream | null = null;
  private receiverId = "";
  private pendingIce: RTCIceCandidateInit[] = [];

  constructor(private readonly options: SenderEngineOptions) {}

  get connection(): RTCPeerConnection | null {
    return this.pc;
  }

  get media(): MediaStream | null {
    return this.stream;
  }

  async start(stream: MediaStream, receiverId: string, profile: ProfileSpec): Promise<void> {
    this.stop();
    this.stream = stream;
    this.receiverId = receiverId;
    const pc = new RTCPeerConnection(baseConfig(this.options.iceServers ?? []));
    this.pc = pc;
    pc.onicecandidate = (event) => {
      const c = event.candidate;
      if (!c) return;
      this.options.sendSignal(receiverId, "ice", {
        candidate: c.candidate,
        sdpMid: c.sdpMid,
        sdpMLineIndex: c.sdpMLineIndex,
      });
    };
    pc.onconnectionstatechange = () => this.options.onState(pc.connectionState);
    for (const track of stream.getTracks()) {
      const sender = pc.addTrack(track, stream);
      if (track.kind === "video") {
        track.contentHint = profile.id === "gaming" ? "motion" : "detail";
        try {
          const params = sender.getParameters();
          if (!params.encodings?.length) params.encodings = [{}];
          params.encodings[0]!.maxBitrate = profile.maxBitrateBps;
          params.encodings[0]!.maxFramerate = profile.fps;
          params.degradationPreference = profile.id === "gaming" ? "balanced" : "maintain-resolution";
          await sender.setParameters(params);
        } catch {
          /* the receiver still shows what the browser manages to encode */
        }
      }
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.options.sendSignal(receiverId, "offer", { sdp: offer.sdp ?? "" });
  }

  async handleSignal(kind: SignalKind, payload: SignalPayload): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    if (kind === "answer" && payload.sdp) {
      await pc.setRemoteDescription({ type: "answer", sdp: payload.sdp });
      for (const candidate of this.pendingIce.splice(0)) {
        await pc.addIceCandidate(candidate).catch(() => {});
      }
    } else if (kind === "ice" && payload.candidate) {
      const candidate: RTCIceCandidateInit = {
        candidate: payload.candidate,
        sdpMid: payload.sdpMid ?? undefined,
        sdpMLineIndex: payload.sdpMLineIndex ?? undefined,
      };
      if (pc.remoteDescription) await pc.addIceCandidate(candidate).catch(() => {});
      else this.pendingIce.push(candidate);
    }
  }

  async applyProfile(profile: ProfileSpec): Promise<void> {
    const pc = this.pc;
    const track = this.stream?.getVideoTracks()[0];
    if (!pc) return;
    if (track) {
      track.contentHint = profile.id === "gaming" ? "motion" : "detail";
      try {
        await track.applyConstraints({
          width: { ideal: profile.width },
          height: { ideal: profile.height },
          frameRate: { ideal: profile.fps },
        });
      } catch {
        /* display capture may refuse; the dashboard shows what really happened */
      }
    }
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind !== "video") continue;
      try {
        const params = sender.getParameters();
        if (!params.encodings?.length) params.encodings = [{}];
        params.encodings[0]!.maxBitrate = profile.maxBitrateBps;
        params.encodings[0]!.maxFramerate = profile.fps;
        await sender.setParameters(params);
      } catch {
        /* ignore: not all browsers allow tuning */
      }
    }
  }

  setPaused(paused: boolean): void {
    for (const track of this.stream?.getTracks() ?? []) track.enabled = !paused;
  }

  stop(): void {
    this.pc?.close();
    this.pc = null;
    this.pendingIce = [];
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
    }
    this.stream = null;
  }

  get peerId(): string {
    return this.receiverId;
  }
}
