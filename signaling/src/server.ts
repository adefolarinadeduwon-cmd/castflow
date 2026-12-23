import fs from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import type { RawData } from "ws";
import { WebSocket, WebSocketServer } from "ws";
import {
  DEFAULT_HTTP_PORT,
  PROTOCOL_VERSION,
  type Capabilities,
  type ClientMessage,
  type DiscoveryAdvertise,
  type ErrorCode,
  type Platform,
  type Role,
  type ServerMessage,
  type SignalKind,
} from "@castflow/protocol";
import { DiscoveryService, localIPv4Addresses } from "./discovery.js";
import { PairingManager } from "./pairing.js";
import { SessionError, SessionManager, type ClientConnection } from "./sessions.js";
import { Store } from "./store.js";

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface CastFlowServerOptions {
  port?: number;
  host?: string;
  /** Directory where receiver identity/secret live. null = in-memory. */
  dataDir?: string | null;
  /** Built web receiver to serve statically, if present. */
  webDir?: string | null;
  /** Ask the receiver human before accepting a valid code. Default false. */
  requireApproval?: boolean;
  discovery?: boolean;
  advertiseHost?: string;
  logger?: Logger;
  now?: () => number;
}

interface Connection {
  ws: WebSocket;
  client: ClientConnection | null;
  ip: string;
  helloTimeout?: ReturnType<typeof setTimeout>;
}

const PLATFORMS = new Set<Platform>(["android", "ios", "windows", "macos", "linux", "web", "unknown"]);
const ROLES = new Set<Role>(["sender", "receiver"]);
const SIGNAL_KINDS = new Set<SignalKind>(["offer", "answer", "ice"]);
const SERVER_VERSION = "0.1.0";
const MAX_SDP = 200_000;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function platformOf(): Platform {
  switch (process.platform) {
    case "win32":
      return "windows";
    case "darwin":
      return "macos";
    case "linux":
      return "linux";
    default:
      return "unknown";
  }
}

function parseMessage(raw: RawData): ClientMessage | null {
  let text: string;
  if (Buffer.isBuffer(raw)) text = raw.toString("utf8");
  else if (Array.isArray(raw)) text = Buffer.concat(raw).toString("utf8");
  else text = Buffer.from(raw).toString("utf8");
  if (text.length > 262_144) return null;
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || typeof value.type !== "string") return null;
    return value as ClientMessage;
  } catch {
    return null;
  }
}

function str(value: unknown, max = 200): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
}

function sanitizeCapabilities(value: unknown): Capabilities | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const codecs = Array.isArray(v.codecs)
    ? v.codecs.filter((c): c is Capabilities["codecs"][number] => typeof c === "string")
    : [];
  const num = (n: unknown, fallback: number) =>
    typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
  return {
    codecs,
    maxWidth: num(v.maxWidth, 1920),
    maxHeight: num(v.maxHeight, 1080),
    maxFps: num(v.maxFps, 60),
    audio: v.audio === true,
    hardwareEncode: v.hardwareEncode === true,
  };
}

type ResolvedOptions = CastFlowServerOptions & {
  port: number;
  host: string;
  requireApproval: boolean;
  discovery: boolean;
};

export class CastFlowServer {
  private readonly options: ResolvedOptions;
  private readonly logger: Logger;
  private readonly store: Store;
  private readonly pairing: PairingManager;
  private readonly session = new SessionManager(3);
  private readonly connections = new Set<Connection>();
  private readonly tokenByClient = new Map<string, string>();
  private httpServer: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private discovery: DiscoveryService | null = null;
  private codeTimer: ReturnType<typeof setInterval> | null = null;
  private lastPushedCode = "";
  private actualPort = 0;

  constructor(options: CastFlowServerOptions = {}) {
    this.options = {
      ...options,
      port: options.port ?? DEFAULT_HTTP_PORT,
      host: options.host ?? "0.0.0.0",
      requireApproval: options.requireApproval ?? false,
      discovery: options.discovery ?? true,
    };
    this.logger = options.logger ?? {
      info: (m) => console.log(`[castflow] ${m}`),
      warn: (m) => console.warn(`[castflow] ${m}`),
      error: (m) => console.error(`[castflow] ${m}`),
    };
    this.store = new Store(options.dataDir ? path.join(options.dataDir, "receiver.json") : null);
    this.pairing = new PairingManager({ secret: this.store.secret, now: options.now });
  }

