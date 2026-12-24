import fs from "node:fs";
import path from "node:path";

const MAX_FAILURES = 2;

/** Pure decision: after N consecutive bad starts, use the safe profile. */
export function shouldUseSafeMode(failures) {
  return (Number(failures) || 0) >= MAX_FAILURES;
}

/** Append a redacted, bounded startup log line. Never writes codes or tokens. */
export function logLine(file, message) {
  const clean = String(message).replace(/\d{6}|[A-Za-z0-9_-]{24,}/g, "<redacted>");
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.appendFileSync(file, `[${new Date().toISOString()}] ${clean}\n`, { mode: 0o600 });
  try {
    const text = fs.readFileSync(file, "utf8");
    if (text.length > 256 * 1024)
      fs.writeFileSync(file, text.slice(-128 * 1024), { mode: 0o600 });
  } catch {
    /* best effort */
  }
}

export class StartupGuard {
  constructor(directory) {
    this.file = path.join(directory, "startup.json");
    this.logFile = path.join(directory, "app.log");
  }

  read() {
    try {
      const value = JSON.parse(fs.readFileSync(this.file, "utf8"));
      return {
        failures: Number(value.failures) || 0,
        safeMode: value.safeMode === true,
      };
    } catch {
      return { failures: 0, safeMode: false };
    }
  }

  begin() {
    const state = this.read();
    const next = { failures: state.failures + 1, safeMode: false };
    next.safeMode = shouldUseSafeMode(next.failures);
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.file, JSON.stringify(next), { mode: 0o600 });
    logLine(this.logFile, `start attempt ${next.failures}${next.safeMode ? " (safe mode)" : ""}`);
    return next.safeMode;
  }

  markHealthy() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.file, JSON.stringify({ failures: 0, safeMode: false }), {
      mode: 0o600,
    });
    logLine(this.logFile, "healthy");
  }
}
