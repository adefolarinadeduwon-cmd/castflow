import { pickCodec } from "./flex.ts";

export interface DeviceFacts {
  codecs: string[];
  hardwareConcurrency: number;
  /** GB, or null when the browser does not expose it. Never guess. */
  deviceMemoryGb: number | null;
  webgl2: boolean;
  secureContext: boolean;
}

export interface ProfileFacts {
  id: string;
  width: number;
  height: number;
  fps: number;
  experimental: boolean;
}

export type DecodeEstimate = "smooth" | "ok" | "unsupported" | "unknown";

export interface Recommendation {
  profileId: string | null;
  codec: string | null;
  reasons: string[];
  estimates: Record<string, DecodeEstimate>;
}

const LOW_END_PIXELS = 1280 * 720;
const LOW_END_FPS = 30;

function isLowEnd(device: DeviceFacts): boolean {
  return (
    (device.deviceMemoryGb !== null && device.deviceMemoryGb <= 2) ||
    device.hardwareConcurrency <= 2
  );
}

/**
 * One-click optimizer (V6 §10). Pure and deterministic: the caller supplies
 * decode estimates from mediaCapabilities; this function only ranks them.
 * - never picks an experimental profile unless explicitly allowed,
 * - never claims more than the browser/device reports,
 * - prefers the highest smooth profile and falls back to "ok" only if needed.
 */
export function recommendProfile(
  device: DeviceFacts,
  profiles: ProfileFacts[],
  estimate: (profile: ProfileFacts, codec: string) => DecodeEstimate,
  options: { allowExperimental?: boolean; channel?: string } = {},
): Recommendation {
  const reasons: string[] = [];
  const codec = pickCodec(device.codecs);
  if (!codec) {
    return {
      profileId: null,
      codec: null,
      reasons: ["No supported video codec was reported by this browser."],
      estimates: {},
    };
  }
  reasons.push(`Codec: ${codec.replace("video/", "")} (first supported in the H.264 → VP8 ladder).`);
  reasons.push(
    `${device.hardwareConcurrency} logical CPU thread(s)` +
      (device.deviceMemoryGb !== null ? `, ${device.deviceMemoryGb} GB memory reported` : ", memory not exposed"),
  );
  if (!device.webgl2) reasons.push("WebGL 2 unavailable: motion enhancement will use the CSS fallback.");
  if (!device.secureContext) reasons.push("Not a secure context: browser capture may be unavailable.");

  const lowEnd = isLowEnd(device);
  if (lowEnd) reasons.push("Low-end device detected: capped at 720p/30 unless you override.");

  const estimates: Record<string, DecodeEstimate> = {};
  const scored = profiles
    .filter((profile) => options.allowExperimental || !profile.experimental)
    .map((profile) => {
      let value = estimate(profile, codec);
      if (lowEnd && (profile.width * profile.height > LOW_END_PIXELS || profile.fps > LOW_END_FPS)) {
        if (value === "smooth") value = "ok";
      }
      estimates[profile.id] = value;
      return { profile, value, score: profile.width * profile.height * profile.fps };
    })
    .sort((a, b) => b.score - a.score);

  const smooth = scored.find((entry) => entry.value === "smooth");
  const ok = scored.find((entry) => entry.value === "ok");
  const chosen = smooth ?? ok ?? null;
  if (!chosen) {
    reasons.push("No profile is estimated to decode acceptably on this device.");
    return { profileId: null, codec, reasons, estimates };
  }
  reasons.push(
    chosen.value === "smooth"
      ? `Best smooth profile: ${chosen.profile.id}.`
      : `No profile is estimated smooth; best effort: ${chosen.profile.id}.`,
  );
  return { profileId: chosen.profile.id, codec, reasons, estimates };
}
