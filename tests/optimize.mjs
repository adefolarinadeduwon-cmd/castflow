import assert from "node:assert/strict";
import { test } from "node:test";
import { recommendProfile } from "../web/optimize.ts";

const device = (over = {}) => ({
  codecs: ["video/H264", "video/VP8"],
  hardwareConcurrency: 8,
  deviceMemoryGb: 16,
  webgl2: true,
  secureContext: true,
  ...over,
});

const profiles = [
  { id: "720p30", width: 1280, height: 720, fps: 30, experimental: false },
  { id: "1080p60", width: 1920, height: 1080, fps: 60, experimental: false },
  { id: "120 FPS", width: 1920, height: 1080, fps: 120, experimental: false },
  { id: "8K", width: 7680, height: 4320, fps: 60, experimental: true },
];

test("picks the highest smooth non-experimental profile (120 FPS when smooth)", () => {
  const result = recommendProfile(device(), profiles, () => "smooth");
  assert.equal(result.profileId, "120 FPS");
  assert.equal(result.codec, "video/H264");
});

test("falls back to 1080p60 when 120 FPS is not smooth", () => {
  const result = recommendProfile(device(), profiles, (p) =>
    p.fps > 60 ? "ok" : "smooth",
  );
  assert.equal(result.profileId, "1080p60");
});

test("never picks experimental profiles by default", () => {
  const result = recommendProfile(device(), profiles, (p) =>
    p.experimental ? "smooth" : "unsupported",
  );
  assert.equal(result.profileId, null);
  assert.equal(result.estimates["8K"], undefined);
});

test("allowExperimental enables them when the decode is smooth", () => {
  const result = recommendProfile(device(), profiles, () => "smooth", {
    allowExperimental: true,
  });
  assert.equal(result.profileId, "8K");
});

test("falls back to 720p when 1080p and 120 FPS are unsupported", () => {
  const result = recommendProfile(device(), profiles, (p) =>
    p.width >= 1920 ? "unsupported" : "smooth",
  );
  assert.equal(result.profileId, "720p30");
});

test("no codec means no recommendation", () => {
  const result = recommendProfile(device({ codecs: [] }), profiles, () => "smooth");
  assert.equal(result.profileId, null);
  assert.match(result.reasons[0], /No supported video codec/);
});

test("low-end devices are capped at 720p/30", () => {
  const result = recommendProfile(
    device({ hardwareConcurrency: 2, deviceMemoryGb: 2 }),
    profiles,
    () => "smooth",
  );
  assert.equal(result.profileId, "720p30");
  assert.ok(result.reasons.some((r) => r.includes("Low-end")));
});

test("unknown estimates are never treated as smooth", () => {
  const result = recommendProfile(device(), profiles, () => "unknown");
  assert.equal(result.profileId, null);
});
