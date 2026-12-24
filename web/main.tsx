import { useNetwork } from "./Network";
import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import {
  Settings,
  Sun,
  Monitor,
  Wifi,
  Usb,
  Copy,
  Check,
  RefreshCw,
  Volume2,
  VolumeX,
  Camera,
  Circle,
  Download,
  Gauge,
  Maximize,
  Minimize,
  Ratio,
  RotateCw,
  Activity,
  ChevronRight,
  Frame,
  Layers,
  ChartNoAxesColumn,
  Timer,
  Radio,
  ShieldCheck,
  X,
  SlidersHorizontal,
  Smartphone,
  Square,
  ArrowLeft,
  Send,
  HelpCircle,
  TimerReset,
  MonitorUp,
  Cast,
} from "lucide-react";
import { connect } from "./session";
import { plan } from "./plans";
import { browserRegistry, pickRecordingFormat } from "./flex";
import { BenchmarkRecorder, sampleFromStats, median, percentile } from "./benchmark";
import {
  recordingCapabilities,
  recordingName,
  freeStorageBytes,
  ReplayBuffer,
} from "./record";
import { countLateFrames, maxLateMs, pushPacingSample } from "./pacing";
import { Quality } from "./Quality";
import { interpolate } from "./interpolate";
import { Waves } from "./Waves";
import "@fontsource-variable/inter/index.css";
import "./style.css";
const sender =
  location.hash === "#/send" ||
  new URLSearchParams(location.search).has("send");
