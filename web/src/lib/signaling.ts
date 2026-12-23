import type { ClientMessage, ServerMessage } from "@castflow/protocol";

type MessageOf<T extends ServerMessage["type"]> = Extract<ServerMessage, { type: T }>;

export interface SignalingEventMap {
  open: void;
  welcome: MessageOf<"welcome">;
  pairing_code: MessageOf<"pairing_code">;
  pair_pending: MessageOf<"pair_pending">;
  pair_result: MessageOf<"pair_result">;
  trusted_list: MessageOf<"trusted_list">;
  joined: MessageOf<"joined">;
  peer_joined: MessageOf<"peer_joined">;
  peer_left: MessageOf<"peer_left">;
  signal: MessageOf<"signal">;
  control: MessageOf<"control">;
  sender_stats: MessageOf<"sender_stats">;
  stats: MessageOf<"stats">;
  error: MessageOf<"error">;
  closed: { code: number; reason: string };
}

type Handler<K extends keyof SignalingEventMap> = (payload: SignalingEventMap[K]) => void;

/**
 * Typed WebSocket client for the CastFlow signaling protocol.
 * One instance per browser tab; reconnection is the caller's decision.
 */
export class SignalingClient {
  private ws: WebSocket | null = null;
  private readonly handlers = new Map<keyof SignalingEventMap, Set<(payload: never) => void>>();

  constructor(private readonly url: string) {}

  connect(timeoutMs = 8000): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`signaling timeout connecting to ${this.url}`));
      }, timeoutMs);
      ws.onopen = () => {
        clearTimeout(timer);
        this.emit("open", undefined);
        resolve();
      };
      ws.onerror = () => {
        clearTimeout(timer);
        if (ws.readyState !== WebSocket.OPEN) reject(new Error(`cannot reach ${this.url}`));
      };
      ws.onclose = (event) => {
        clearTimeout(timer);
        this.emit("closed", { code: event.code, reason: event.reason });
      };
      ws.onmessage = (event) => {
        let message: ServerMessage;
        try {
          message = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        this.emit(message.type as keyof SignalingEventMap, message as never);
      };
    });
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  on<K extends keyof SignalingEventMap>(event: K, handler: Handler<K>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as (payload: never) => void);
    return () => set?.delete(handler as (payload: never) => void);
  }

  send(message: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  close(): void {
    this.ws?.close(1000, "bye");
    this.ws = null;
  }

  private emit<K extends keyof SignalingEventMap>(event: K, payload: SignalingEventMap[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of set) (handler as Handler<K>)(payload);
  }
}

export function signalingUrl(host?: string, port?: string): string {
  const secure = location.protocol === "https:";
  const scheme = secure ? "wss" : "ws";
  const h = host && host.length > 0 ? host : location.hostname;
  const p = port && port.length > 0 ? port : location.port || "47800";
  return `${scheme}://${h}:${p}/ws`;
}
