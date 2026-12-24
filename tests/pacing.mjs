import assert from "node:assert/strict";
import { test } from "node:test";
import { countLateFrames, maxLateMs, pushPacingSample } from "../web/pacing.ts";

const samples = [
  { expected: 100, presented: 102 },
  { expected: 116, presented: 140 },
  { expected: 133, presented: 134 },
  { expected: 150, presented: 200 },
];

test("counts only frames later than the budget", () => {
  assert.equal(countLateFrames(samples, 16), 2);
  assert.equal(countLateFrames(samples, 40), 1);
  assert.equal(countLateFrames(samples, 60), 0);
  assert.equal(maxLateMs(samples), 50);
  assert.equal(maxLateMs([]), null);
});

test("pushPacingSample keeps a bounded window", () => {
  const buf = [];
  for (let i = 0; i < 150; i++) pushPacingSample(buf, { expected: i, presented: i + 1 }, 120);
  assert.equal(buf.length, 120);
  assert.equal(buf[0].expected, 30);
});
