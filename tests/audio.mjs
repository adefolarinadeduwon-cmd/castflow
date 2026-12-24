import assert from "node:assert/strict";
import { test } from "node:test";
import { canMixMicrophone } from "../web/audio.ts";

test("canMixMicrophone does not throw outside a browser", () => {
  assert.equal(typeof canMixMicrophone(), "boolean");
});
