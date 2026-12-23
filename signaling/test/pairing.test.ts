import assert from "node:assert/strict";
import { test } from "node:test";
import { PairingManager } from "../src/pairing.js";

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

test("pairing code is six digits and rotates", () => {
  const c = clock();
  const pairing = new PairingManager({ now: c.now });
  const first = pairing.getCode();
  assert.match(first.code, /^\d{6}$/);
  assert.equal(first.expiresAt, 1_000_000 + 60_000);

  c.advance(60_001);
  const second = pairing.getCode();
  assert.notEqual(second.code, first.code);
});

test("previous code stays valid for one grace period only", () => {
  const c = clock();
  const pairing = new PairingManager({ now: c.now });
  const first = pairing.getCode().code;
  c.advance(60_001);
  const second = pairing.getCode().code;
  assert.ok(pairing.validateCode(first), "grace period accepts the old code");
  assert.ok(pairing.validateCode(second));

  c.advance(60_001);
  assert.equal(pairing.validateCode(first), false);
});

test("consume invalidates the current code", () => {
  const c = clock();
  const pairing = new PairingManager({ now: c.now });
  const code = pairing.getCode().code;
  assert.ok(pairing.validateCode(code));
  pairing.consume();
  assert.equal(pairing.validateCode(code), false);
  assert.notEqual(pairing.getCode().code, code);
});

test("malformed codes never match", () => {
  const pairing = new PairingManager({ now: clock().now });
  assert.equal(pairing.validateCode(""), false);
  assert.equal(pairing.validateCode("abcdef"), false);
  assert.equal(pairing.validateCode("12345"), false);
  assert.equal(pairing.validateCode("1234567"), false);
});

test("tokens verify, expire and revoke", () => {
  const c = clock();
  const pairing = new PairingManager({ now: c.now, tokenTtlMs: 1000 });
  const issued = pairing.issueToken("session-1", "client-1");
  const payload = pairing.verifyToken(issued.token);
  assert.equal(payload?.cid, "client-1");
  assert.equal(payload?.sid, "session-1");

  c.advance(1001);
  assert.equal(pairing.verifyToken(issued.token), null);

  const second = pairing.issueToken("session-1", "client-2");
  pairing.revokeToken(second.jti);
  assert.equal(pairing.verifyToken(second.token), null);

  const tampered = `${second.token.split(".")[0]}.AAAA`;
  assert.equal(pairing.verifyToken(tampered), null);
});

test("rate limit locks an IP after repeated failures", () => {
  const c = clock();
  const pairing = new PairingManager({ now: c.now, maxAttempts: 3, lockoutMs: 5000 });
  assert.ok(pairing.checkRateLimit("10.0.0.5"));
  pairing.recordFailedAttempt("10.0.0.5");
  pairing.recordFailedAttempt("10.0.0.5");
  pairing.recordFailedAttempt("10.0.0.5");
  assert.equal(pairing.checkRateLimit("10.0.0.5"), false);
  c.advance(5001);
  assert.ok(pairing.checkRateLimit("10.0.0.5"));
  assert.ok(pairing.checkRateLimit("10.0.0.6"), "other IPs unaffected");
});
