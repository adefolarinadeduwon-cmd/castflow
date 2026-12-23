/**
 * CastFlow benchmark recorder (V6 §17).
 * Accumulates ONLY measured samples from the live session: presented FPS via
 * requestVideoFrameCallback, WebRTC stats from the session, and optional
 * stream playback quality. Never invents frames, latency or GPU metrics.
 */

export interface BenchmarkSample {
  atMs: number;
  presentedFps: number | null;
  decodedFps: number | null;
  mbps: number | null;
  rttMs: number | null;
  jitterMs: number | null;
  lossPct: number | null;
  framesDropped: number | null;
  width: number | null;
  height: number | null;
  codec: string | null;
  decoder: string | null;
  powerEfficient: boolean | null;
}

export interface BenchmarkSummary {
  startedAt: string;
  endedAt: string;
  durationMs: number;
  samples: number;
  presentedFps: { median: number; p95: number } | null;
  decodedFps: { median: number; p95: number } | null;
  bitrateMbps: { median: number } | null;
  rttMs: { median: number } | null;
  framesDropped: number | null;
  resolution: string | null;
  codec: string | null;
  decoder: string | null;
  note: string;
}

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index]!;
}

export class BenchmarkRecorder {
  private readonly samples: BenchmarkSample[] = [];
  private startedAt = 0;

  start(): void {
    this.samples.length = 0;
    this.startedAt = Date.now();
  }

  get active(): boolean {
    return this.startedAt > 0;
  }

  record(sample: BenchmarkSample): void {
    this.samples.push(sample);
    if (this.samples.length > 3600) this.samples.shift();
  }

  stop(): { summary: BenchmarkSummary; samples: BenchmarkSample[] } | null {
    if (!this.startedAt || !this.samples.length) return null;
    const fps = this.samples
      .map((s) => s.presentedFps)
      .filter((v): v is number => v !== null);
    const decoded = this.samples
      .map((s) => s.decodedFps)
      .filter((v): v is number => v !== null);
    const mbps = this.samples
      .map((s) => s.mbps)
      .filter((v): v is number => v !== null);
    const rtt = this.samples
      .map((s) => s.rttMs)
      .filter((v): v is number => v !== null);
    const last = this.samples[this.samples.length - 1]!;
    const summary: BenchmarkSummary = {
      startedAt: new Date(this.startedAt).toISOString(),
      endedAt: new Date().toISOString(),
      durationMs: Date.now() - this.startedAt,
      samples: this.samples.length,
      presentedFps: median(fps) !== null ? { median: median(fps)!, p95: percentile(fps, 95)! } : null,
      decodedFps: median(decoded) !== null ? { median: median(decoded)!, p95: percentile(decoded, 95)! } : null,
      bitrateMbps: median(mbps) !== null ? { median: median(mbps)! } : null,
      rttMs: median(rtt) !== null ? { median: median(rtt)! } : null,
      framesDropped: last.framesDropped,
      resolution: last.width && last.height ? `${last.width}×${last.height}` : null,
      codec: last.codec,
      decoder: last.decoder,
      note: "Measured presentation and WebRTC stats only. Glass-to-glass latency, CPU/GPU load and temperature require physical test equipment and are not included.",
    };
    this.startedAt = 0;
    return { summary, samples: [...this.samples] };
  }
}

export function sampleFromStats(
  presentedFps: number | null,
  stats: Record<string, unknown>,
): BenchmarkSample {
  const jitter = num(stats.jitter);
  const rtt = num(stats.rtt);
  return {
    atMs: Date.now(),
    presentedFps,
    decodedFps: num(stats.rate),
    mbps: num(stats.mbps),
    rttMs: rtt !== null ? rtt * 1000 : null,
    jitterMs: jitter !== null ? jitter * 1000 : null,
    lossPct: num(stats.packetsLost),
    framesDropped: num(stats.framesDropped),
    width: num(stats.frameWidth),
    height: num(stats.frameHeight),
    codec: typeof stats.codec === "string" ? stats.codec : null,
    decoder: typeof stats.decoder === "string" ? stats.decoder : null,
    powerEfficient: typeof stats.powerEfficientDecoder === "boolean" ? stats.powerEfficientDecoder : null,
  };
}
