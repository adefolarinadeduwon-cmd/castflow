import { WebSocketServer } from "ws";
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { interfaces, gateway, selfSigned } from "./network.mjs";
import { trusted } from "./trusted.mjs";
import { X509Certificate } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Bonjour } from "bonjour-service";
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const args = process.argv.slice(2);
function flag(name) {
  if (!args.includes(name)) return;
  const value = args[args.indexOf(name) + 1];
  if (!value || value.startsWith("--")) throw Error("Missing " + name);
  return value;
}
const CERT = flag("--cert") || process.env.CERT,
  KEY = flag("--key") || process.env.KEY;
if (!!CERT !== !!KEY) throw Error("Supply both --cert and --key");
const tls = CERT
  ? { cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }
  : args.includes("--https")
    ? selfSigned(interfaces())
    : null;
const {
  PORT = 4173,
  HOST = tls ? "::" : "127.0.0.1",
  PUBLIC_URL,
} = process.env;
export const startUrl =
  PUBLIC_URL ||
  (tls ? "https" : "http") +
    "://" +
    (HOST === "::" || HOST === "0.0.0.0"
      ? "127.0.0.1"
      : HOST.includes(":")
        ? "[" + HOST + "]"
        : HOST) +
    ":" +
    PORT;
export const leaf = tls && new X509Certificate(tls.cert);
let router;
if (tls && !PUBLIC_URL) {
  console.log("Receiver certificate SHA-256", leaf.fingerprint256);
  gateway((x) => (router = x));
  setInterval(() => gateway((x) => (router = x)), 30000).unref();
}
const handler = (req, res) => {
  const pathname = req.url.split("?")[0];
  if (pathname === "/network.json") {
    const local =
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      ) && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host);
    // LAN clients need the same adapter list (for their QR/origin), not just
    // localhost. Only the default gateway is restricted to local callers.
    const rows = !PUBLIC_URL
      ? interfaces().map((x) => ({
          ...x,
          allowed: !!(
            x.allowed &&
            leaf?.checkIP(x.ip) &&
            ["::", "0.0.0.0", x.ip].includes(HOST) &&
            !(HOST === "0.0.0.0" && x.ip.includes(":"))
          ),
        }))
      : [];
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    return res.end(
      JSON.stringify({
        rows,
        gateway: local ? router : undefined,
        secure: !!tls,
        port: PORT,
        publicUrl: PUBLIC_URL,
        local,
      }),
    );
  }
  const f = pathname === "/" ? "index.html" : pathname.slice(1);
  if (
    !/^(assets\/[\w.-]+|index.html|sw.js|icon.svg|app.webmanifest)$/.test(f) ||
    !fs.existsSync(path.join(DIST, f))
  ) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    {
      html: "text/html",
      js: "text/javascript",
      css: "text/css",
      svg: "image/svg+xml",
      webmanifest: "application/manifest+json",
      woff2: "font/woff2",
    }[f.split(".").pop()] || "application/octet-stream",
  );
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  fs.createReadStream(path.join(DIST, f)).pipe(res);
};
export const server = tls
  ? https.createServer(tls, handler)
  : http.createServer(handler);
