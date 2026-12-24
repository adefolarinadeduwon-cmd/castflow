import assert from "node:assert/strict";
import { test } from "node:test";
import { recordingName, recordingCapabilities, freeStorageBytes } from "../web/record.ts";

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
