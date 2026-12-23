import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createTrustedStore } from "../signaling/trusted.mjs";

function store() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "castflow-trusted-"));
  return { dir, s: createTrustedStore(dir) };
}

test("adds, lists and persists approved devices", () => {
  const { dir, s } = store();
  assert.deepEqual(s.list(), []);
  s.add("device-aaaa1111", "Pixel 8");
  s.add("device-bbbb2222", "iPad");
  assert.equal(s.has("device-aaaa1111"), true);
  assert.equal(s.has("device-cccc3333"), false);
  assert.equal(s.list().length, 2);
  // A fresh store on the same directory reads the file back.
  const again = createTrustedStore(dir);
  assert.deepEqual(
    again.list().map((d) => d.name).sort(),
    ["iPad", "Pixel 8"],
  );
  const raw = fs.readFileSync(path.join(dir, "trusted.json"), "utf8");
  assert.ok(!raw.includes("\u0000"));
});

test("removes a device", () => {
  const { s } = store();
  s.add("device-aaaa1111", "Pixel 8");
  s.add("device-bbbb2222", "iPad");
  const left = s.remove("device-aaaa1111");
  assert.deepEqual(left.map((d) => d.name), ["iPad"]);
  assert.equal(s.has("device-aaaa1111"), false);
});

test("rejects malformed ids and sanitizes names", () => {
  const { s } = store();
  s.add("short", "x");
  s.add("", "x");
  s.add(null, "x");
  s.add("has space and symbols!!", "x");
  assert.deepEqual(s.list(), []);
  s.add("device-aaaa1111", "  Pi\u0000xel  ");
  assert.equal(s.list()[0].name, "Pixel");
});

test("updates lastSeen instead of duplicating", () => {
  const { s } = store();
  s.add("device-aaaa1111", "Pixel 8");
  s.add("device-aaaa1111", "Pixel 8 Pro");
  assert.equal(s.list().length, 1);
  assert.equal(s.list()[0].name, "Pixel 8 Pro");
});

test("caps the list at 50 devices", () => {
  const { s } = store();
  for (let i = 0; i < 60; i++) s.add(`device-${String(i).padStart(6, "0")}`, `D${i}`);
  assert.equal(s.list().length, 50);
});