function download(blob: Blob, ext: string, name?: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name || "CastFlow-" + Date.now() + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const lowMemory =
  ((navigator as any).deviceMemory || 8) <= 2 ||
  (navigator.hardwareConcurrency || 4) <= 2;
function CodeTimer() {
  const [seconds, left] = state(120);
  useEffect(() => {
    const expires = Date.now() + 120000;
    const clock = setInterval(
      () => left(Math.max(0, Math.ceil((expires - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(clock);
  }, []);
  return (
    <span className="count row" title="Time until the pairing code changes">
      <TimerReset size={15} />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
if (lowMemory) document.documentElement.classList.add("lite");
function App() {
  const [s, set] = state<any>({}),
    [epoch, restart] = state(0),
    [usb, tab] = state(false),
    [modal, open] = state(""),
    [code, enter] = state(location.hash.slice(1)),
    [profile, choose] = state(
      (localStorage.profile === "Battery" ? "Eco" : localStorage.profile) ||
        (lowMemory ? "Lite" : "Auto"),
    ),
    [copied, copy] = state(""),
    [rotation, rotate] = state(0),
    [fill, fit] = state(false),
    [vol, volume] = state(0),
    [rec, record] = state(false),
    [fps, frames] = state<number>(),
    [clean, output] = state(false),
    [full, fullscreen] = state(false);
  const [picture, adjust] = state([100, 100, 100]),
    [motion, generate] = state(false),
    [generated, rate] = state(0),
    [problem, warn] = state(""),
    [stall, setStall] = state(0),
    [firewallMsg, setResult] = state(""),
    [usbInfo, setUsb] = state<any>(null),
    [replay, setReplay] = state(false),
    [hasReplay, setHasReplay] = state(false),
    [bench, setBench] = state(false),
    [blackout, hide] = state(false);
  const [local, source] = state<{
    stream: string | MediaStream;
    name: string;
  } | null>(null);
  const [transfer, range] = state("Unknown");
  const file = useRef<HTMLInputElement>(null);
  function disconnect() {
    if (local) source(null);
    else session.current?.stop();
  }
  async function windowSource() {
    try {
      const p = plan(profile);
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "window",
          width: { ideal: p.width, max: p.width },
          height: { ideal: p.height, max: p.height },
          frameRate: { ideal: p.fps, max: p.fps },
        },
        audio: true,
      });
      stream.getVideoTracks()[0].onended = () => source(null);
      source({ stream, name: "Window capture" });
      open("");
    } catch {
      open("Window capture unavailable");
    }
  }
  const surface = useRef<HTMLCanvasElement>(null);
  const filter = picture.every((x) => x === 100)
    ? "none"
    : picture
        .map(
          (x, i) => ["brightness", "contrast", "saturate"][i] + "(" + x + "%)",
        )
        .join(" ");
  const nativeRange = matchMedia("(dynamic-range: high)").matches;
  const hdrSource = ["pq", "hlg", "smpte2084"].includes(transfer);
  function correct() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 54;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(v, 0, 0, 96, 54);
    const pixels = ctx.getImageData(0, 0, 96, 54).data;
    const samples = [];
    for (let i = 0; i < pixels.length; i += 4)
      samples.push(
        0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2],
      );
    samples.sort((a, b) => a - b);
    const low = samples[100],
      high = samples[samples.length - 101];
    if (high - low < 20) {
      warn("Choose a frame with more contrast.");
      return;
    }
    const contrast = Math.min(1.3, Math.max(0.9, 230 / (high - low)));
    const brightness = Math.min(1.25, Math.max(0.8, 255 / (high + low)));
    adjust([
      Math.round(100 * brightness),
      Math.round((100 * contrast) / brightness),
      100,
    ]);
    warn("");
  }
  const fx =
    !hdrSource &&
    motion &&
    !blackout &&
    !s.paused &&
    !s.recovering &&
    !!s.stream &&
    !sender;
  useEffect(() => {
    rate(0);
    if (!fx) return;
    const fail = () => {
      generate(false);
      warn(
        "Interpolation needs WebGL 2 and video up to 1080p. Native playback restored.",
      );
    };
    try {
      return interpolate(video.current!, surface.current!, rate, fail);
    } catch {
      fail();
    }
  }, [fx, s.stream]);
  const session = useRef<ReturnType<typeof connect> | null>(null),
    video = useRef<HTMLVideoElement>(null),
    panel = useRef<HTMLDivElement>(null),
    recorder = useRef<MediaRecorder | null>(null),
    benchmark = useRef(new BenchmarkRecorder()),
    replayBuf = useRef<ReplayBuffer | null>(null),
    rttHistory = useRef<number[]>([]),
    fpsHistory = useRef<number[]>([]),
    pacingSamples = useRef<Array<{ expected: number; presented: number }>>([]),
    pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = !!s.paused;
  }, [s.paused]);
  const active = !!s.stream,
    stats = s.stats || {},
    ready = !!s.code || !!s.request || s.accepted;
  useEffect(() => {
    document.title = clean
      ? "CastFlow Output"
      : sender
        ? "CastFlow Sender"
        : "CastFlow • Receiver";
    document.body.classList.toggle("clean", clean);
  }, [clean]);
  function reset() {
    restart((x) => x + 1);
  }
  useEffect(() => {
    if (sender && !epoch) return;
    let current = true;
    hide(false);
    set({});
    frames(undefined);
    rotate(0);
    range("Unknown");
    if (local) {
      set({ ...local, local: true, accepted: true, live: true });
      return () => {
        if (typeof local.stream === "string") URL.revokeObjectURL(local.stream);
        else local.stream.getTracks().forEach((t) => t.stop());
      };
    }
    const c = connect(sender, code, (x) => {
      if (!current) return;
      set((old: any) => (x.ended ? x : { ...old, ...x }));
      if (x.ended && !sender)
        setTimeout(() => {
          if (current) reset();
        }, 2200);
    });
    session.current = c;
    return () => {
      current = false;
      c.stop();
    };
  }, [epoch, local]);
  useEffect(() => {
    const v = video.current;
    if (!v || !s.stream) return;
    if (typeof s.stream === "string") v.src = s.stream;
    else v.srcObject = s.stream;
    v.volume = vol;
    const detect = () => {
      try {
        const frame = new VideoFrame(v);
        range(frame.colorSpace.transfer || "Unknown");
        frame.close();
      } catch {
        range("Unavailable");
      }
    };
    v.addEventListener("loadeddata", detect, { once: true });
    v.play().catch(() => {
      v.muted = true;
      volume(0);
      v.play().catch(() => {});
    });
    let n = 0,
      idle = 0,
      lastTotalFrames = 0,
      id: number,
      start = performance.now();
    let lastPresented = 0;
    function tick(_now: number, metadata: VideoFrameCallbackMetadata) {
      n += lastPresented
        ? Math.max(0, metadata.presentedFrames - lastPresented)
        : 1;
      lastPresented = metadata.presentedFrames;
      if (
        typeof metadata.expectedDisplayTime === "number" &&
        typeof metadata.presentationTime === "number"
      )
        pushPacingSample(pacingSamples.current, {
          expected: metadata.expectedDisplayTime,
          presented: metadata.presentationTime,
        });
      id = v!.requestVideoFrameCallback(tick);
    }
    if (v.requestVideoFrameCallback) id = v.requestVideoFrameCallback(tick);
    const interval = setInterval(
      () => {
        const now = performance.now();
        // requestVideoFrameCallback is Chromium-only; Firefox/Safari use
        // getVideoPlaybackQuality().totalVideoFrames instead.
        const quality = v.getVideoPlaybackQuality?.();
        const total = quality?.totalVideoFrames ?? 0;
        const newFrames = id !== undefined ? n : Math.max(0, total - lastTotalFrames);
        lastTotalFrames = total;
        if (id !== undefined || quality) frames((newFrames * 1000) / (now - start));
        // Black-screen / freeze detection: only for direct WebRTC, only while
        // really playing and visible. Counts presented frames, never guesses.
        if (!s.bridge && !s.local && !pausedRef.current && !document.hidden) {
          if (newFrames === 0 && v.readyState >= 2) idle += lowMemory ? 2 : 1;
          else idle = 0;
          setStall(idle >= 4 ? idle : 0);
        } else if (idle) {
          idle = 0;
          setStall(0);
        }
        if (
          s.bridge &&
          v.buffered.length &&
          v.buffered.end(v.buffered.length - 1) - v.currentTime > 0.85
        )
          v.currentTime = v.buffered.end(v.buffered.length - 1) - 0.22;
        if (s.bridge || s.local)
          set((old: any) => {
            const next = {
              frameWidth: v.videoWidth,
              frameHeight: v.videoHeight,
              codec: s.bridge ? "VP8" : undefined,
              framesDropped: quality?.droppedVideoFrames ?? 0,
            };
            const prev = old.stats || {};
            // Bail out of React reconciliation when nothing changed.
            if (
              prev.frameWidth === next.frameWidth &&
              prev.frameHeight === next.frameHeight &&
              prev.codec === next.codec &&
              prev.framesDropped === next.framesDropped
            )
              return old;
            return { ...old, stats: next };
          });
        const sampleRtt = Number(s.stats?.rtt) * 1000;
        if (Number.isFinite(sampleRtt) && sampleRtt >= 0) {
          rttHistory.current.push(sampleRtt);
          if (rttHistory.current.length > 120) rttHistory.current.shift();
        }
        if (id !== undefined && n) {
          const value = (n * 1000) / (now - start);
          if (Number.isFinite(value)) {
            fpsHistory.current.push(value);
            if (fpsHistory.current.length > 120) fpsHistory.current.shift();
          }
        }
        if (replayBuf.current) setHasReplay(replayBuf.current.available);
        if (benchmark.current.active)
          benchmark.current.record(
            sampleFromStats(
              id !== undefined ? (n * 1000) / (now - start) : null,
              s.stats || {},
            ),
          );
        n = 0;
        start = now;
      },
      lowMemory ? 2000 : 1000,
    );
    return () => {
      v.removeEventListener("loadeddata", detect);
      if (id !== undefined) v.cancelVideoFrameCallback(id);
      clearInterval(interval);
      if (recorder.current?.state === "recording") recorder.current.stop();
      replayBuf.current?.stop();
      replayBuf.current = null;
    };
  }, [s.stream]);
  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && download(b, "png"));
  }
  function bestRecordingType() {
    return recordingCapabilities()?.mimeType
      ? ([recordingCapabilities()!.mimeType, recordingCapabilities()!.ext] as const)
      : null;
  }
  function toggleReplay() {
    if (replayBuf.current) {
      replayBuf.current.stop();
      replayBuf.current = null;
      setReplay(false);
      setHasReplay(false);
      return;
    }
    const info = recordingCapabilities();
    if (!info) {
      warn("Replay buffer unavailable in this browser");
      return;
    }
    const source =
      typeof s.stream === "string"
        ? (video.current as any).captureStream()
        : s.stream;
    const buf = new ReplayBuffer(source, info, 5000, 3);
    buf.start();
    replayBuf.current = buf;
    setReplay(true);
  }
  function saveReplay() {
    const last = replayBuf.current?.last();
    if (!last) return;
    download(last.blob, recordingCapabilities()?.ext || "webm", recordingName(recordingCapabilities()?.ext || "webm"));
  }
  function toggleRecordingPause() {
    const r = recorder.current;
    if (!r || r.state === "inactive") return;
    if (r.state === "recording" && typeof r.pause === "function") {
      r.pause();
      set({ ...s, recordingPaused: true });
    } else if (r.state === "paused" && typeof r.resume === "function") {
      r.resume();
      set({ ...s, recordingPaused: false });
    }
  }
  function toggleRecording() {
    if (rec) {
      recorder.current?.stop();
      return;
    }
    try {
      void freeStorageBytes().then((free) => {
        if (free !== null && free < 100 * 1024 * 1024)
          warn("Less than 100 MB of free storage. Recording may fail.");
      });
      const format = bestRecordingType();
      const source =
        typeof s.stream === "string"
          ? (video.current as any).captureStream()
          : s.stream;
      const r = new MediaRecorder(source, {
        ...(format ? { mimeType: format[0] } : {}),
        videoBitsPerSecond: Math.min(
          50e6,
          Math.round(plan(profile).mbps * 1e6),
        ),
      });
      const chunks: Blob[] = [];
      recorder.current = r;
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        record(false);
        set((old: any) => ({ ...old, recordingPaused: false }));
        const type = r.mimeType || format?.[0] || "video/webm";
        const ext = type.includes("mp4")
          ? "mp4"
          : type.includes("matroska")
            ? "mkv"
            : "webm";
        download(new Blob(chunks, { type }), ext, recordingName(ext));
      };
      r.start(1000);
      record(true);
    } catch {
      open("Recording unavailable");
    }
  }
  async function exportDiagnostics() {
    let network: any = null;
    try {
      const raw = await (
        await fetch("/network.json", { cache: "no-store" })
      ).json();
      network = {
        ...raw,
        gateway: raw.gateway ? "redacted" : undefined,
        rows: (raw.rows || []).map((r: any) => ({
          ...r,
          ip: r.ip ? "redacted" : undefined,
        })),
      };
    } catch {
      /* running without the local server */
    }
    const report = {
      app: "CastFlow receiver",
      generatedAt: new Date().toISOString(),
      environment: {
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: (navigator as any).deviceMemory,
        secureContext: window.isSecureContext,
        lowMemory,
      },
      session: {
        profile,
        connection: s.local
          ? "local preview"
          : s.bridge
            ? "local server mode"
            : "direct WebRTC",
        paused: !!s.paused,
        live: !!s.live,
        stallSeconds: stall,
        rotation,
        fill,
        volume: vol,
        trustedDevices: (s.trusted || []).map((d: any) => d.name),
      },
      stats: s.stats || {},
      capabilities: browserRegistry()
        .report()
        .map((entry) => ({
          capability: entry.capability,
          selected: entry.selected?.id ?? null,
          available: entry.implementations
            .filter((i) => i.available)
            .map((i) => i.id),
        })),
      network,
    };
    download(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
      "json",
    );
  }
  function toggleBenchmark() {
    if (bench) {
      const result = benchmark.current.stop();
      setBench(false);
      if (result)
        download(
          new Blob([JSON.stringify(result, null, 2)], {
            type: "application/json",
          }),
          "json",
        );
      else warn("No samples were recorded.");
    } else {
      benchmark.current.start();
      setBench(true);
    }
  }
  function expand() {
    if (document.fullscreenElement) document.exitFullscreen();
    else
      panel.current
        ?.requestFullscreen()
        .catch(() => open("Fullscreen unavailable"));
  }
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if (modal || sender || e.ctrlKey || e.metaKey) return;
    if (e.repeat) return;
    if (e.key === "Escape" && clean) output(false);
    if (e.key === "o" && (clean || active)) output(!clean);
    if (e.key === "b" && active && !blackout) hide(true);
    if (e.key === "x" && active) disconnect();
    if (e.key === "f") expand();
    if (active && !blackout) {
      if (e.key === "m") volume(vol ? 0 : 0.7);
      if (e.key === "s") capture();
      if (e.key === "r") toggleRecording();
    }
  };
  // Register listeners once; read fresh state through the ref so 1 Hz stats
  // re-renders never churn event listeners.
  useEffect(() => {
    const key = (e: KeyboardEvent) => keyHandler.current(e);
    const change = () => fullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (video.current) video.current.volume = vol;
  }, [vol, active]);
  async function clipboard(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      copy(value);
      setTimeout(() => copy(""), 1700);
    } catch {
      window.prompt("Copy manually", value);
    }
  }
  const network = useNetwork(active && !s.paused);
  const url = network.origin + "/?send#" + s.code;
  const fmt = (x: any, d = 0) => (Number.isFinite(x) ? x.toFixed(d) : "—");
  const metrics = [
    [
      Frame,
      "Resolution",
      stats.frameWidth ? stats.frameWidth + " × " + stats.frameHeight : "—",
      "",
    ],
    [Layers, "Frame rate", fmt(s.bridge || s.local ? fps : stats.rate), "fps"],
    [ChartNoAxesColumn, "Bitrate", fmt(stats.mbps, 2), "Mbps"],
    [Timer, "Jitter", fmt(stats.jitter * 1000, 1), "ms"],
    [
      Radio,
      "Packet loss",
      fmt(
        (100 * stats.packetsLost) / (stats.packetsReceived + stats.packetsLost),
        1,
      ),
      "%",
    ],
  ];
  const v = (
    <video
      loop={s.local && typeof s.stream === "string"}
      onError={() => {
        if (s.local) {
          source(null);
          open("File playback unavailable");
        }
      }}
      playsInline
      autoPlay
      muted={sender || !vol || blackout}
      ref={video}
      style={{
        // Only attach a CSS filter when the user changed picture controls.
        // A default filter still creates a compositing pass on some browsers.
        ...(sender || (picture[0] === 100 && picture[1] === 100 && picture[2] === 100)
          ? {}
          : { filter }),
        visibility: blackout ? "hidden" : "visible",
        objectFit: fill ? "cover" : "contain",
        ...(rotation
          ? { transform: "rotate(" + rotation * 90 + "deg)" }
          : {}),
        ...(rotation % 2 ? { width: "100cqh", height: "100cqw" } : {}),
      }}
    />
  );
  return (
    <>
      <header>
        <div className="wrap row">
          <a className="brand row" href="/">
            <img width="36" src="/icon.svg" />
            CastFlow
          </a>
          <div className="grow" />
          <span className="status row">
            <i className={ready || sender ? "" : "offline"} />
            {sender ? "Sender" : ready ? "Receiver online" : "Reconnecting"}
          </span>
          <b className="divider" />
          <button title="Help" onClick={() => open("How to connect")}>
            <HelpCircle />
          </button>
          <button title="Settings" onClick={() => open("Settings")}>
            <Settings />
          </button>
        </div>
      </header>
      {sender ? (
        <main className="wrap sender">
          <a href="/">
            <ArrowLeft size={16} /> Receiver
          </a>
          <section>
            <MonitorUp size={36} />
            <h1>Share your screen</h1>
            {active ? (
              <>
                <div className="stage">{v}</div>
                <p>
                  Capture settings · {s.settings?.width} × {s.settings?.height}{" "}
                  · {fmt(s.settings?.frameRate)} fps limit
                </p>
                <p>
                  {s.recovering
                    ? "Retrying in " + (s.retrySeconds || 1) + "s"
                    : s.paused
                      ? "Paused"
                      : s.bridge
                        ? "Sharing via local server"
                        : s.live
                          ? "Sharing your screen"
                          : "Connecting…"}
                </p>
                <button
                  className="primary"
                  onClick={() => session.current?.pause(!s.paused)}
                >
                  {s.paused ? "Resume" : "Pause"}
                </button>
              </>
            ) : s.approved ? (
              <>
                <p>
                  Requested {plan(s.profile).width} × {plan(s.profile).height} ·
                  up to {plan(s.profile).fps} fps
                </p>
                <label>
                  <input type="checkbox" id="bridge" /> Use local server mode if
                  direct casting fails. The server can read the stream.
                </label>
                <label>
                  <input type="checkbox" id="mic" /> Add microphone audio
                  (mixed with captured sound)
                </label>
                <button
                  className="primary"
                  onClick={() =>
                    session.current?.share(
                      s.profile,
                      document.querySelector<HTMLInputElement>("#mic")?.checked === true,
                    )
                  }
                >
                  Choose a screen
                </button>
              </>
            ) : epoch && !s.ended ? (
              <p>Waiting for receiver approval…</p>
            ) : (
              <>
                <p>
                  {s.reason || "Enter the six-digit code on your receiver."}
                </p>
                <input
                  aria-label="Pairing code"
                  value={code}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(e) => enter(e.target.value.replace(/\D/g, ""))}
                />
                {typeof navigator.mediaDevices?.getDisplayMedia ===
                "function" ? (
                  <button
                    disabled={code.length !== 6}
                    className="primary"
                    onClick={reset}
                  >
                    Request connection
                  </button>
                ) : (
                  <p>
                    This browser cannot share your screen here. Use trusted
                    HTTPS or the built-in AirPlay or Miracast receiver on your
                    PC.
                  </p>
                )}
              </>
            )}
            {epoch > 0 && !s.ended && (
              <button className="stop" onClick={disconnect}>
                Disconnect
              </button>
            )}
          </section>
        </main>
      ) : (
        <main className="wrap">
          <div className="row heading">
            <h1>Screen receiver</h1>
            <div className="grow" />
            <button
              title="Picture"
              className="profile row outputButton"
              onClick={() => open("Picture")}
            >
              <Sun />
              <span>Picture</span>
            </button>
            <button
              className="profile row outputButton"
              title="Capture output"
              onClick={() => open("Capture output")}
            >
              <Monitor />
              <span>Capture output</span>
            </button>
            <button
              className="profile row"
              onClick={() => open("Stream quality")}
            >
              <SlidersHorizontal size={17} />
              {profile === "Auto" ? "Auto quality" : profile}
              <ChevronRight size={15} />
            </button>
          </div>
          <div className="layout">
            <section
              className={"preview" + (s.paused || s.recovering ? " hold" : "")}
              ref={panel}
              onDoubleClick={() => {
                if (clean) output(false);
              }}
            >
              <div className={"stage " + (active ? "active" : "")}>
                {active ? v : <Waves />}
                {fx && (
                  <canvas
                    className="motion"
                    ref={surface}
                    style={{ ...v.props.style, visibility: "hidden" }}
                  />
                )}
                {blackout && active && (
                  <button className="restore" onClick={() => hide(false)}>
                    {clean ? "" : "Restore picture and sound"}
                  </button>
                )}
                {stall > 0 && active && !s.paused && (
                  <div className="stall">
                    <h2>No video frames arriving</h2>
                    <p>Nothing new has been presented for {stall}s.</p>
                    <ul>
                      <li>
                        Protected content (banking apps, DRM video) stays black
                        on purpose - CastFlow cannot bypass it.
                      </li>
                      <li>If sharing stopped on the phone, start it again.</li>
                      <li>
                        If the network blocks direct WebRTC, reconnect and
                        enable local server mode.
                      </li>
                    </ul>
                    <div className="row">
                      <button className="primary" onClick={reset}>
                        Reconnect
                      </button>
                      <button onClick={exportDiagnostics}>
                        Export diagnostics
                      </button>
                      <button onClick={() => setStall(0)}>Dismiss</button>
                    </div>
                  </div>
                )}
                <div className="badge row">
                  <i className={s.live ? "" : "offline"} />
                  {s.recovering
                    ? "Retrying in " + (s.retrySeconds || 1) + "s"
                    : rec
                      ? "Recording"
                      : s.paused
                        ? "Paused"
                        : s.live
                          ? "Live"
                          : s.accepted
                            ? "Connecting"
                            : "Standby"}
                </div>
                {(!active || s.paused) && (
                  <div className="waiting">
                    <div className="beacon">
                      <Cast size={39} strokeWidth={1.7} />
                    </div>
                    <h2>
                      {s.paused
                        ? "Stream paused"
                        : s.reason ||
                          (s.accepted
                            ? "Waiting for screen share"
                            : s.request
                              ? "Connection request"
                              : "Waiting for connection")}
                    </h2>
                    <p>
                      {s.paused
                        ? s.name
                        : s.accepted
                          ? "Start sharing on your device."
                          : s.request
                            ? "Review the device before accepting."
                            : "Connect a device to start mirroring."}
                    </p>
                  </div>
                )}
              </div>
              <div className="toolbar row">
                <button
                  title={vol ? "Mute (M)" : "Unmute (M)"}
                  onClick={() => volume(vol ? 0 : 0.7)}
                >
                  {vol ? <Volume2 /> : <VolumeX />}
                </button>
                <input
                  type="range"
                  aria-label="Volume"
                  min="0"
                  max="1"
                  step=".01"
                  value={vol}
                  style={{
                    background:
                      "linear-gradient(to right,#4be6c5 " +
                      vol * 100 +
                      "%,#394046 0)",
                  }}
                  onChange={(e) => volume(+e.target.value)}
                />
                <div className="grow" />
                <button
                  title="Screenshot (S)"
                  disabled={!active}
                  onClick={capture}
                >
                  <Camera />
                </button>
                <button
                  title="Record (R)"
                  className={rec ? "red" : ""}
                  disabled={!active}
                  onClick={toggleRecording}
                >
                  {rec ? <Square /> : <Circle size={18} />}
                </button>
                {rec && (
                  <button
                    title={s.recordingPaused ? "Resume recording" : "Pause recording"}
                    disabled={
                      !recordingCapabilities()?.canPause
                    }
                    onClick={toggleRecordingPause}
                  >
                    {s.recordingPaused ? <Circle size={14} /> : <Square size={14} />}
                  </button>
                )}
                <button
                  title={replay ? "Stop replay buffer" : "Start replay buffer (last 15s)"}
                  className={replay ? "accent" : ""}
                  disabled={!active || rec}
                  onClick={toggleReplay}
                >
                  <Timer size={18} />
                </button>
                {replay && hasReplay && (
                  <button title="Save last 15 seconds" onClick={saveReplay}>
                    <Download size={16} />
                  </button>
                )}
                <button
                  title={bench ? "Stop benchmark and export" : "Start benchmark"}
                  className={bench ? "red" : ""}
                  disabled={!active}
                  onClick={toggleBenchmark}
                >
                  <Gauge />
                </button>
                <button
                  title="Export diagnostics"
                  onClick={exportDiagnostics}
                >
                  <Download size={18} />
                </button>
                <b className="divider" />
                <button
                  title="Rotate"
                  disabled={!active}
                  onClick={() => rotate(rotation + 1)}
                >
                  <RotateCw />
                </button>
                <button
                  title={fill ? "Fit" : "Fill"}
                  disabled={!active}
                  className={fill ? "accent" : ""}
                  onClick={() => fit(!fill)}
                >
                  <Ratio />
                </button>
                <button title="Fullscreen (F)" onClick={expand}>
                  {full ? <Minimize /> : <Maximize />}
                </button>
                {full && active && (
                  <button className="stop" onClick={disconnect}>
                    Stop
                  </button>
                )}
              </div>
            </section>
            <section className="pair">
              <h3 className="row">
                <Smartphone />{" "}
                {s.accepted
                  ? "Connected device"
                  : s.request
                    ? "Confirm pairing"
                    : "Pair device"}
              </h3>
              {s.request || s.accepted ? (
                <div className="device">
                  <Monitor size={45} />
                  <h2>{s.name || s.request}</h2>
                  {s.request ? (
                    <>
                      <p>Allow this device to cast to your screen?</p>
                      {s.requestTrusted && (
                        <p className="trustedBadge">Previously approved device</p>
                      )}
                      <label>
                        <input type="checkbox" id="remember" /> Remember this
                        device
                      </label>
                      <button
                        className="primary"
                        onClick={() => {
                          session.current?.send({
                            type: "accept",
                            profile,
                            remember:
                              document.querySelector<HTMLInputElement>(
                                "#remember",
                              )?.checked === true,
                          });
                          if (profile === "Streamer") output(true);
                          set({
                            ...s,
                            name: s.request,
                            request: null,
                            accepted: true,
                          });
                        }}
                      >
                        Accept
                      </button>
                    </>
                  ) : (
                    <p>
                      {s.local
                        ? "Local preview"
                        : s.bridge
                          ? "Local server"
                          : s.live
                            ? "Direct WebRTC connection"
                            : "Connecting…"}
                    </p>
                  )}
                  <button className="stop" onClick={disconnect}>
                    {s.request ? "Decline" : "Disconnect"}
                  </button>
                </div>
              ) : (
                <>
                  <div className={"tabs row" + (usb ? " wired" : "")}>
                    <button
                      className={!usb ? "selected" : ""}
                      onClick={() => tab(false)}
                    >
                      <Wifi /> Wireless
                    </button>
                    <button
                      className={usb ? "selected" : ""}
                      onClick={() => tab(true)}
                    >
                      <Usb /> USB
                    </button>
                  </div>
                  <div className="links row">
                    <button onClick={() => open("Network")}>
                      {network.label}
                    </button>
                    <button onClick={() => open("Built-in cast")}>
                      Built-in cast
                    </button>
                  </div>
                  {usb ? (
                    <div className="cable">
                      <Usb size={42} />
                      <h2>USB networking</h2>
                      <p>
                        Connect a data cable and enable USB tethering or
                        Ethernet. Open the receiver’s trusted HTTPS address over
                        that network, then pair below.
                      </p>
                      <small>Requires a supported IP connection.</small>
                    </div>
                  ) : !network.origin ? (
                    <div className="cable">
                      <Cast size={38} />
                      <h2>Cast without an app</h2>
                      <p>
                        Connect with your PC’s wireless display or AirPlay
                        receiver.
                      </p>
                      <button
                        className="primary"
                        onClick={() => open("Built-in cast")}
                      >
                        Choose receiver window
                      </button>
                      <button onClick={() => open("Network")}>
                        Set up phone QR pairing
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        className="qr"
                        title="Copy pairing link"
                        disabled={!s.code}
                        onClick={() => clipboard(url)}
                      >
                        {s.code ? (
                          <QRCodeSVG value={url} size={148} fgColor="#080f11" />
                        ) : (
                          <RefreshCw />
                        )}
                      </button>
                      <p>
                        {copied === url
                          ? "Pairing link copied"
                          : "Scan to pair your device"}
                      </p>
                      <div className="or row">or enter this code</div>
                    </>
                  )}
                  <div className="digits row">
                    {s.code?.slice(0, 3) || "···"} {s.code?.slice(3) || "···"}
                    <button
                      title="Copy code"
                      disabled={!s.code}
                      onClick={() => clipboard(s.code)}
                    >
                      {copied === s.code ? <Check /> : <Copy />}
                    </button>
                  </div>
                  <div className="pairActions row">
                    {s.code && <CodeTimer key={s.code} />}
                    <div className="grow" />
                    <button
                      className="refresh row"
                      disabled={!s.code}
                      onClick={reset}
                    >
                      <RefreshCw size={15} />
                      New code
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
          <section className="performance">
            <div className="row">
              <h3 className="row">
                <Activity />
                Performance
              </h3>
              <div className="grow" />
              <button
                className="details row"
                onClick={() => open("Stream details")}
              >
                View details <ChevronRight size={16} />
              </button>
            </div>
            <div className="metrics">
              {metrics.map(([Icon, label, value, unit]: any) => (
                <div key={label}>
                  <span className="row">
                    <Icon />
                    {label}
                  </span>
                  <strong>{value}</strong> <small>{unit}</small>
                </div>
              ))}
            </div>
          </section>
          <footer className="row">
            <ShieldCheck size={16} />
            {s.local
              ? "Local preview"
              : s.bridge
                ? "Media via local server"
                : "Direct media uses end-to-end encryption"}
            <div className="grow" />
            {!active && !s.request && (
              <button className="sources" onClick={() => open("Local sources")}>
                Local sources
              </button>
            )}
            <a className="row" href="/?send" target="_blank">
              <Send size={15} />
              Share this screen
            </a>
          </footer>
        </main>
      )}
      {modal && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => open("")}
        >
          <div className="row">
            <h2>{modal}</h2>
            <div className="grow" />
            <button title="Close" onClick={() => open("")}>
              <X />
            </button>
          </div>
          {modal === "USB Casting" ? (
            <>
              <h3>Android USB casting · device check</h3>
              {!usbInfo ? (
                <p>Checking connected devices…</p>
              ) : (
                <>
                  <p>
                    {usbInfo.devices?.length
                      ? `${usbInfo.devices.length} Android USB device(s) detected.`
                      : "No Android device detected. Use a data-capable USB cable (not charge-only)."}
                  </p>
                  {usbInfo.devices?.map((d: any, i: number) => (
                    <p key={i}>
                      <b>{d.name}</b> — {d.isAdb ? "ADB interface ready" : "USB interface detected"}
                    </p>
                  ))}
                  <p>
                    Platform tools (ADB):{" "}
                    {usbInfo.adb ? "Found on this computer" : "Not installed on PATH"}
                    . You can still cast wirelessly with the CastFlow Android app
                    over the same Wi-Fi, your phone hotspot or USB tethering -
                    no developer options needed.
                  </p>
                  <p>
                    To prepare USB debugging on the phone: open Settings → About
                    phone → tap Build number 7 times → Developer options → enable
                    USB debugging → connect and tap Allow on the phone. Never
                    approve an unknown computer.
                  </p>
                  <button onClick={() => open("Network")}>Back to Network</button>
                </>
              )}
            </>
          ) : modal === "Firewall" ? (
            <>
              <h3>Windows Firewall</h3>
              <p>{firewallMsg || "Checking…"}</p>
              <p>
                If a prompt appeared, approve it once. CastFlow only allows
                connections from your local subnet on private networks.
              </p>
              <button onClick={() => open("Network")}>Back to Network</button>
            </>
          ) : modal === "Network" ? (
            <>
              {network.settings}
              {(window as any).castflow?.platform === "win32" && (
                <div className="firewallRow">
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        const result = await (window as any).castflow.allowPhoneCasting();
                        open("Firewall");
                        setResult(result.ok ? "Firewall rule requested." : result.reason);
                      } catch {
                        warn("Firewall helper unavailable");
                      }
                    }}
                  >
                    Allow phone casting (Windows Firewall)
                  </button>
                  <button
                    onClick={async () => {
                      setUsb(null);
                      open("USB Casting");
                      try {
                        setUsb(await (window as any).castflow.usbStatus());
                      } catch {
                        setUsb({ devices: [], adb: false, error: "Unavailable" });
                      }
                    }}
                  >
                    Check Android USB device
                  </button>
                  <small>
                    One administrator approval, private networks and local subnet
                    only. Never opens the app to the internet.
                  </small>
                </div>
              )}
              <h3>Previously approved devices</h3>
              {s.trusted?.length ? (
                <ul className="trustedList">
                  {s.trusted.map((d: any) => (
                    <li key={d.id}>
                      <span>
                        {d.name}
                        <small>
                          {" "}
                          · last seen{" "}
                          {d.lastSeen
                            ? new Date(d.lastSeen).toLocaleString()
                            : "Never"}
                        </small>
                      </span>
                      <button
                        className="stop"
                        onClick={() =>
                          session.current?.send({
                            type: "trusted-remove",
                            id: d.id,
                          })
                        }
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  No remembered devices yet. Accept a device with "Remember this
                  device" to list it here.
                </p>
              )}
              <button
                onClick={() => session.current?.send({ type: "trusted-list" })}
              >
                Refresh list
              </button>
            </>
          ) : modal === "Built-in cast" ? (
            <>
              <h3>Built-in cast · experimental</h3>
              <p>
                <b>Android · Miracast</b>
                <br />
                On Windows, install Wireless Display in Optional Features, open
                Projecting to this PC and launch Wireless Display. Select the PC
                in Smart View. Wi-Fi Direct hardware is required. Turn off the
                hotspot if discovery fails.
              </p>
              <p>
                <b>iPhone · AirPlay</b>
                <br />
                Enable AirPlay Receiver in macOS Settings or run a separately
                installed receiver such as UxPlay. In Control Center select
                Screen Mirroring, then your computer.
              </p>
              <p>
                Linux users can try MiracleCast or UxPlay. Keep the receiver
                visible, then select its window or display. Google Cast requires
                a separate compatible receiver.
              </p>
              <button className="primary" onClick={windowSource}>
                Choose receiver window
              </button>
              <h3>Browser · where supported</h3>
              <p>
                Scan the HTTPS code on a phone with screen sharing support.
                iPhone Safari cannot share the whole screen.
              </p>
              <h3>CastFlow sender · optional</h3>
              <p>
                Android development build or iOS developer project. Enter the
                HTTPS address and pairing code.
              </p>
            </>
          ) : modal === "Local sources" ? (
            <>
              <p>
                Preview a local file or mirror an existing window on this
                computer. Media stays on this device.
              </p>
              <input
                hidden
                type="file"
                ref={file}
                accept="video/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    source({
                      stream: URL.createObjectURL(f),
                      name: "Local video",
                    });
                    open("");
                  }
                }}
              />
              <button className="option" onClick={() => file.current?.click()}>
                Open video file
              </button>
              <button className="option" onClick={windowSource}>
                Choose a window
              </button>
              <p>
                For phone casting without an APK, first connect through an
                existing AirPlay or Wireless Display receiver on the PC, then
                choose its window. CastFlow itself does not advertise those
                services.
              </p>
            </>
          ) : modal === "Picture" ? (
            <>
              <p>
                Adjust the receiver and clean output. Screenshots and local
                recordings use the source image.
              </p>
              {["Brightness", "Contrast", "Saturation"].map((label, i) => (
                <label className="adjust" key={label}>
                  {label}
                  <span>{picture[i]}%</span>
                  <input
                    type="range"
                    min={i === 2 ? 0 : 50}
                    max="150"
                    value={picture[i]}
                    onChange={(e) =>
                      adjust(
                        picture.map((x, j) => (i === j ? +e.target.value : x)),
                      )
                    }
                  />
                </label>
              ))}
              {active && !hdrSource && (
                <button className="option" onClick={correct}>
                  Auto correct current frame
                </button>
              )}
              <button
                className="option row"
                onClick={() => {
                  adjust([104, 110, 108]);
                  generate(false);
                }}
              >
                Vivid
              </button>
              <button
                className="option row"
                onClick={() => {
                  adjust([100, 100, 100]);
                  generate(false);
                  warn("");
                }}
              >
                Native color · reset
              </button>
              <div className="report">
                <strong>
                  {nativeRange
                    ? "HDR display detected"
                    : "HDR display unconfirmed"}
                </strong>
                <p>
                  Source transfer · {transfer}
                  <br />
                  Native color leaves HDR rendering to the browser and display.
                  The source must carry HDR. Casting may convert it to SDR.
                </p>
              </div>
              <label className="option row">
                <input
                  type="checkbox"
                  disabled={hdrSource}
                  checked={motion && !hdrSource}
                  onChange={(e) => {
                    warn("");
                    generate(e.target.checked);
                  }}
                />
                Motion interpolation · experimental
              </label>
              <p>
                {hdrSource ? "Disabled for HDR. " : ""}WebGL 2 · SDR up to 1080p
                · 12–41 fps input. Predicts intermediate frames using a trained
                motion classifier. May add delay or artifacts.
              </p>
              {problem && <p role="alert">{problem}</p>}
              {active && (
                <button
                  className="option"
                  onClick={() => {
                    hide(true);
                    open("");
                  }}
                >
                  Black out receiver and mute (B)
                </button>
              )}
            </>
          ) : modal === "Stream details" ? (
            <>
              {" "}
              <button
                className="option"
                onClick={() =>
                  download(
                    new Blob(
                      [
                        JSON.stringify(
                          {
                            timestamp: new Date(),
                            stats,
                            transfer,
                            presentedFps: fps,
                            generatedFps: generated,
                          },
                          null,
                          2,
                        ),
                      ],
                      { type: "application/json" },
                    ),
                    "json",
                  )
                }
              >
                Export measurements
              </button>
              {Object.entries({
                "Color transfer": transfer,
                Transport: s.local
                  ? "Local preview"
                  : s.bridge
                    ? "Local server"
                    : s.live
                      ? "Direct WebRTC"
                      : "—",
                Codec: stats.codec || "—",
                Decoder: stats.decoder || "Browser managed",
                "Power efficient":
                  typeof stats.efficient === "boolean"
                    ? stats.efficient
                      ? "Yes"
                      : "No"
                    : "Unknown",
                "Generated fps (submitted)": fmt(generated),
                "Capture fps": fmt(s.remote?.[0]),
                "Encoder fps": fmt(s.remote?.[1]),
                "Received fps": fmt(stats.received),
                "Decoded fps": fmt(stats.rate),
                "Video presentation fps": fmt(fps),
                "Jitter buffer (ms)": fmt(
                  (stats.jitterBufferDelay * 1000) /
                    stats.jitterBufferEmittedCount,
                  1,
                ),
                "Dropped frames": stats.framesDropped ?? "—",
                "Network round trip (ms)": fmt(stats.rtt * 1000, 1),
                "RTT median / p95 (ms)":
                  rttHistory.current.length > 1
                    ? `${fmt(median(rttHistory.current), 1)} / ${fmt(percentile(rttHistory.current, 95), 1)}`
                    : "—",
                "Presented fps median / p5":
                  fpsHistory.current.length > 1
                    ? `${fmt(median(fpsHistory.current))} / ${fmt(percentile(fpsHistory.current, 5))}`
                    : "—",
                "Late frames (>16ms) / max":
                  pacingSamples.current.length
                    ? `${countLateFrames(pacingSamples.current, 16)} / ${fmt(maxLateMs(pacingSamples.current), 1)} ms`
                    : "—",
                "Packets lost": stats.packetsLost ?? "—",
              }).map(([k, v]) => (
                <p className="row" key={k}>
                  {k}
                  <span className="grow" />
                  {v}
                </p>
              ))}
            </>
          ) : modal === "How to connect" ? (
            <>
              <p>
                Open{" "}
                <strong>
                  {network.origin || "the receiver’s HTTPS address"}
                </strong>{" "}
                on the sending device using the same network. Scan the QR code
                or select Share this screen and enter the code. Codes refresh
                every two minutes.
              </p>
              <p>
                Other devices need a reachable HTTPS server. Localhost works on
                this computer only. Mobile browsers often block screen sharing.
                Use the native Android project for phone capture.
              </p>
              <p>
                Approve only a device you recognize. Select a screen on the
                sender. Stop sharing from either side.
              </p>
              <a href="/?send" target="_blank">
                Open sender ↗
              </a>
            </>
          ) : modal === "Capture output" ? (
            <>
              <p>
                Show only the mirrored video against black. The output stays
                black when casting pauses or stops, keeping the pairing code out
                of recordings.
              </p>
              <p>
                In OBS, Streamlabs or TikTok Studio, add a window capture and
                choose <strong>CastFlow Output</strong>. For display capture,
                press F for fullscreen.
              </p>
              <p>
                Press O or double-click to return. X stops casting. Keep the
                window visible while recording.
              </p>
              {active ? (
                <button
                  className="primary"
                  onClick={() => {
                    open("");
                    output(true);
                  }}
                >
                  Start clean output
                </button>
              ) : (
                <p>Connect a sender to enable clean output.</p>
              )}
            </>
          ) : modal.includes("unavailable") ? (
            <p>This browser does not support this action.</p>
          ) : (
            <>
              <Quality
                name={profile}
                change={(k) => {
                  localStorage.profile = k;
                  choose(k);
                }}
              />
              {modal === "Settings" && (
                <>
                  <button
                    className="option row"
                    onClick={() => open("Network")}
                  >
                    Network · {network.label}
                  </button>
                  <h3>Keyboard shortcuts</h3>
                  <p>
                    O Clean output · X Stop · F Fullscreen · M Mute · S
                    Screenshot · R Record
                  </p>
                  <a href="/?send" target="_blank">
                    Open sender ↗
                  </a>
                </>
              )}
            </>
          )}
        </dialog>
      )}
    </>
  );
}
class Boundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error) {
    console.error("CastFlow interface error", error);
  }
  override render() {
    if (this.state.error)
      return (
        <div className="crash">
          <h1>The interface hit an error</h1>
          <p>
            Casting is isolated from the interface. Reload to recover;
            disconnect the device if it repeats.
          </p>
          <pre>{this.state.error.message}</pre>
          <button className="primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      );
    return this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
