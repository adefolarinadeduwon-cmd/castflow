import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CastFlowServer } from "./server.js";

function defaultDataDir(): string {
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "CastFlow");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "CastFlow");
  }
  return path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local", "share"), "castflow");
}

const args = process.argv.slice(2);
function flag(name: string): boolean {
  return args.includes(name);
}
function value(name: string, fallback: string): string {
  const index = args.indexOf(name);
  const next = index >= 0 ? args[index + 1] : undefined;
  return next && !next.startsWith("--") ? next : fallback;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = value("--web-dir", path.resolve(here, "../../web/dist"));
const port = Number(value("--port", "47800"));

const server = new CastFlowServer({
  port,
  host: value("--host", "0.0.0.0"),
  dataDir: value("--data-dir", defaultDataDir()),
  webDir: fs.existsSync(webDir) ? webDir : null,
  requireApproval: flag("--manual-approval"),
  discovery: !flag("--no-discovery"),
});

const { port: actual } = await server.start();
console.log(`CastFlow receiver on http://localhost:${actual}`);
console.log(`Pairing code and QR are shown in the receiver UI (or GET /api/info locally).`);

async function shutdown(): Promise<void> {
  await server.stop();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
