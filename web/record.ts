import { pickRecordingFormat } from "./flex.ts";

/** Honest filename with local time, no collisions. */
export function recordingName(ext: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp =
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    "-" +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds());
  return `CastFlow-${stamp}.${ext}`;
}

export interface RecordingInfo {
  mimeType: string;
  ext: string;
  canPause: boolean;
  replaySeconds: number;
}

/** Capability check before recording; never fakes support. */
export function recordingCapabilities(): RecordingInfo | null {
  if (typeof MediaRecorder === "undefined") return null;
  const format = pickRecordingFormat((type) => MediaRecorder.isTypeSupported(type));
  if (!format) return null;
  return {
    mimeType: format[0],
    ext: format[1],
    canPause: typeof MediaRecorder.prototype.pause === "function",
    replaySeconds: 15,
  };
}

export interface ReplaySegment {
  blob: Blob;
  mimeType: string;
  startedAt: number;
}

/** Keep only the last N complete segments (each has its own WebM header). */
export function trimSegments<T>(items: readonly T[], keep: number): T[] {
  return items.slice(Math.max(0, items.length - Math.max(1, keep)));
}

/**
 * Rolling replay buffer: records fixed-length WebM segments so the last ~15 s
 * can be saved without a full recording. Each segment is self-contained
 * (its own MediaRecorder init segment), so playback and saving work honestly.
 */
export class ReplayBuffer {
  private segments: ReplaySegment[] = [];
  private recorder: MediaRecorder | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private chunks: Blob[] = [];
  private stopped = false;
  private readonly source: MediaStream;
  private readonly info: RecordingInfo;
  private readonly segmentMs: number;
  private readonly keep: number;

  constructor(
    source: MediaStream,
    info: RecordingInfo,
    segmentMs = 5000,
    keep = 3,
  ) {
    this.source = source;
    this.info = info;
    this.segmentMs = segmentMs;
    this.keep = keep;
  }

  get active(): boolean {
    return this.timer !== null;
  }

  get available(): boolean {
    return this.segments.length > 0;
  }

  start(): void {
    if (this.active) return;
    this.stopped = false;
    this.cut();
    this.timer = setInterval(() => this.cut(), this.segmentMs);
  }

  private cut(): void {
    const previous = this.recorder;
    if (previous && previous.state !== "inactive") {
      try {
        previous.stop();
      } catch {
        /* already ended */
      }
    }
    if (this.stopped) return;
    // Capture this segment's chunks in a local closure: the next cut() clears
    // this.chunks before the previous recorder's onstop may fire.
    const chunks: Blob[] = [];
    this.chunks = chunks;
    const r = new MediaRecorder(this.source, {
      mimeType: this.info.mimeType,
      videoBitsPerSecond: 4_000_000,
    });
    r.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    r.onstop = () => {
      const blob = new Blob(chunks, { type: r.mimeType || this.info.mimeType });
      if (blob.size > 0 && !this.stopped) {
        this.segments.push({
          blob,
          mimeType: r.mimeType || this.info.mimeType,
          startedAt: Date.now(),
        });
        this.segments = trimSegments(this.segments, this.keep);
      }
    };
    r.start();
    this.recorder = r;
  }

  /** Latest complete segment (~segmentMs of video), or null if none yet. */
  last(): ReplaySegment | null {
    return this.segments[this.segments.length - 1] ?? null;
  }

  stop(): void {
    this.stopped = true;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    this.recorder = null;
    this.segments = [];
    this.chunks = [];
  }
}

/** Best-effort free storage check; returns null when the API is unavailable. */
export async function freeStorageBytes(): Promise<number | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate?.quota !== undefined && estimate.usage !== undefined)
      return Math.max(0, estimate.quota - estimate.usage);
  } catch {
    /* private mode / unsupported */
  }
  return null;
}
