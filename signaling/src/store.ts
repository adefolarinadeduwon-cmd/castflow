import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TrustedDevice } from "@castflow/protocol";

export interface PersistedState {
  receiverId: string;
  receiverName: string;
  /** base64url HMAC secret; never leaves the receiver machine. */
  secret: string;
  trustedDevices: TrustedDevice[];
}

/**
 * Small JSON store for receiver identity, the token secret and the trusted
 * device list. `file === null` keeps everything in memory (tests).
 */
export class Store {
  private state: PersistedState;

  constructor(private readonly file: string | null) {
    this.state = this.load();
  }

  get receiverId(): string {
    return this.state.receiverId;
  }

  get receiverName(): string {
    return this.state.receiverName;
  }

  set receiverName(name: string) {
    this.state.receiverName = name;
    this.save();
  }

  get secret(): Buffer {
    return Buffer.from(this.state.secret, "base64url");
  }

  trustedDevices(): TrustedDevice[] {
    return [...this.state.trustedDevices];
  }

  trust(device: Omit<TrustedDevice, "addedAt" | "lastSeenAt">): void {
    const now = Date.now();
    const existing = this.state.trustedDevices.find((d) => d.clientId === device.clientId);
    if (existing) {
      existing.deviceName = device.deviceName;
      existing.platform = device.platform;
      existing.lastSeenAt = now;
    } else {
      this.state.trustedDevices.push({ ...device, addedAt: now, lastSeenAt: now });
    }
    this.save();
  }

  revoke(clientId: string): boolean {
    const before = this.state.trustedDevices.length;
    this.state.trustedDevices = this.state.trustedDevices.filter((d) => d.clientId !== clientId);
    const changed = this.state.trustedDevices.length !== before;
    if (changed) this.save();
    return changed;
  }

  private load(): PersistedState {
    const defaults = (): PersistedState => ({
      receiverId: randomUUID(),
      receiverName: os.hostname(),
      secret: randomBytes(32).toString("base64url"),
      trustedDevices: [],
    });
    if (!this.file) return defaults();
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8")) as Partial<PersistedState>;
      const fallback = defaults();
      return {
        receiverId: typeof raw.receiverId === "string" ? raw.receiverId : fallback.receiverId,
        receiverName: typeof raw.receiverName === "string" ? raw.receiverName : fallback.receiverName,
        secret: typeof raw.secret === "string" ? raw.secret : fallback.secret,
        trustedDevices: Array.isArray(raw.trustedDevices) ? raw.trustedDevices : [],
      };
    } catch {
      const state = defaults();
      this.state = state;
      this.save();
      return state;
    }
  }

  private save(): void {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
}