if (args.includes("--mdns") && tls && !PUBLIC_URL) {
  server.on("listening", () => {
    const bonjour = new Bonjour({}, (e) =>
      console.warn("Discovery unavailable", e.message),
    );
    const ad = bonjour.publish({
      name: "CastFlow",
      type: "castflow",
      port: +PORT,
      txt: { tls: "1" },
    });
    ad.on("error", () => console.warn("Discovery unavailable"));
    server.on("close", () => bonjour.destroy());
  });
}
const tickets = new Map();
const rooms = new Map();
// Per-IP exponential backoff for pairing guesses (memory-bounded).
const attempts = new Map();
function checkPairLimit(ip) {
  const now = Date.now();
  const state = attempts.get(ip);
  if (!state) return { ok: true, wait: 0 };
  if (state.blockedUntil > now)
    return { ok: false, wait: Math.ceil((state.blockedUntil - now) / 1000) };
  if (now - state.windowStart > 120000) {
    attempts.delete(ip);
    return { ok: true, wait: 0 };
  }
  return { ok: state.count < 10, wait: 0 };
}
function recordFail(ip) {
  if (attempts.size > 5000) attempts.clear();
  const now = Date.now();
  const state = attempts.get(ip);
  if (!state || now - state.windowStart > 120000) {
    attempts.set(ip, { count: 1, windowStart: now, blockedUntil: 0, step: 0 });
    return;
  }
  state.count += 1;
  if (state.count >= 10) {
    const delay = Math.min(300000, 5000 * 2 ** state.step++);
    state.blockedUntil = now + delay;
    state.count = 0;
    state.windowStart = now;
  }
}
const wss = new WebSocketServer({ server, maxPayload: 4194304 });
setInterval(() => {
  for (const s of wss.clients) {
    if (s.dead) s.terminate();
    else {
      s.dead = true;
      s.ping();
    }
  }
}, 30000).unref();
wss.on("connection", (s, r) => {
  const ip = r.socket.remoteAddress,
    origin = r.headers.origin;
  // Cross-origin WebSocket hijacking guard. Accept the request's own host
  // (covers LAN IP, localhost and reverse-proxy hosts) plus an explicitly
  // configured PUBLIC_URL; reject everything else.
  const selfOrigin = (tls ? "https" : "http") + "://" + r.headers.host;
  const allowed = new Set([selfOrigin]);
  if (PUBLIC_URL) allowed.add(PUBLIC_URL.replace(/\/$/, ""));
  const port = ":" + (process.env.PORT || "4173");
  if (r.headers.host?.endsWith(port)) {
    const host = r.headers.host.slice(0, -port.length);
    if (/^(\d{1,3}\.){3}\d{1,3}$|^\[[\da-f:]+\]$|^localhost$/i.test(host)) {
      allowed.add((tls ? "https" : "http") + "://" + host + port);
    }
  }
  if (origin && !allowed.has(origin)) return s.close();
  s.on("pong", () => (s.dead = false));
  s.tell = (data) => s.send(JSON.stringify(data));
  function clear() {
    clearTimeout(s.timer);
    if (rooms.get(s.code) === s) rooms.delete(s.code);
  }
  function register() {
    clear();
    do {
      s.code = String(randomInt(100000, 1000000));
    } while (rooms.has(s.code));
    rooms.set(s.code, s);
    s.tell({ type: "code", code: s.code, url: PUBLIC_URL });
    s.timer = setTimeout(register, 120000);
  }
  function finish() {
    for (const client of [s, s.other])
      if (client) {
        clearTimeout(client.expiry);
        tickets.delete(client.token);
        client.token = null;
        if (client.readyState === 1) client.close(1000);
      }
  }
  s.on("close", (code) => {
    clear();
    if (code === 1006 && s.token && s.other) {
      s.expiry = setTimeout(finish, 24000);
      if (s.other.readyState === 1) s.other.tell({ type: "recovering" });
    } else finish();
  });
  s.on("message", (raw, binary) => {
    if (binary) {
      const peer = s.other;
      if (
        s.bridge &&
        peer &&
        peer.readyState === 1 &&
        peer.bufferedAmount < 8388608
      ) {
        try {
          peer.send(raw);
        } catch {
          s.close(1011, "bridge reader closed");
        }
      } else if (peer?.bufferedAmount >= 8388608) {
        // Brief backpressure: drop the chunk rather than killing the session.
        // MediaSource recovers on the next keyframe.
      } else {
        s.close(1011, "bridge not ready");
      }
      return;
    }
    if (raw.length > 65536) return s.close();
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return s.close();
    }
    const t = m?.type;
    if (t === "restore" && !s.other && !s.receiver) {
      const old = tickets.get(m.token);
      if (!old || old.readyState !== 3) return s.close(1000);
      clearTimeout(old.expiry);
      tickets.delete(m.token);
      s.other = old.other;
      s.other.other = s;
      s.receiver = old.receiver;
      s.ok = true;
      s.token = randomUUID();
      tickets.set(s.token, s);
      s.tell({ type: "ticket", token: s.token });
      if (s.other.readyState === 1) {
        s.other.bridge = false;
        s.other.tell({ type: "restored" });
        s.tell({ type: "restored" });
      }
      return;
    }
    if (t === "register" && !s.other) {
      s.browser = m.browser === true;
      s.receiver = true;
      register();
      return;
    }
    if (t === "join" && !s.receiver && !s.other) {
      const a = rooms.get(m.code);
      if (!a) {
        // Only wrong codes are rate-limited. A valid rotating code is proof
        // of authorization and must never be blocked by earlier failures
        // from the same IP (e.g. other tabs or apps on the same machine).
        const limit = checkPairLimit(ip);
        if (!limit.ok) {
          s.tell({ type: "invalid", retryIn: limit.wait });
          return s.close();
        }
        recordFail(ip);
        s.tell({ type: "invalid" });
        return s.close();
      }
      attempts.delete(ip);
      s.browser = m.browser === true;
      s.name = String(m.name || "Device").slice(0, 40);
      s.device = String(m.deviceId || "").slice(0, 128);
      s.trusted = trusted.has(s.device);
      rooms.delete(m.code);
      clearTimeout(a.timer);
      a.other = s;
      s.other = a;
      a.timer = setTimeout(() => s.close(), 30000);
      a.tell({
        type: "request",
        name: s.name,
        trusted: s.trusted,
      });
      return;
    }
    if (t === "trusted-list" && s.receiver) {
      s.tell({ type: "trusted", devices: trusted.list() });
      return;
    }
    if (t === "trusted-remove" && s.receiver) {
      s.tell({ type: "trusted", devices: trusted.remove(String(m.id || "")) });
      return;
    }
    if (!s.other) return;
    if (t === "accept" && s.receiver && !s.ok) {
      clear();
      s.ok = s.other.ok = true;
      if (s.other.device) {
        s.tell({
          type: "trusted",
          devices:
            m.remember === true
              ? trusted.add(s.other.device, s.other.name)
              : trusted.list(),
        });
      }
      if (s.browser && s.other.browser)
        for (const client of [s, s.other]) {
          client.token = randomUUID();
          tickets.set(client.token, client);
          client.tell({ type: "ticket", token: client.token });
        }
      s.other.tell({ type: t, profile: m.profile });
      return;
    }
    if (t === "bridge" && s.ok && !s.receiver && !s.bridge) {
      s.bridge = true;
      s.other.tell({ type: t, audio: !!m.audio });
      return;
    }
    if (
      s.ok &&
      (s.receiver
        ? ["answer", "ice"]
        : ["offer", "ice", "pause", "resume", "stats"]
      ).includes(t)
    )
      s.other.tell(m);
  });
});
server.listen(+PORT, HOST, () =>
  console.log("CastFlow listening on", HOST, PORT),
);
