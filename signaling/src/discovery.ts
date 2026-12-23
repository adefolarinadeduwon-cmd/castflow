import dgram from "node:dgram";
import os from "node:os";
import { DISCOVERY_PORT, type DiscoveryAdvertise, type DiscoveryMessage } from "@castflow/protocol";

export interface DiscoveryOptions {
  port?: number;
  intervalMs?: number;
  /** Returns the advertisement to broadcast, or null when not accepting. */
  info: () => DiscoveryAdvertise | null;
}

/** IPv4 broadcast address for an interface address + netmask. */
export function broadcastAddress(address: string, netmask: string): string {
  const toInt = (ip: string) =>
    ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
  const addr = toInt(address);
  const mask = toInt(netmask);
  const broadcast = ((addr & mask) | (~mask >>> 0)) >>> 0;
  return [24, 16, 8, 0].map((shift) => (broadcast >>> shift) & 255).join(".");
}

export function localIPv4Addresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) out.push(net.address);
    }
  }
  return out;
}

/**
 * UDP broadcast discovery on the LAN. Senders probe, receivers advertise.
 * This is a convenience layer: QR pairing and manual IP always work without it.
 */
export class DiscoveryService {
  private socket: dgram.Socket | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly port: number;
  private readonly intervalMs: number;
  private readonly info: () => DiscoveryAdvertise | null;

  constructor(options: DiscoveryOptions) {
    this.port = options.port ?? DISCOVERY_PORT;
    this.intervalMs = options.intervalMs ?? 3000;
    this.info = options.info;
  }

  start(): void {
    if (this.socket) return;
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });
    this.socket = socket;
    socket.on("error", () => {
      // Discovery is optional; stay silent and keep the HTTP path working.
      this.stop();
    });
    socket.on("message", (buf, rinfo) => {
      let message: DiscoveryMessage;
      try {
        message = JSON.parse(buf.toString("utf8"));
      } catch {
        return;
      }
      if (message?.cf !== 1) return;
      if (message.type === "probe") this.advertise([rinfo.address]);
      if (message.type === "advertise") {
        // Another receiver on the network: nothing to do here, the UI listens.
      }
    });
    socket.bind(this.port, () => {
      try {
        socket.setBroadcast(true);
      } catch {
        /* some adapters refuse broadcast; discovery just won't work there */
      }
      this.advertise();
      this.timer = setInterval(() => this.advertise(), this.intervalMs);
    });
  }

  private advertise(targets?: string[]): void {
    const socket = this.socket;
    const info = this.info();
    if (!socket || !info) return;
    const payload = Buffer.from(JSON.stringify(info));
    const destinations =
      targets ??
      ["255.255.255.255", ...this.broadcastTargets()];
    for (const target of new Set(destinations)) {
      socket.send(payload, this.port, target, () => {
        /* best effort */
      });
    }
  }

  private broadcastTargets(): string[] {
    const out: string[] = [];
    for (const list of Object.values(os.networkInterfaces())) {
      for (const net of list ?? []) {
        if (net.family === "IPv4" && !net.internal && net.netmask) {
          out.push(broadcastAddress(net.address, net.netmask));
        }
      }
    }
    return out;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        /* already closed */
      }
    }
    this.socket = null;
  }
}
