// Assemble the self-contained receiver folder used by the Electron desktop
// app on any OS: built web UI, signaling server, docs and the runtime modules.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, "desktop", "electron", "receiver");

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(path.join(target, "node_modules"), { recursive: true });

const copy = (from) =>
  fs.cpSync(path.join(root, from), path.join(target, from), { recursive: true });

for (const entry of ["dist", "signaling", "README.md", "docs"]) copy(entry);
for (const name of [
  "node-forge",
  "bonjour-service",
  "fast-deep-equal",
  "multicast-dns",
  "dns-packet",
  "@leichtgewicht",
  "thunky",
  "ws",
]) {
  fs.cpSync(path.join(root, "node_modules", name), path.join(target, "node_modules", name), {
    recursive: true,
  });
}
console.log("staged receiver at", target);
