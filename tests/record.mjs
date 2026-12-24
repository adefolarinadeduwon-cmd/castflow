import assert from "node:assert/strict";
import { test } from "node:test";
import { recordingName, recordingCapabilities, freeStorageBytes, trimSegments } from "../web/record.ts";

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
