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
