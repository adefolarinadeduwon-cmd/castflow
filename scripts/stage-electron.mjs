// Stage the receiver INSIDE desktop/electron/receiver so it is included in the
// app ASAR archive (electron-builder otherwise strips dependencies from
// extraResources during the ASAR integrity step).
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, "desktop", "electron", "receiver");

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
fs.cpSync(path.join(root, "dist"), path.join(target, "dist"), { recursive: true });
fs.cpSync(path.join(root, "signaling"), path.join(target, "signaling"), { recursive: true });
fs.cpSync(path.join(root, "README.md"), path.join(target, "README.md"));

const runtime = [
  "node-forge",
  "bonjour-service",
  "fast-deep-equal",
  "multicast-dns",
  "dns-packet",
  "@leichtgewicht",
  "thunky",
  "ws",
];
fs.mkdirSync(path.join(target, "node_modules"), { recursive: true });
for (const name of runtime) {
  const source = path.join(root, "node_modules", name);
  if (!fs.existsSync(source)) throw new Error("Missing runtime dependency: " + name);
  fs.cpSync(source, path.join(target, "node_modules", name), { recursive: true });
}
console.log("staged receiver into the Electron ASAR source at", target);
