import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import type { ClientMessage, ServerMessage } from "@castflow/protocol";
import { CastFlowServer } from "../src/server.js";

const silentLogger = { info() {}, warn() {}, error() {} };

function expectType<T extends ServerMessage["type"]>(
  message: ServerMessage,
  type: T,
): Extract<ServerMessage, { type: T }> {
  assert.equal(message.type, type);
  return message as Extract<ServerMessage, { type: T }>;
}

class TestClient {
  private readonly queue: ServerMessage[] = [];
  private readonly waiters: Array<{
    type?: ServerMessage["type"];
    resolve: (message: ServerMessage) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  private constructor(readonly ws: WebSocket) {
    ws.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      const waiver = this.waiters.find((w) => !w.type || w.type === message.type);
      if (waiver) {
        clearTimeout(waiver.timer);
        this.waiters.splice(this.waiters.indexOf(waiver), 1);
        waiver.resolve(message);
      } else {
        this.queue.push(message);
      }
    });
  }

  static async connect(port: number): Promise<TestClient> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await new Promise<void>((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });
    return new TestClient(ws);
  }

  send(message: ClientMessage): void {
    this.ws.send(JSON.stringify(message));
  }

  next(type?: ServerMessage["type"], timeoutMs = 3000): Promise<ServerMessage> {
    const index = type ? this.queue.findIndex((m) => m.type === type) : 0;
    if (index >= 0 && this.queue.length) {
      const [message] = this.queue.splice(index, 1);
      return Promise.resolve(message!);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.splice(
          this.waiters.findIndex((w) => w.timer === timer),
          1,
        );
        reject(new Error(`timed out waiting for ${type ?? "any message"}`));
      }, timeoutMs);
      this.waiters.push({ type, resolve, reject, timer });
    });
  }

  async hello(fields: Omit<Extract<ClientMessage, { type: "hello" }>, "type" | "v">): Promise<void> {
    this.send({ type: "hello", v: 1, ...fields });
    await this.next("welcome");
  }

  async close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) return;
    const closed = once(this.ws, "close");
    this.ws.close();
    await closed;
  }
}

async function startServer(t: TestContext, requireApproval = false): Promise<{ server: CastFlowServer; port: number }> {
  const server = new CastFlowServer({
    port: 0,
    host: "127.0.0.1",
    dataDir: null,
    discovery: false,
    requireApproval,
    logger: silentLogger,
  });
  const { port } = await server.start();
  t.after(async () => {
    await server.stop();
  });
  return { server, port };
}

async function connectReceiver(port: number, id = "recv-1"): Promise<TestClient> {
  const receiver = await TestClient.connect(port);
  await receiver.hello({
    clientId: id,
    deviceName: "Test Desktop",
    platform: "windows",
    appVersion: "test",
    role: "receiver",
  });
  return receiver;
}

async function connectSender(port: number, id = "send-1"): Promise<TestClient> {
  const sender = await TestClient.connect(port);
  await sender.hello({
    clientId: id,
    deviceName: "Test Phone",
    platform: "android",
    appVersion: "test",
    role: "sender",
    capabilities: { codecs: ["H264"], maxWidth: 1920, maxHeight: 1080, maxFps: 60, audio: true, hardwareEncode: true },
  });
  return sender;
}

