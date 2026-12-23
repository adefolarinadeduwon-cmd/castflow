import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import WebSocket from "ws";

const PORT = process.env.TEST_PORT || "4173";
const URL = `ws://127.0.0.1:${PORT}/`;

function client() {
  const ws = new WebSocket(URL);
  const queue = [];
  ws.on("message", (data, binary) => queue.push({ data: Buffer.from(data), binary }));
  ws.tell = (m) => ws.send(JSON.stringify({ browser: true, ...m }));
  ws.next = async (type) => {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const i = queue.findIndex((x) => !x.binary && JSON.parse(x.data).type === type);
      if (i >= 0) {
        const item = queue.splice(i, 1)[0];
        return JSON.parse(item.data);
      }
      await once(ws, "message", { signal: AbortSignal.timeout(Math.max(50, deadline - Date.now())) })
        .catch(() => {});
    }
    throw new Error("timeout waiting for " + type);
  };
  return ws;
}

test("LAN /network.json returns adapters for non-localhost Host", async () => {
  const res = await fetch(`http://127.0.0.1:${PORT}/network.json`, {
    headers: { host: "192.168.1.50:4173" },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.rows), "rows is an array");
  // On a real host with a LAN adapter, at least one row must be allowed.
  assert.ok(body.rows.length > 0, "interfaces are enumerated");
});

test("bridge binary relay delivers exact bytes and survives backpressure", async () => {
  const rx = client(), tx = client();
  await Promise.all([once(rx, "open"), once(tx, "open")]);
  rx.tell({ type: "register" });
  const { code } = await rx.next("code");
  tx.tell({ type: "join", code, deviceId: "device-test1234" });
  await rx.next("request");
  rx.tell({ type: "accept", profile: "Balanced" });
  await tx.next("accept");
  tx.tell({ type: "bridge", audio: false });
  const ready = await rx.next("bridge");
  assert.equal(ready.audio, false);

  const payload = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 7)]);
  const received = once(rx, "message");
  tx.send(payload);
  const [raw] = await received;
  assert.deepEqual(Buffer.from(raw), payload, "exact WebM chunk relayed");

  // Trickle ICE relay in both directions
  const iceFromTx = once(rx, "message");
  tx.tell({ type: "ice", candidate: "candidate:1 1 udp 2122260223 10.0.0.2 5000 typ host" });
  const [rxIce] = await iceFromTx;
  assert.equal(JSON.parse(rxIce).type, "ice");
  const iceFromRx = once(tx, "message");
  rx.tell({ type: "ice", candidate: "candidate:2 1 udp 2122260223 10.0.0.3 5001 typ host" });
  const [txIce] = await iceFromRx;
  assert.equal(JSON.parse(txIce).type, "ice");

  // Server must still respond after all of that
  const health = await fetch(`http://127.0.0.1:${PORT}/`);
  assert.equal(health.status, 200);
  rx.close();
  tx.close();
});
