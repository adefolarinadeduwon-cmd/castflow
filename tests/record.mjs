import assert from "node:assert/strict";
import { test } from "node:test";
import { recordingName, recordingCapabilities, freeStorageBytes, trimSegments, ReplayBuffer } from "../web/record.ts";

test("recording filenames are timestamped and collision-resistant", () => {
  const d = new Date(2026, 11, 24, 2, 5, 9);
  assert.equal(recordingName("mp4", d), "CastFlow-20261224-020509.mp4");
  assert.match(recordingName("webm"), /^CastFlow-\d{8}-\d{6}\.webm$/);
});

test("capability check does not throw outside a browser", () => {
  const info = recordingCapabilities();
  assert.equal(info, null);
});

test("storage check does not throw outside a browser", async () => {
  assert.equal(await freeStorageBytes(), null);
});

test("trimSegments keeps only the last N segments", () => {
  assert.deepEqual(trimSegments([1, 2, 3, 4, 5], 3), [3, 4, 5]);
  assert.deepEqual(trimSegments([1, 2], 5), [1, 2]);
  assert.deepEqual(trimSegments([], 3), []);
  assert.deepEqual(trimSegments([1, 2, 3], 0), [3]);
});

test("ReplayBuffer keeps each segment's chunks isolated across cuts", () => {
  const created = [];
  class FakeRecorder {
    constructor() {
      this.state = "recording";
      this.mimeType = "video/webm";
      this.ondataavailable = null;
      this.onstop = null;
      created.push(this);
    }
    start() {}
    stop() {
      this.state = "inactive";
      this.onstop();
    }
    emit(data) {
      this.ondataavailable({ data });
    }
  }
  const original = globalThis.MediaRecorder;
  globalThis.MediaRecorder = FakeRecorder;
  try {
    const buf = new ReplayBuffer({}, { mimeType: "video/webm", ext: "webm", canPause: false, replaySeconds: 15 }, 5000, 2);
    buf.start();
    created[0].emit(new Blob(["segment-1"]));
    // cut() starts a new recorder before the previous onstop is delivered
    buf["cut"]();
    assert.equal(buf["segments"].length, 1, "first segment saved on cut");
    created[1].emit(new Blob(["segment-2"]));
    created[1].stop();
    assert.equal(buf["segments"].length, 2);
    assert.deepEqual(
      buf["segments"].map((s) => s.blob.size),
      [new Blob(["segment-1"]).size, new Blob(["segment-2"]).size],
    );
    assert.deepEqual(buf["segments"].map((s) => s.blob.size), [new Blob(["segment-1"]).size, new Blob(["segment-2"]).size]);
    buf.stop();
  } finally {
    globalThis.MediaRecorder = original;
  }
});
