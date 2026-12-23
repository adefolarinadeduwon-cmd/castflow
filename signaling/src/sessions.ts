import { randomUUID } from "node:crypto";
import type {
  Capabilities,
  PeerInfo,
  Platform,
  Role,
  ServerMessage,
} from "@castflow/protocol";

export type SessionState = "idle" | "pairing" | "active" | "closed";

export interface ClientConnection {
  clientId: string;
  role: Role;
  deviceName: string;
  platform: Platform;
  capabilities?: Capabilities;
  ip: string;
  joined: boolean;
  paired: boolean;
  tokenJti?: string;
  send: (message: ServerMessage) => void;
  close: (code?: number, reason?: string) => void;
}

export interface PairRequest {
  requestId: string;
  clientId: string;
  createdAt: number;
}

export interface JoinResult {
  sessionId: string;
  peers: PeerInfo[];
}

export class SessionError extends Error {
  constructor(
    readonly code: "session_full" | "not_paired" | "peer_gone",
    message: string,
  ) {
    super(message);
  }
}

/**
 * The signaling-side session state machine:
 *
 *   idle ──pair_request──▶ pairing ──approved+join──▶ active
 *     ▲                                                │
 *     └──────────── last sender leaves / stop ◀─────────┘
 *
 * One receiver hosts the session; up to `capacity` senders may join.
 */
export class SessionManager {
  state: SessionState = "idle";
  readonly sessionId = randomUUID();
  private readonly clients = new Map<string, ClientConnection>();
  private readonly pending = new Map<string, PairRequest>();

  constructor(readonly capacity = 3) {}

  addClient(client: ClientConnection): void {
    this.clients.set(client.clientId, client);
  }

  getClient(clientId: string): ClientConnection | undefined {
    return this.clients.get(clientId);
  }

  receiver(): ClientConnection | undefined {
    for (const client of this.clients.values()) {
      if (client.role === "receiver") return client;
    }
    return undefined;
  }

  receivers(): ClientConnection[] {
    return [...this.clients.values()].filter((c) => c.role === "receiver");
  }

  senders(): ClientConnection[] {
    return [...this.clients.values()].filter((c) => c.role === "sender");
  }

  createPairRequest(clientId: string, now = Date.now()): PairRequest {
    for (const [id, req] of this.pending) {
      if (req.clientId === clientId) this.pending.delete(id);
    }
    const request: PairRequest = { requestId: randomUUID(), clientId, createdAt: now };
    this.pending.set(request.requestId, request);
    this.state = "pairing";
    return request;
  }

  takePairRequest(requestId: string, now = Date.now(), maxAgeMs = 60_000): PairRequest | undefined {
    const request = this.pending.get(requestId);
    if (!request) return undefined;
    this.pending.delete(requestId);
    if (now - request.createdAt > maxAgeMs) return undefined;
    return request;
  }

  expirePairRequests(now = Date.now(), maxAgeMs = 60_000): PairRequest[] {
    const expired: PairRequest[] = [];
    for (const [id, req] of this.pending) {
      if (now - req.createdAt > maxAgeMs) {
        this.pending.delete(id);
        expired.push(req);
      }
    }
    return expired;
  }

  markPaired(clientId: string, tokenJti: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    client.paired = true;
    client.tokenJti = tokenJti;
  }

  join(clientId: string): JoinResult {
    const client = this.clients.get(clientId);
    if (!client) throw new SessionError("peer_gone", "unknown client");
    if (!client.paired) throw new SessionError("not_paired", "pair before joining");
    const activeSenders = this.senders().filter((s) => s.joined);
    if (client.role === "sender" && activeSenders.length >= this.capacity) {
      throw new SessionError("session_full", `receiver accepts ${this.capacity} senders`);
    }
    client.joined = true;
    this.state = "active";
    return { sessionId: this.sessionId, peers: this.peerInfos() };
  }

  leave(clientId: string): void {
    const client = this.clients.get(clientId);
    this.clients.delete(clientId);
    if (!client) return;
    if (client.role === "sender" && !this.senders().some((s) => s.joined)) {
      this.state = this.receiver() ? "idle" : "closed";
    }
    if (!this.receiver() && this.senders().length === 0) this.state = "closed";
  }

  peerInfos(): PeerInfo[] {
    return [...this.clients.values()]
      .filter((c) => c.joined)
      .map((c) => ({
        clientId: c.clientId,
        role: c.role,
        deviceName: c.deviceName,
        platform: c.platform,
        capabilities: c.capabilities,
      }));
  }

  /** Everyone in the same active session except `clientId`. */
  peersOf(clientId: string): ClientConnection[] {
    const client = this.clients.get(clientId);
    if (!client?.joined) return [];
    return [...this.clients.values()].filter(
      (c) => c.clientId !== clientId && c.joined,
    );
  }

  stop(): void {
    this.state = "closed";
    this.pending.clear();
    this.clients.clear();
  }
}
