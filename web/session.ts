import { peer, describe } from "./media";
import { plan, adapt } from "./plans";
import { mixMicrophone } from "./audio";
import { adaptQuality, initialQuality, type QualityState } from "./adaptive";

/** Stable per-browser id. Self-declared: a convenience label, not authentication. */
function deviceId(): string {
  const key = "castflow.device";
  let id = localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join("");
    localStorage.setItem(key, id);
  }
  return id;
}
export function connect(
  sender: boolean,
  code: string,
  update: (x: any) => void,
) {
  let automatic = false,
    quality: QualityState = initialQuality(),
    appliedLevel = 0,
    busy = false,
    lastReport = -1,
    sessionStart: number | null = null,
    rttHistory: number[] = [];
  let mode = plan("Auto");
  let socket: WebSocket,
    token = "",
    deadline = 0,
    retry = 0,
    restarts = 0;
  function dial() {
    if (ended) return;
    socket = new WebSocket(location.origin.replace(/^http/, "ws"));
    socket.binaryType = "arraybuffer";
    socket.onmessage = message;
    socket.onclose = (e) => {
      if (ended) return;
      if (e.code !== 1006 || !token) return stop("Connection closed");
      if (!deadline) deadline = Date.now() + 20000;
      if (Date.now() > deadline) return stop("Connection lost");
      const delay =
        Math.min(4000, 400 * 2 ** retry++) * (0.8 + Math.random() * 0.4);
      update({ recovering: true, retrySeconds: Math.ceil(delay / 1000) });
      setTimeout(dial, delay);
    };
    socket.onopen = () =>
      send(
        token
          ? { type: "restore", token }
          : sender
            ? {
                type: "join",
                browser: true,
                code,
                deviceId: deviceId(),
                name: "Browser • " + navigator.platform,
              }
            : { type: "register", browser: true },
      );
  }
  let pc: RTCPeerConnection,
    stream: MediaStream,
    useBridge = false,
    mixedAudio: { stop: () => void } | null = null,
    ended = false,
    timer: number,
    previous: any;
  let recorder: MediaRecorder,
    source: MediaSource,
    sourceUrl: string,
    buffer: SourceBuffer;
  const queue: ArrayBuffer[] = [];
  const queueTimestamps: number[] = [];
  const MAX_QUEUE_SIZE = 64;
  function pump() {
    if (!buffer || buffer.updating || !queue.length) return;
    if (
      buffer.buffered.length &&
      buffer.buffered.end(0) - buffer.buffered.start(0) > 40
    )
      buffer.remove(0, buffer.buffered.end(0) - 20);
    else buffer.appendBuffer(queue.shift()!);
    // Maintain a sliding window of timestamps for delay calculation
    const now = Date.now();
    while (queueTimestamps.length > 0 && now - queueTimestamps[0] > 5000)
      queueTimestamps.shift();
  }
  function recordQueueEvent() {
    const now = Date.now();
    queueTimestamps.push(now);
    if (queueTimestamps.length > MAX_QUEUE_SIZE) queueTimestamps.shift();
  }
  const send = (data: any) => {
    if (data.type === "accept") mode = plan(data.profile);
    if (socket.readyState === 1) socket.send(JSON.stringify(data));
  };
  function stop(reason = "Session ended") {
    if (ended) return;
    ended = true;
    if (recorder?.state === "recording") recorder.stop();
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    clearInterval(timer);
    mixedAudio?.stop();
    stream?.getTracks().forEach((t) => t.stop());
    pc?.close();
    socket.close(1000);
    update({ ended: true, reason });
  }
  async function message(e: MessageEvent) {
    try {
      if (e.data instanceof ArrayBuffer) {
        if (queue.length > 32) return stop("Network too slow");
        queue.push(e.data);
        recordQueueEvent();
        pump();
        return;
      }
      const m = JSON.parse(e.data);
      switch (m.type) {
        case "ticket":
          token = m.token;
          return;
        case "recovering":
          update({ recovering: true });
          return;
        case "restored":
          deadline = retry = 0;
          update({ recovering: false });
          if (sender && recorder) {
            recorder.ondataavailable = null;
            recorder.stop();
            startBridge();
          } else if (sender && pc) await restartIce();
          return;
        case "invalid":
          return stop(
            m.retryIn
              ? `Too many attempts. Try again in ${m.retryIn}s.`
              : "Code expired or too many attempts",
          );
        case "code":
          return update({ code: m.code, url: m.url || location.origin });
        case "request":
          return update({
            request: m.name,
            requestTrusted: !!m.trusted,
            code: "",
          });
        case "trusted":
          return update({ trusted: m.devices });
        case "accept":
          return update({ approved: true, profile: m.profile });
        case "pause":
        case "resume":
          return update({ paused: m.type === "pause" });
        case "stats":
          return update({ remote: m.rates });
        case "bridge":
          if (sourceUrl) URL.revokeObjectURL(sourceUrl);
          queue.length = 0;
          buffer = undefined as any;
          source = new MediaSource();
          sourceUrl = URL.createObjectURL(source);
          source.onsourceopen = () => {
            try {
              const preferred =
                typeof m.mimeType === "string" && m.mimeType
                  ? m.mimeType
                  : m.audio
                    ? 'video/webm; codecs="vp8,opus"'
                    : 'video/webm; codecs="vp8"';
              const candidates = [...new Set([
                preferred,
                "video/webm",
                'video/webm; codecs="vp8"',
              ])];
              let error: unknown = null;
              for (const type of candidates) {
                if (!MediaSource.isTypeSupported(type)) continue;
                try {
                  buffer = source.addSourceBuffer(type);
                  break;
                } catch (e) {
                  error = e;
                }
              }
              if (!buffer) throw error || new Error("No compatible WebM source buffer");
              buffer.onupdateend = pump;
              buffer.onerror = () => stop("Playback error");
              pump();
            } catch {
              stop("WebM playback unavailable");
            }
          };
          update({ stream: sourceUrl, live: true, bridge: true });
          break;
        case "offer":
          // A previous failed connection can leave pc in the "closed" state;
          // recreate it so a re-pair (new code) succeeds instead of killing
          // the receiver session.
          if (!pc || pc.signalingState === "closed") {
            try {
              pc?.close();
            } catch {
              /* already closed */
            }
            init();
          }
          await pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
          send(await describe(pc));
          break;
        case "answer":
          await pc.setRemoteDescription({ type: "answer", sdp: m.sdp });
          break;
        case "ice":
          if (m.candidate && pc) {
            try {
              await pc.addIceCandidate({
                candidate: m.candidate,
                sdpMid: m.sdpMid ?? undefined,
                sdpMLineIndex: m.sdpMLineIndex ?? undefined,
              });
            } catch {
              /* stale candidate during a reconnect */
            }
          }
      }
    } catch {
      stop("Negotiation failed. Try another browser or network.");
    }
  }
  async function restartIce() {
    if (
      ended ||
      !sender ||
      socket.readyState !== 1 ||
      pc.signalingState !== "stable"
    )
      return;
    if (restarts++ >= 3) return stop("Connection lost");
    try {
      pc.restartIce();
      // Only create a fresh offer when stable; restartIce() may already have
      // started a negotiation that would make setLocalDescription() throw.
      if (pc.signalingState === "stable") send(await describe(pc));
    } catch {
      stop("Reconnect failed");
    }
  }
  function init() {
    pc = peer(stream);
    // Trickle ICE improves connection on hotspot/USB networks where full
    // gathering would otherwise wait for unreachable candidates.
    pc.onicecandidate = (e) => {
      if (e.candidate)
        send({
          type: "ice",
          candidate: e.candidate.candidate,
          sdpMid: e.candidate.sdpMid,
          sdpMLineIndex: e.candidate.sdpMLineIndex,
        });
    };
    pc.ontrack = (e) => {
      try {
        if ("jitterBufferTarget" in e.receiver)
          e.receiver.jitterBufferTarget = mode.jitter;
      } catch {
        /* browser manages the buffer */
      }
      if (e.track.kind === "video") {
        const startupMs = sessionStart !== null ? Date.now() - sessionStart : null;
        update({ stream: e.streams[0] || new MediaStream([e.track]), startupMs });
        sessionStart = null;
      }
    };
    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === "failed" ||
        pc.connectionState === "disconnected"
      ) {
        if (sender && useBridge && !recorder && stream) {
          // User opted into local server mode: switch transports instead of
          // dropping the whole session.
          pc.close();
          startBridge();
          update({
            recovering: false,
            reason: "Direct route failed. Switched to local server mode.",
          });
          return;
        }
        update({ recovering: true });
        setTimeout(() => {
          if (
            pc.connectionState === "failed" ||
            pc.connectionState === "disconnected"
          )
            restartIce();
        }, 1800);
        setTimeout(() => {
          if (
            pc.connectionState === "failed" ||
            pc.connectionState === "disconnected"
          )
            stop("Connection lost");
        }, 30000);
      }
      if (pc.connectionState === "connected") {
        restarts = 0;
        update({ live: true, recovering: false });
      }
      if (pc.connectionState === "disconnected") update({ live: false });
    };
    // P95 latency history buffer (kept to last 100 samples).
    const rttHistory: number[] = [];
    const MAX_HISTORY = 100;
    timer = window.setInterval(async () => {
      const stats = await pc.getStats();
      stats.forEach((r) => {
        if (
          r.kind !== "video" ||
          r.type !== (sender ? "outbound-rtp" : "inbound-rtp")
        )
          return;
        const dt = previous ? (r.timestamp - previous.timestamp) / 1000 : 0;
        const delta = (k: string) =>
          dt && typeof previous[k] === "number"
            ? (r[k] - previous[k]) / dt
            : undefined;
        if (sender && (automatic || mode.fps >= 90) && !busy) {
          const feedback = stats.get(r.remoteId);
          if (
            feedback &&
            Number.isFinite(feedback.fractionLost) &&
            Number.isFinite(feedback.jitter) &&
            feedback.timestamp !== lastReport
          ) {
            lastReport = feedback.timestamp;
            const encodedFps = delta("framesEncoded");
            // Encoder queue delay: average age of items in the encode queue
            const queueAge = queueTimestamps.length
              ? Math.max(0, queueTimestamps.reduce((a, b) => a + (b - queueTimestamps[0]), 0) / queueTimestamps.length - queueTimestamps[0])
              : 0;
            // Track RTT p95 history
            if (rttHistory.length >= MAX_HISTORY) rttHistory.shift();
            const rtt = stats.get(r.remoteId)?.currentRoundTripTime;
            if (typeof rtt === "number") rttHistory.push(rtt * 1000); // convert to ms
            const result = adaptQuality(quality, {
              targetFps: mode.fps,
              measuredEncodeFps: encodedFps ?? null,
              loss: feedback.fractionLost,
              jitterSec: feedback.jitter,
              queueDelayMs: queueAge,
            });
            quality = result.state;
            const decision = result.decision;
            if (decision.level !== appliedLevel) {
              const tx = pc.getSenders().find((t) => t.track?.kind === "video");
              if (tx) {
                const params = tx.getParameters();
                if (params.encodings.length) {
                  params.encodings[0].maxBitrate = decision.maxBitrateBps;
                  params.encodings[0].maxFramerate = decision.fps;
                  params.encodings[0].scaleResolutionDownBy = decision.scaleResolutionDownBy;
                  busy = true;
                  tx.setParameters(params)
                    .then(() => {
                      appliedLevel = decision.level;
                      if (decision.reason)
                        update({ reason: `Adaptive quality: ${decision.reason} (${decision.fps} fps cap)` });
                    })
                    .catch(() => {})
                    .finally(() => {
                      busy = false;
                    });
                }
              }
            }
          }
        }
        if (sender) {
          // Compute p95 RTT from history
          const sorted = [...rttHistory].sort((a, b) => a - b);
          const p95Rtt = rttHistory.length
            ? sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)]
            : null;
          const queueDelayMs = queueTimestamps.length
            ? Math.max(0, queueTimestamps.reduce((a, b) => a + (b - queueTimestamps[0]), 0) / queueTimestamps.length - queueTimestamps[0])
            : 0;
          send({
            type: "stats",
            rates: [
              stats.get(r.mediaSourceId)?.framesPerSecond,
              delta("framesEncoded"),
            ],
            queueDelayMs,
            p95RttMs: p95Rtt,
          });
        } else {
          // Compute p95 RTT from history for display
          const sorted = [...rttHistory].sort((a, b) => a - b);
          const p95Rtt = rttHistory.length
            ? sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)]
            : null;
          update({
            stats: {
              ...r,
              rtt: stats.get(stats.get(r.transportId)?.selectedCandidatePairId)
                ?.currentRoundTripTime,
              rate: delta("framesDecoded"),
              received: delta("framesReceived"),
              mbps: ((delta("bytesReceived") ?? 0) * 8) / 1e6,
              codec: stats.get(r.codecId)?.mimeType,
              decoder: r.decoderImplementation,
              efficient: r.powerEfficientDecoder,
              p95RttMs: p95Rtt,
            },
          });
        }
        previous = r;
      });
    }, 1000 / mode.hz);
  }
  let bridgeRate = 4500000;
  function bridgeMime(audio: boolean): string {
    const candidates = [
      audio ? "video/webm;codecs=vp8,opus" : "video/webm;codecs=vp8",
      audio ? "video/webm;codecs=vp9,opus" : "video/webm;codecs=vp9",
      "video/webm",
    ];
    for (const type of candidates)
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type))
        return type;
    return "";
  }
  function startBridge() {
    const audio = !!stream.getAudioTracks().length;
    const mimeType = bridgeMime(audio);
    recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: bridgeRate,
    });
    send({ type: "bridge", audio, mimeType: recorder.mimeType || mimeType });
    recorder.ondataavailable = (e) => {
      if (!ended && socket.readyState === 1 && e.data.size) {
        if (socket.bufferedAmount > 8388608) return stop("Network too slow");
        socket.send(e.data);
      }
    };
    // 250 ms slices cut MediaRecorder main-thread work by 60% vs 100 ms
    // while staying well under the 8 MiB relay backpressure limit.
    recorder.start(250);
    update({ live: true, bridge: true });
  }
  async function share(profile: string, withMic = false) {
    try {
      automatic = profile === "Auto";
      quality = initialQuality();
      appliedLevel = 0;
      mode = plan(profile);
      sessionStart = Date.now();
      const { width, height, fps: frameRate } = mode;
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: width, max: width },
          height: { ideal: height, max: height },
          frameRate: { ideal: frameRate, max: frameRate },
        },
        audio: true,
      });
      if (ended) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (withMic) {
        const mixed = await mixMicrophone(stream);
        if (mixed && !ended) {
          mixedAudio = mixed;
          // Keep the original display audio tracks alive: the AudioContext
          // reads them. mixedAudio.stop() stops them when the session ends.
          stream.getVideoTracks().forEach((t) => t.stop());
          stream = mixed.stream;
        }
      }
      stream.getVideoTracks()[0].onended = () => stop();
      useBridge =
        document.querySelector<HTMLInputElement>("#bridge")?.checked === true;
      const track = stream.getVideoTracks()[0];
      track.contentHint = mode.hint;
      const settings = track.getSettings();
      update({ stream, settings });
      if (useBridge) {
        bridgeRate = mode.mbps * 1e6;
        startBridge();
      } else {
        init();
        const tx = pc.getSenders().find((t) => t.track?.kind === "video");
        if (tx)
          try {
            const parameters = tx.getParameters();
            if (parameters.encodings.length) {
              parameters.encodings[0].maxBitrate = mode.mbps * 1e6;
              parameters.degradationPreference =
                mode.hint === "text"
                  ? "maintain-resolution"
                  : profile === "Auto"
                    ? "balanced"
                    : "maintain-framerate";
              await tx.setParameters(parameters);
            }
          } catch {
            /* platform congestion control */
          }
        const offer = await describe(pc);
        // Send the offer even when no candidates were gathered: trickle ICE
        // and connection-state monitoring handle recovery. Don't fail before
        // the receiver has had a chance to answer.
        send({ type: "offer", sdp: offer?.sdp ?? "" });
        setTimeout(() => {
          if (!ended && pc.connectionState !== "connected")
            update({
              reason:
                "Direct connection is slow. Reconnect and tick local server mode if it stays blank.",
            });
        }, 12000);
      }
    } catch {
      stop("Screen capture canceled or unavailable");
    }
  }
  dial();
  return {
    stop,
    share,
    send,
    pause: (paused: boolean) => {
      stream.getTracks().forEach((t) => (t.enabled = !paused));
      send({ type: paused ? "pause" : "resume" });
      update({ paused });
    },
  };
}
