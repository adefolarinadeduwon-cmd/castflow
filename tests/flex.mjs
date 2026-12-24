import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FlexEngineRegistry,
  pickCodec,
  pickRecordingFormat,
} from "../web/flex.ts";

test("selects the first supported implementation in priority order", () => {
  const registry = new FlexEngineRegistry([
    {
      name: "demo",
      implementations: [
        { id: "a", kind: "primary", probe: () => false },
        { id: "b", kind: "secondary", probe: () => true },
        { id: "c", kind: "compatibility", probe: () => true },
      ],
    },
  ]);
  const choice = registry.select("demo");
  assert.equal(choice?.id, "b");
  assert.equal(choice?.kind, "secondary");
  assert.deepEqual(choice?.skipped.map((s) => s.id), ["a"]);
});

test("a throwing probe is treated as unsupported and reported", () => {
  const registry = new FlexEngineRegistry([
    {
      name: "demo",
      implementations: [
        {
          id: "boom",
          kind: "primary",
          probe: () => {
            throw new Error("no api");
          },
        },
        { id: "ok", kind: "compatibility", probe: () => true },
      ],
    },
  ]);
  const choice = registry.select("demo");
  assert.equal(choice?.id, "ok");
  assert.equal(choice?.skipped[0].reason, "no api");
});

test("returns null when nothing is supported", () => {
  const registry = new FlexEngineRegistry([
    { name: "demo", implementations: [{ id: "a", kind: "primary", probe: () => false }] },
  ]);
  assert.equal(registry.select("demo"), null);
  assert.equal(registry.select("missing"), null);
});

test("duplicate capabilities and implementations are rejected", () => {
  assert.throws(
    () =>
      new FlexEngineRegistry([
        { name: "x", implementations: [] },
        { name: "x", implementations: [] },
      ]),
    /duplicate capability/,
  );
  assert.throws(
    () =>
      new FlexEngineRegistry([
        {
          name: "x",
          implementations: [
            { id: "same", kind: "primary", probe: () => true },
            { id: "same", kind: "secondary", probe: () => true },
          ],
        },
      ]),
    /duplicate implementation/,
  );
});

test("codec preference is H264, H265, AV1, VP8, VP9 and case-insensitive", () => {
  assert.equal(pickCodec(["video/VP8", "video/H264"]), "video/H264");
  assert.equal(pickCodec(["video/vp9", "video/av1"]), "video/AV1");
  assert.equal(pickCodec(["video/VP9", "video/vp8"]), "video/VP8");
  assert.equal(pickCodec(["video/VP9"]), "video/VP9");
  assert.equal(pickCodec([]), null);
});

test("recording format prefers mp4 then mkv then webm", () => {
  assert.equal(pickRecordingFormat(() => true)?.[1], "mp4");
  assert.equal(
    pickRecordingFormat((type) => !type.includes("mp4"))?.[1],
    "mkv",
  );
  assert.equal(
    pickRecordingFormat((type) => type === "video/webm")?.[1],
    "webm",
  );
  assert.equal(pickRecordingFormat(() => false), null);
});

test("a throwing recording probe falls through", () => {
  const chosen = pickRecordingFormat((type) => {
    if (type.includes("mp4")) throw new Error("broken");
    return type.includes("matroska");
  });
  assert.equal(chosen?.[1], "mkv");
});
