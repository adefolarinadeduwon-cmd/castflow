import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import WebSocket from "ws";

const PORT = process.env.TEST_PORT || "4173";
const URL = `ws://127.0.0.1:${PORT}/`;

function connect(origin) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL, origin ? { headers: { origin } } : {});
    ws.once("open", () => resolve(ws));
    ws.once("error", reject);
  });
}

function collector(ws) {
  const queue = [];
  ws.on("message", (raw) => {
    if (!raw.toString().startsWith("{")) return;
    queue.push(JSON.parse(raw));
  });
  ws.next = async (type) => {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const i = queue.findIndex((m) => m.type === type);
      if (i >= 0) return queue.splice(i, 1)[0];
      await once(ws, "message", {
        signal: AbortSignal.timeout(Math.max(50, deadline - Date.now())),
      }).catch(() => {});
    }
    throw new Error("timeout waiting for " + type);
  };
  return ws;
}

test("serves the receiver UI with security headers", async () => {
  const res = await fetch(`http://127.0.0.1:${PORT}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-security-policy") || "", /default-src 'self'/);
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  const html = await res.text();
  assert.match(html, /CastFlow/);
});

test("malformed signaling messages do not crash the server", async () => {
  const ws = collector(await connect());
  const payloads = [
    "null",
    "123",
    '"hello"',
    "[]",
    "{}",
    JSON.stringify({ type: 9, code: null }),
    JSON.stringify({ type: "join", code: 123456 }),
    JSON.stringify({ type: "offer", sdp: "x".repeat(70000) }),
    JSON.stringify({ type: "bridge", audio: "yes" }),
    JSON.stringify({ type: "trusted-remove", id: "../etc/passwd" }),
  ];
  for (const payload of payloads) ws.send(payload);
  ws.send(Buffer.alloc(2048, 1));
  await new Promise((resolve) => setTimeout(resolve, 300));
  const health = await fetch(`http://127.0.0.1:${PORT}/`);
  assert.equal(health.status, 200, "server still alive after malformed input");
  ws.close();
});

test("rejects a foreign WebSocket origin, allows the local origin", async () => {
  const bad = await connect("https://evil.example");
  const closed = once(bad, "close");
  await closed;
  assert.equal(bad.readyState, WebSocket.CLOSED);

  const good = collector(await connect(`http://127.0.0.1:${PORT}`));
  good.send(JSON.stringify({ browser: true, type: "register" }));
  const code = await good.next("code");
  assert.match(code.code, /^\d{6}$/);
  good.close();
});

test("exponential pairing lockout after repeated wrong codes", async () => {
  const rx = collector(await connect());
  rx.send(JSON.stringify({ browser: true, type: "register" }));
  const { code } = await rx.next("code");
  const wrong = code === "000000" ? "111111" : "000000";

  let blocked = null;
  for (let i = 0; i < 11; i++) {
    const tx = collector(await connect());
    tx.send(JSON.stringify({ browser: true, type: "join", code: wrong }));
    const msg = await tx.next("invalid");
    if (msg.retryIn) {
      blocked = msg;
      tx.close();
      break;
    }
    tx.close();
  }
  assert.ok(blocked, "lockout eventually reports retryIn");
  assert.ok(blocked.retryIn >= 1, "retryIn is a positive number of seconds");
  rx.close();
});
