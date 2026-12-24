import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialQuality,
  adaptQuality,
  qualityAt,
  ladderFps,
} from "../web/adaptive.ts";

const good = { targetFps: 120, measuredEncodeFps: 118, loss: 0, jitterSec: 0.002 };

test("never downshifts on a single bad poll (hysteresis)", () => {
  let s = initialQuality();
  for (let i = 0; i < 2; i++) {
    const r = adaptQuality(s, { ...good, loss: 0.05 });
    s = r.state;
    assert.equal(r.decision.level, 0);
  }
  const third = adaptQuality(s, { ...good, loss: 0.05 });
  assert.equal(third.decision.level, 1);
  assert.equal(third.decision.reason, "network loss/jitter");
});

test("steps down FPS and bitrate when encoder cannot sustain 120", () => {
  let s = initialQuality();
  let last;
  for (let i = 0; i < 3; i++) {
    last = adaptQuality(s, { ...good, measuredEncodeFps: 55 });
    s = last.state;
  }
  assert.equal(last.decision.level, 1);
  assert.ok(last.decision.fps < 120, "FPS stepped down");
  assert.ok(last.decision.maxBitrateBps < 12e6, "bitrate stepped down");
  assert.equal(last.decision.reason, "encoder below target FPS");
});

test("recovers only after 30 stable polls", () => {
  let s = initialQuality();
  for (let i = 0; i < 3; i++) s = adaptQuality(s, { ...good, loss: 0.05 }).state;
  assert.equal(s.level, 1);
  for (let i = 0; i < 29; i++) {
    const r = adaptQuality(s, good);
    s = r.state;
    assert.equal(r.decision.level, 1);
  }
  const recovered = adaptQuality(s, good);
  assert.equal(recovered.decision.level, 0);
});

test("never exceeds the requested bitrate or maxLevel", () => {
  const q = qualityAt(3, 120, 4e6);
  assert.ok(q.maxBitrateBps <= 4e6);
  assert.equal(ladderFps(100), 90);
  assert.equal(ladderFps(120), 120);
  assert.equal(ladderFps(10), 24);
  let s = initialQuality();
  for (let i = 0; i < 10; i++) s = adaptQuality(s, { ...good, loss: 0.2, maxLevel: 1 }).state;
  assert.equal(s.level, 1);
});
