import { plan, profiles } from "../web/plans.ts";
import assert from "node:assert/strict";
for (const name of Object.keys(profiles)) {
  const p = plan(name);
  assert.ok(p.width > 0 && p.height > 0 && p.fps > 0 && p.mbps > 0 && p.hz > 0);
  assert.equal(p.experimental, p.height > 1080 || p.fps > 120);
  assert.equal(plan("120 FPS").experimental, false);
  assert.equal(plan("240 fps").experimental, true);
}
assert.deepEqual(plan("__proto__"), plan("Balanced"));
assert.equal(plan("8K · 480").fps, 480);
assert.equal(plan("8K · 480").width, 7680);
import { adapt } from "../web/plans.ts";
assert.equal(adapt(0, 0, 0.04, 0.01).level, 1);
assert.equal(adapt(1, 0, 0, 0.09).level, 2);
assert.equal(adapt(1, 28, 0, 0).level, 1);
assert.equal(adapt(1, 29, 0, 0).level, 0);
