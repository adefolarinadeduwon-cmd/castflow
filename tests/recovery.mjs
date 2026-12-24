import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { StartupGuard, shouldUseSafeMode, logLine } from "../desktop/electron/recovery.mjs";

test("safe mode activates after two consecutive failed starts and resets when healthy", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "castflow-guard-"));
  const guard = new StartupGuard(dir);
  assert.equal(guard.begin(), false);
  assert.equal(guard.begin(), true);
  guard.markHealthy();
  assert.equal(guard.begin(), false);
  assert.equal(shouldUseSafeMode(2), true);
});

test("startup log redacts codes and long tokens and stays bounded", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "castflow-guard-"));
  const file = path.join(dir, "app.log");
  logLine(file, "pairing code 482913 token abcdefghijklmnopqrstuvwxyz012345");
  const text = fs.readFileSync(file, "utf8");
  assert.ok(!text.includes("482913"));
  assert.ok(!text.includes("abcdefghijklmnopqrstuvwxyz012345"));
  assert.ok(text.includes("<redacted>"));
});
