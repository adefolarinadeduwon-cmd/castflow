import assert from "node:assert/strict";
import { test } from "node:test";
import { BenchmarkRecorder, sampleFromStats, median, percentile } from "../web/benchmark.ts";

test("median and percentile on measured samples", () => {
  assert.equal(median([10, 20, 30]), 20);
  assert.equal(median([10, 20, 30, 40]), 25);
  assert.equal(percentile([10, 20, 30, 40, 50], 95), 50);
  assert.equal(median([]), null);
  assert.equal(percentile([], 95), null);
});

test("benchmark records and summarizes only measured values", () => {
  const recorder = new BenchmarkRecorder();
  assert.equal(recorder.stop(), null);
  recorder.start();
  assert.equal(recorder.active, true);
  for (let fps of [58, 59, 60, 61, 60]) {
    recorder.record(
      sampleFromStats(fps, {
        rate: fps - 1,
        mbps: 8.1,
        rtt: 0.012,
        frameWidth: 1920,
        frameHeight: 1080,
        codec: "video/H264",
        decoder: "FFMPEG",
        framesDropped: 2,
      }),
    );
  }
  const result = recorder.stop();
  assert.ok(result);
  assert.equal(result.summary.samples, 5);
  assert.equal(result.summary.presentedFps.median, 60);
  assert.equal(result.summary.resolution, "1920×1080");
  assert.equal(result.summary.codec, "video/H264");
  assert.equal(result.summary.framesDropped, 2);
  assert.match(result.summary.note, /not included/);
  assert.equal(recorder.active, false);
  assert.equal(result.samples.length, 5);
});

test("null stats are preserved as null, never fabricated", () => {
  const s = sampleFromStats(null, {});
  assert.equal(s.presentedFps, null);
  assert.equal(s.decodedFps, null);
  assert.equal(s.mbps, null);
  assert.equal(s.rttMs, null);
  assert.equal(s.codec, null);
});
