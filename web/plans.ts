export const profiles: Record<string, number[]> = {
  Auto: [1920, 1080, 60, 8, 30, 1],
  Lite: [960, 540, 24, 1.25, 60, 0.5],
  Balanced: [1920, 1080, 60, 8, 30, 1],
  Eco: [1280, 720, 30, 2.5, 60, 0.5],
  Gaming: [1920, 1080, 120, 12, 5, 2],
  "120 FPS": [1920, 1080, 120, 10, 5, 2],
  Performance: [3840, 2160, 120, 45, 10, 2],
  Presentation: [3840, 2160, 30, 12, 60, 1],
  Streamer: [1920, 1080, 60, 10, 30, 1],
  "Low data": [854, 480, 30, 1, 80, 0.5],
  QHD: [2560, 1440, 60, 16, 25, 1],
  "4K": [3840, 2160, 60, 30, 30, 1],
  "240 fps": [1920, 1080, 240, 42, 10, 2],
  "8K": [7680, 4320, 60, 100, 45, 1],
  "480 fps": [1280, 720, 480, 45, 10, 2],
  "8K · 480": [7680, 4320, 480, 250, 10, 2],
};
export function plan(name: string) {
  const [width, height, fps, mbps, jitter, hz] = Object.hasOwn(profiles, name)
    ? profiles[name]
    : profiles.Balanced;
  return {
    width,
    height,
    fps,
    mbps,
    jitter,
    hz,
    experimental: height > 1080 || fps > 120,
    hint: name === "Presentation" ? "text" : "motion",
  };
}
// Require a sustained good interval before recovering from a downshift.
export function adapt(
  level: number,
  stable: number,
  loss: number,
  jitter: number,
) {
  if (loss > 0.02 || jitter > 0.05)
    return { level: Math.min(2, level + 1), stable: 0 };
  return stable >= 29
    ? { level: Math.max(0, level - 1), stable: 0 }
    : { level, stable: stable + 1 };
}
