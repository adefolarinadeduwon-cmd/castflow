import WebSocket from "ws";
import { once } from "node:events";
import assert from "node:assert/strict";
async function client() {
  const ws = new WebSocket(
    "ws://127.0.0.1:" + (process.env.TEST_PORT || 4173) + "",
  );
  const messages = [];
  ws.on("message", (raw) => messages.push(JSON.parse(raw)));
  await once(ws, "open");
  ws.tell = (m) => ws.send(JSON.stringify({ browser: true, ...m }));
  ws.next = async (type) => {
    if (!messages.length)
      await once(ws, "message", { signal: AbortSignal.timeout(3000) });
    const message = messages.shift();
    assert.equal(message.type, type);
    return message;
  };
  return ws;
}
const rx = await client(),
  tx = await client();
rx.tell({ type: "register" });
const { code } = await rx.next("code");
tx.tell({ type: "join", code });
await rx.next("request");
tx.tell({ type: "offer", sdp: "blocked" });
await new Promise((resolve) => setTimeout(resolve, 80));
rx.tell({ type: "accept" });
await rx.next("ticket");
const { token } = await tx.next("ticket");
await tx.next("accept");
tx.terminate();
await rx.next("recovering");
const replacement = await client();
replacement.tell({ type: "restore", token });
await replacement.next("ticket");
await replacement.next("restored");
await rx.next("restored");
const replay = await client();
replay.tell({ type: "restore", token });
await once(replay, "close");
replacement.tell({ type: "pause" });
await rx.next("pause");
replacement.close(1000);
await once(rx, "close");
