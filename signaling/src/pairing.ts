import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";

export interface PairingConfig {
  /** How long a displayed code stays current before rotating. Default 60 s. */
  codeTtlMs?: number;
  /** Session token lifetime. Default 12 h. */
  tokenTtlMs?: number;
  /** Failed attempts allowed per IP per window. Default 5. */
  maxAttempts?: number;
  attemptWindowMs?: number;
  lockoutMs?: number;
  now?: () => number;
  /** Per-install HMAC secret (32+ bytes). Generated when omitted. */
  secret?: Buffer;
}

interface CodeSlot {
  code: string;
  issuedAt: number;
}

interface AttemptRecord {
  count: number;
  windowStart: number;
  blockedUntil: number;
}

export interface IssuedToken {
  token: string;
  jti: string;
  expiresAt: number;
}

export interface TokenPayload {
  sid: string;
  cid: string;
  jti: string;
  iat: number;
  exp: number;
}

const b64url = (input: Buffer | string): string =>
  Buffer.from(input).toString("base64url");

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Owns the rotating 6-digit pairing code, per-IP brute-force protection and
 * short-lived HMAC session tokens. No state leaves this process.
 */
export class PairingManager {
  readonly codeTtlMs: number;
  readonly tokenTtlMs: number;
  readonly maxAttempts: number;
  readonly attemptWindowMs: number;
  readonly lockoutMs: number;
  private readonly now: () => number;
  private readonly secret: Buffer;
  private current: CodeSlot | null = null;
  private previous: CodeSlot | null = null;
  private readonly attempts = new Map<string, AttemptRecord>();
  private readonly revoked = new Set<string>();

  constructor(config: PairingConfig = {}) {
    this.codeTtlMs = config.codeTtlMs ?? 60_000;
    this.tokenTtlMs = config.tokenTtlMs ?? 12 * 60 * 60 * 1000;
    this.maxAttempts = config.maxAttempts ?? 5;
    this.attemptWindowMs = config.attemptWindowMs ?? 60_000;
    this.lockoutMs = config.lockoutMs ?? 30_000;
    this.now = config.now ?? (() => Date.now());
    this.secret = config.secret ?? randomBytes(32);
  }

  /** Current displayed code and when it will rotate. */
  getCode(): { code: string; expiresAt: number } {
    const now = this.now();
    this.rotateIfNeeded(now);
    const slot = this.current!;
    return { code: slot.code, expiresAt: slot.issuedAt + this.codeTtlMs };
  }

  /** True when `code` matches the current code or the one in its grace period. */
  validateCode(code: string): boolean {
    const now = this.now();
    this.rotateIfNeeded(now);
    const normalized = code.replace(/\D/g, "");
    if (!/^\d{6}$/.test(normalized)) return false;
    if (this.current && safeEqual(normalized, this.current.code)) return true;
    // The previous code keeps working for one extra period so a code that
    // rotates mid-typing still pairs.
    if (
      this.previous &&
      now < this.previous.issuedAt + this.codeTtlMs * 2 &&
      safeEqual(normalized, this.previous.code)
    ) {
      return true;
    }
    return false;
  }

  /** Invalidate a code immediately after a successful pairing. */
  consume(): void {
    this.current = { code: this.freshCode(), issuedAt: this.now() };
    this.previous = null;
  }

  /** Per-IP gate. Returns false while the IP is locked out. */
  checkRateLimit(ip: string): boolean {
    const now = this.now();
    const record = this.attempts.get(ip);
    if (!record) return true;
    if (record.blockedUntil > now) return false;
    if (now - record.windowStart > this.attemptWindowMs) {
      this.attempts.delete(ip);
      return true;
    }
    return record.count < this.maxAttempts;
  }

  recordFailedAttempt(ip: string): void {
    const now = this.now();
    const record = this.attempts.get(ip);
    if (!record || now - record.windowStart > this.attemptWindowMs) {
      this.attempts.set(ip, { count: 1, windowStart: now, blockedUntil: 0 });
      return;
    }
    record.count += 1;
    if (record.count >= this.maxAttempts) {
      record.blockedUntil = now + this.lockoutMs;
      record.count = 0;
      record.windowStart = now;
    }
  }

  recordSuccess(ip: string): void {
    this.attempts.delete(ip);
  }

  issueToken(sessionId: string, clientId: string): IssuedToken {
    const now = this.now();
    const payload: TokenPayload = {
      sid: sessionId,
      cid: clientId,
      jti: randomUUID(),
      iat: now,
      exp: now + this.tokenTtlMs,
    };
    const body = b64url(JSON.stringify(payload));
    const sig = this.sign(body);
    return { token: `${body}.${sig}`, jti: payload.jti, expiresAt: payload.exp };
  }

  verifyToken(token: string): TokenPayload | null {
    const dot = token.indexOf(".");
    if (dot <= 0) return null;
    const body = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!safeEqual(sig, this.sign(body))) return null;
    let payload: TokenPayload;
    try {
      payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    } catch {
      return null;
    }
    if (
      typeof payload.cid !== "string" ||
      typeof payload.sid !== "string" ||
      typeof payload.jti !== "string" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }
    if (payload.exp <= this.now()) return null;
    if (this.revoked.has(payload.jti)) return null;
    return payload;
  }

  revokeToken(jti: string): void {
    this.revoked.add(jti);
  }

  private rotateIfNeeded(now: number): void {
    if (!this.current) {
      this.current = { code: this.freshCode(), issuedAt: now };
      return;
    }
    while (now >= this.current.issuedAt + this.codeTtlMs) {
      this.previous = this.current;
      this.current = {
        code: this.freshCode(),
        issuedAt: this.current.issuedAt + this.codeTtlMs,
      };
    }
    if (this.previous && now >= this.previous.issuedAt + this.codeTtlMs * 2) {
      this.previous = null;
    }
  }

  private freshCode(): string {
    // crypto.randomInt is uniform, unlike Math.random.
    return String(randomInt(0, 1_000_000)).padStart(6, "0");
  }

  private sign(body: string): string {
    return createHmac("sha256", this.secret).update(body).digest("base64url");
  }
}