  get port(): number {
    return this.actualPort;
  }

  get receiverId(): string {
    return this.store.receiverId;
  }

  get receiverName(): string {
    return this.store.receiverName;
  }

  async start(): Promise<{ port: number }> {
    if (this.httpServer) return { port: this.actualPort };
    const server = http.createServer((req, res) => this.handleHttp(req, res));
    const wss = new WebSocketServer({ noServer: true, maxPayload: 262_144 });
    this.wss = wss;
    this.httpServer = server;

    server.on("upgrade", (req, socket, head) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname !== "/ws") {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        this.handleConnection(ws, req);
      });
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(this.options.port, this.options.host, () => resolve());
    });
    const address = server.address();
    this.actualPort = typeof address === "object" && address ? address.port : this.options.port;

    if (this.options.discovery) {
      this.discovery = new DiscoveryService({ info: () => this.discoveryInfo() });
      this.discovery.start();
    }

    this.codeTimer = setInterval(() => {
      this.pushPairingCode();
      this.expirePairRequests();
    }, 1000);
    this.logger.info(`listening on http://${this.options.host}:${this.actualPort} (ws /ws)`);
    return { port: this.actualPort };
  }

  async stop(): Promise<void> {
    if (this.codeTimer) clearInterval(this.codeTimer);
    this.codeTimer = null;
    this.discovery?.stop();
    this.discovery = null;
    for (const conn of this.connections) {
      conn.ws.close(4009, "receiver shutting down");
    }
    this.connections.clear();
    this.session.stop();
    this.wss?.close();
    this.wss = null;
    const server = this.httpServer;
    this.httpServer = null;
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  /* ------------------------------------------------------------------ */

  private discoveryInfo(): DiscoveryAdvertise | null {
    if (!this.actualPort) return null;
    return {
      cf: PROTOCOL_VERSION,
      type: "advertise",
      id: this.store.receiverId,
      name: this.store.receiverName,
      platform: platformOf(),
      port: this.actualPort,
      secure: false,
      pairing: !!this.session.receiver(),
    };
  }

  private lanHost(): string {
    return this.options.advertiseHost ?? localIPv4Addresses()[0] ?? "127.0.0.1";
  }

  private pairingUrls(): { webUrl: string; nativeUrl: string } {
    const { code } = this.pairing.getCode();
    const host = this.lanHost();
    return {
      webUrl: `http://${host}:${this.actualPort}/#/pair?code=${code}&host=${host}&port=${this.actualPort}`,
      nativeUrl: `castflow://pair?host=${host}&port=${this.actualPort}&code=${code}`,
    };
  }

  private expirePairRequests(): void {
    for (const request of this.session.expirePairRequests()) {
      this.session
        .getClient(request.clientId)
        ?.send({ type: "pair_result", approved: false, reason: "expired" });
    }
  }

  private pushPairingCode(): void {
    const current = this.pairing.getCode();
    if (current.code === this.lastPushedCode) return;
    this.lastPushedCode = current.code;
    const urls = this.pairingUrls();
    const message: ServerMessage = {
      type: "pairing_code",
      code: current.code,
      expiresAt: current.expiresAt,
      ...urls,
    };
    for (const receiver of this.session.receivers()) receiver.send(message);
  }

  /* ---------------------------- HTTP ---------------------------- */

  private handleHttp(req: IncomingMessage, res: ServerResponse): void {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/healthz") {
      this.json(res, 200, { ok: true, version: SERVER_VERSION, session: this.session.state });
      return;
    }
    if (url.pathname === "/api/info") {
      const code = this.pairing.getCode();
      this.json(res, 200, {
        name: this.store.receiverName,
        id: this.store.receiverId,
        version: SERVER_VERSION,
        platform: platformOf(),
        pairing: { code: code.code, expiresAt: code.expiresAt, ...this.pairingUrls() },
        session: this.session.state,
      });
      return;
    }
    this.serveStatic(url.pathname, res);
  }

  private json(res: ServerResponse, status: number, body: unknown): void {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    res.end(payload);
  }

  private serveStatic(pathname: string, res: ServerResponse): void {
    const webDir = this.options.webDir;
    if (!webDir || !fs.existsSync(webDir)) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("CastFlow receiver UI not built. Run `npm run build -w web`.");
      return;
    }
    const root = path.resolve(webDir);
    let candidate = path.resolve(root, "." + decodeURIComponent(pathname));
    if (!candidate.startsWith(root + path.sep) && candidate !== root) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
      // SPA fallback.
      candidate = path.join(root, "index.html");
      if (!fs.existsSync(candidate)) {
        res.writeHead(404);
        res.end();
        return;
      }
    }
    const ext = path.extname(candidate).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=3600",
    });
    fs.createReadStream(candidate).pipe(res);
  }

  /* --------------------------- WebSocket --------------------------- */

  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    const ip = (req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    const conn: Connection = { ws, client: null, ip };
    this.connections.add(conn);
    conn.helloTimeout = setTimeout(() => {
      if (!conn.client) ws.close(4003, "hello timeout");
    }, 10_000);

    ws.on("message", (raw) => {
      const message = parseMessage(raw);
      if (!message) {
        this.sendTo(conn, { type: "error", code: "bad_message", message: "invalid JSON message" });
        return;
      }
      try {
        this.handleMessage(conn, message);
      } catch (error) {
        this.logger.error(`message ${message.type} failed: ${(error as Error).message}`);
        this.sendTo(conn, { type: "error", code: "bad_message", message: "could not process message" });
      }
    });

    ws.on("close", () => {
      if (conn.helloTimeout) clearTimeout(conn.helloTimeout);
      this.connections.delete(conn);
      const client = conn.client;
      if (!client) return;
      // A reconnect may already have replaced this client id; only the
      // current connection may tear the session entry down.
      if (this.session.getClient(client.clientId) !== client) return;
      const peers = this.session.peersOf(client.clientId);
      this.session.leave(client.clientId);
      for (const peer of peers) {
        peer.send({ type: "peer_left", clientId: client.clientId });
      }
    });

    ws.on("error", () => {
      /* close handler cleans up */
    });
  }

  private handleMessage(conn: Connection, message: ClientMessage): void {
    if (message.type === "hello") {
      this.handleHello(conn, message);
      return;
    }
    const client = conn.client;
    if (!client) {
      this.sendTo(conn, { type: "error", code: "protocol_mismatch", message: "send hello first" });
      return;
    }
    switch (message.type) {
      case "pair_request":
        this.handlePairRequest(client, message.code);
        break;
      case "pair_response":
        this.handlePairResponse(client, message.requestId, message.approve, message.remember === true);
        break;
      case "join":
        this.handleJoin(client, message.sessionToken);
        break;
      case "signal":
        this.handleSignal(client, message);
        break;
      case "control": {
        if (!this.session.peersOf(client.clientId).length) {
          this.sendError(client, "peer_gone", "no peer in session");
          return;
        }
        const allowed = new Set(["pause", "resume", "rotate", "stop", "set_profile", "request_keyframe"]);
        if (!allowed.has(message.action)) {
          this.sendError(client, "bad_message", "unknown control action");
          return;
        }
        for (const peer of this.session.peersOf(client.clientId)) {
          peer.send({ type: "control", action: message.action, value: message.value });
        }
        break;
      }
      case "sender_stats": {
        if (client.role !== "sender") return;
        for (const receiver of this.session.receivers()) {
          if (!receiver.joined) continue;
          receiver.send({
            type: "sender_stats",
            captureFps: Number(message.captureFps) || 0,
            encodeFps: Number(message.encodeFps) || 0,
            bitrateKbps: Number(message.bitrateKbps) || 0,
            width: Number(message.width) || 0,
            height: Number(message.height) || 0,
            profile: message.profile,
            encoderQueueMs: typeof message.encoderQueueMs === "number" ? message.encoderQueueMs : undefined,
            qualityLimitation: typeof message.qualityLimitation === "string" ? message.qualityLimitation.slice(0, 80) : undefined,
          });
        }
        break;
      }
      case "stats": {
        if (client.role !== "receiver") return;
        for (const sender of this.session.senders()) {
          if (sender.joined) {
            sender.send({
              type: "stats",
              fpsDisplayed: Number(message.fpsDisplayed) || 0,
              fpsDecoded: Number(message.fpsDecoded) || 0,
              bitrateKbps: Number(message.bitrateKbps) || 0,
              lossPct: Number(message.lossPct) || 0,
              jitterMs: Number(message.jitterMs) || 0,
              rttMs: Number(message.rttMs) || 0,
              width: Number(message.width) || 0,
              height: Number(message.height) || 0,
            });
          }
        }
        break;
      }
      case "trusted_list_request": {
        if (client.role !== "receiver") return;
        client.send({ type: "trusted_list", devices: this.store.trustedDevices() });
        break;
      }
      case "trusted_revoke": {
        if (client.role !== "receiver") return;
        const jti = this.tokenByClient.get(message.clientId);
        if (jti) this.pairing.revokeToken(jti);
        this.tokenByClient.delete(message.clientId);
        this.store.revoke(message.clientId);
        client.send({ type: "trusted_list", devices: this.store.trustedDevices() });
        break;
      }
      case "ping":
        this.sendTo(conn, { type: "pong", t: message.t });
        break;
      case "bye":
        conn.ws.close(1000, "bye");
        break;
      default:
        this.sendTo(conn, { type: "error", code: "bad_message", message: `unexpected ${(message as { type: string }).type}` });
    }
  }

  private handleHello(conn: Connection, message: Extract<ClientMessage, { type: "hello" }>): void {
    if (conn.client) {
      this.sendTo(conn, { type: "error", code: "protocol_mismatch", message: "hello already sent" });
      return;
    }
    const clientId = str(message.clientId, 100);
    const deviceName = str(message.deviceName, 100) ?? "Unknown device";
    const platform = PLATFORMS.has(message.platform) ? message.platform : "unknown";
    const role = ROLES.has(message.role) ? message.role : null;
    if (!clientId || !role) {
      this.sendTo(conn, { type: "error", code: "bad_message", message: "hello needs clientId and role" });
      conn.ws.close(4003, "bad hello");
      return;
    }
    if (message.v !== PROTOCOL_VERSION) {
      this.sendTo(conn, { type: "error", code: "protocol_mismatch", message: "protocol version 1 required" });
      conn.ws.close(4003, "protocol mismatch");
      return;
    }
    if (role === "receiver" && this.session.receivers().some((r) => r.clientId !== clientId)) {
      this.sendTo(conn, { type: "error", code: "session_full", message: "a receiver is already connected" });
      conn.ws.close(4003, "receiver exists");
      return;
    }
    // Replace a stale connection with the same client id (reconnect).
    for (const other of this.connections) {
      if (other.client?.clientId === clientId && other.ws !== conn.ws) {
        other.ws.close(4000, "replaced by reconnect");
      }
    }
    if (conn.helloTimeout) clearTimeout(conn.helloTimeout);

    const client: ClientConnection = {
      clientId,
      role,
      deviceName,
      platform,
      capabilities: sanitizeCapabilities(message.capabilities),
      ip: conn.ip,
      // The receiver hosts the session, so it is a member from the start.
      joined: role === "receiver",
      paired: role === "receiver",
      send: (msg) => this.sendTo(conn, msg),
      close: (code, reason) => conn.ws.close(code, reason),
    };
    conn.client = client;
    this.session.addClient(client);

    this.sendTo(conn, {
      type: "welcome",
      v: PROTOCOL_VERSION,
      serverVersion: SERVER_VERSION,
      clientId,
      iceServers: [],
      receiver: {
        id: this.store.receiverId,
        name: this.store.receiverName,
        platform: platformOf(),
      },
    });
    this.logger.info(`${role} connected: ${deviceName} (${clientId.slice(0, 8)}) from ${conn.ip}`);
    if (role === "receiver") {
      this.lastPushedCode = "";
      this.pushPairingCode();
    }
  }

  private handlePairRequest(client: ClientConnection, code: unknown): void {
    if (client.role !== "sender") return;
    if (!this.pairing.checkRateLimit(client.ip)) {
      client.send({ type: "pair_result", approved: false, reason: "rate_limited" });
      return;
    }
    if (!this.session.receiver()) {
      client.send({ type: "pair_result", approved: false, reason: "denied" });
      return;
    }
    if (typeof code !== "string" || !this.pairing.validateCode(code)) {
      this.pairing.recordFailedAttempt(client.ip);
      client.send({ type: "pair_result", approved: false, reason: "bad_code" });
      return;
    }
    this.pairing.recordSuccess(client.ip);
    // One-time code: consume it as soon as it is accepted, before approval.
    this.pairing.consume();
    this.pushPairingCode();
    if (this.options.requireApproval) {
      const request = this.session.createPairRequest(client.clientId);
      for (const receiver of this.session.receivers()) {
        receiver.send({
          type: "pair_pending",
          requestId: request.requestId,
          deviceName: client.deviceName,
          platform: client.platform,
        });
      }
      return;
    }
    this.completePairing(client);
  }

  private handlePairResponse(
    receiver: ClientConnection,
    requestId: unknown,
    approve: unknown,
    remember: boolean,
  ): void {
    if (receiver.role !== "receiver" || typeof requestId !== "string") return;
    const request = this.session.takePairRequest(requestId);
    if (!request) return;
    const sender = this.session.getClient(request.clientId);
    if (!sender) {
      this.sendError(receiver, "peer_gone", "the requesting device disconnected");
      return;
    }
    if (approve === true) {
      if (remember) {
        this.store.trust({
          clientId: sender.clientId,
          deviceName: sender.deviceName,
          platform: sender.platform,
        });
      }
      this.completePairing(sender);
    } else {
      sender.send({ type: "pair_result", approved: false, reason: "denied" });
    }
  }

  private completePairing(sender: ClientConnection): void {
    const issued = this.pairing.issueToken(this.session.sessionId, sender.clientId);
    this.session.markPaired(sender.clientId, issued.jti);
    this.tokenByClient.set(sender.clientId, issued.jti);
    sender.send({
      type: "pair_result",
      approved: true,
      sessionToken: issued.token,
      expiresAt: issued.expiresAt,
    });
    this.logger.info(`paired: ${sender.deviceName}`);
  }

  private handleJoin(client: ClientConnection, token: unknown): void {
    if (typeof token !== "string") {
      this.sendError(client, "bad_token", "missing session token");
      return;
    }
    const payload = this.pairing.verifyToken(token);
    if (!payload || payload.cid !== client.clientId || payload.sid !== this.session.sessionId) {
      this.sendError(client, "bad_token", "token invalid, expired or revoked");
      return;
    }
    try {
      const result = this.session.join(client.clientId);
      client.send({
        type: "joined",
        sessionId: result.sessionId,
        peers: result.peers.filter((p) => p.clientId !== client.clientId),
      });
      for (const peer of this.session.peersOf(client.clientId)) {
        peer.send({
          type: "peer_joined",
          peer: {
            clientId: client.clientId,
            role: client.role,
            deviceName: client.deviceName,
            platform: client.platform,
            capabilities: client.capabilities,
          },
        });
      }
    } catch (error) {
      if (error instanceof SessionError) this.sendError(client, error.code, error.message);
      else throw error;
    }
  }

  private handleSignal(
    client: ClientConnection,
    message: Extract<ClientMessage, { type: "signal" }>,
  ): void {
    if (!SIGNAL_KINDS.has(message.kind)) return;
    const payload = message.payload ?? {};
    if (payload.sdp !== undefined && (typeof payload.sdp !== "string" || payload.sdp.length > MAX_SDP)) {
      this.sendError(client, "bad_message", "invalid SDP payload");
      return;
    }
    if (payload.candidate !== undefined && (typeof payload.candidate !== "string" || payload.candidate.length > 8192)) {
      this.sendError(client, "bad_message", "invalid ICE candidate");
      return;
    }
    const targets = message.to
      ? this.session.peersOf(client.clientId).filter((p) => p.clientId === message.to)
      : this.session.peersOf(client.clientId);
    if (!targets.length) {
      this.sendError(client, "peer_gone", "no such peer in session");
      return;
    }
    for (const target of targets) {
      target.send({
        type: "signal",
        from: client.clientId,
        kind: message.kind,
        payload,
      });
    }
  }

  private sendTo(conn: Connection, message: ServerMessage): void {
    if (conn.ws.readyState === WebSocket.OPEN) conn.ws.send(JSON.stringify(message));
  }

  private sendError(client: ClientConnection, code: ErrorCode, message: string): void {
    client.send({ type: "error", code, message });
  }
}
