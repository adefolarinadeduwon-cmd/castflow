export function fmtBitrate(kbps: number): string {
  if (!Number.isFinite(kbps) || kbps <= 0) return "0 kbps";
  return kbps >= 1000 ? `${(kbps / 1000).toFixed(1)} Mbps` : `${Math.round(kbps)} kbps`;
}

export function fmtFps(fps: number): string {
  if (!Number.isFinite(fps)) return "-";
  return fps >= 100 ? fps.toFixed(0) : fps.toFixed(1);
}

export function fmtMs(ms: number): string {
  if (!Number.isFinite(ms)) return "-";
  return `${ms.toFixed(ms < 10 ? 1 : 0)} ms`;
}

export function fmtPct(pct: number): string {
  if (!Number.isFinite(pct)) return "-";
  return `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
}

export function fmtResolution(width: number, height: number): string {
  if (!width || !height) return "-";
  return `${width}×${height}`;
}

export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function platformLabel(platform: string): string {
  switch (platform) {
    case "android":
      return "Android";
    case "ios":
      return "iOS";
    case "windows":
      return "Windows";
    case "macos":
      return "macOS";
    case "linux":
      return "Linux";
    case "web":
      return "Browser";
    default:
      return "Unknown";
  }
}