test("pair -> join -> relay offer/answer, control, stats, disconnect", async (t) => {
  const { port } = await startServer(t);
  const receiver = await connectReceiver(port);
  const pairingCode = expectType(await receiver.next("pairing_code"), "pairing_code");
  assert.match(pairingCode.code, /^\d{6}$/);

  const sender = await connectSender(port);
  sender.send({ type: "pair_request", v: 1, code: pairingCode.code });
  const pairResult = expectType(await sender.next("pair_result"), "pair_result");
  assert.equal(pairResult.approved, true);
  assert.ok(pairResult.sessionToken);

  sender.send({ type: "join", v: 1, sessionToken: pairResult.sessionToken! });
  const joined = expectType(await sender.next("joined"), "joined");
  assert.equal(joined.peers.length, 1);
  assert.equal(joined.peers[0]!.clientId, "recv-1");

  const peerJoined = expectType(await receiver.next("peer_joined"), "peer_joined");
  assert.equal(peerJoined.peer.clientId, "send-1");

  sender.send({ type: "signal", to: "recv-1", kind: "offer", payload: { sdp: "v=0 offer" } });
  const offer = expectType(await receiver.next("signal"), "signal");
  assert.equal(offer.kind, "offer");
  assert.equal(offer.from, "send-1");

  receiver.send({ type: "signal", to: "send-1", kind: "answer", payload: { sdp: "v=0 answer" } });
  const answer = expectType(await sender.next("signal"), "signal");
  assert.equal(answer.kind, "answer");
  assert.equal(answer.from, "recv-1");

  sender.send({ type: "control", action: "pause" });
  const control = expectType(await receiver.next("control"), "control");
  assert.equal(control.action, "pause");

  receiver.send({ type: "control", action: "rotate", value: 90 });
  const rotate = expectType(await sender.next("control"), "control");
  assert.equal(rotate.value, 90);

  receiver.send({
    type: "stats",
    fpsDisplayed: 59.1,
    fpsDecoded: 59.3,
    bitrateKbps: 8000,
    lossPct: 0.1,
    jitterMs: 3,
    rttMs: 12,
    width: 1920,
    height: 1080,
  });
  const stats = expectType(await sender.next("stats"), "stats");
  assert.equal(stats.fpsDisplayed, 59.1);
  assert.equal(stats.width, 1920);

  sender.send({ type: "bye" });
  const peerLeft = expectType(await receiver.next("peer_left"), "peer_left");
  assert.equal(peerLeft.clientId, "send-1");

  await sender.close();
  await receiver.close();
});

test("bad codes are rejected and rate limited", async (t) => {
  const { port } = await startServer(t);
  const receiver = await connectReceiver(port);
  const { code } = expectType(await receiver.next("pairing_code"), "pairing_code");
  const sender = await connectSender(port);
  const wrong = code === "000000" ? "111111" : "000000";

  for (let i = 0; i < 5; i++) {
    sender.send({ type: "pair_request", v: 1, code: wrong });
    const result = expectType(await sender.next("pair_result"), "pair_result");
    assert.equal(result.approved, false);
    assert.equal(result.reason, "bad_code");
  }
  sender.send({ type: "pair_request", v: 1, code: wrong });
  const limited = expectType(await sender.next("pair_result"), "pair_result");
  assert.equal(limited.reason, "rate_limited");

  await sender.close();
  await receiver.close();
});

test("forged session token cannot join", async (t) => {
  const { port } = await startServer(t);
  const receiver = await connectReceiver(port);
  await receiver.next("pairing_code");
  const sender = await connectSender(port);
  sender.send({ type: "join", v: 1, sessionToken: "forged.token" });
  const error = expectType(await sender.next("error"), "error");
  assert.equal(error.code, "bad_token");
  await sender.close();
  await receiver.close();
});

test("manual approval flow sends pair_pending and honors denial", async (t) => {
  const { port } = await startServer(t, true);
  const receiver = await connectReceiver(port);
  const { code } = expectType(await receiver.next("pairing_code"), "pairing_code");
  const sender = await connectSender(port);

  sender.send({ type: "pair_request", v: 1, code });
  const pending = expectType(await receiver.next("pair_pending"), "pair_pending");
  assert.equal(pending.deviceName, "Test Phone");
  receiver.send({ type: "pair_response", requestId: pending.requestId, approve: false });
  const denied = expectType(await sender.next("pair_result"), "pair_result");
  assert.equal(denied.approved, false);
  assert.equal(denied.reason, "denied");

  await sender.close();
  await receiver.close();
});
