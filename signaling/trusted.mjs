import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const MAX_DEVICES = 50;

function cleanId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(id) ? id : "";
}

function cleanName(name) {
  const text =
    typeof name === "string"
      ? name
          .replace(/[\u0000-\u001f\u007f]/g, "")
          .trim()
          .slice(0, 40)
      : "";
  return text || "Device";
}

/**
 * Persistent list of devices the receiver has approved before.
 * Device ids are self-declared by the sender, so this is a convenience
 * label only - pairing codes and receiver approval remain the security.
 */
export function createTrustedStore(directory) {
  const file = path.join(directory, "trusted.json");
  let cache = null;

  function load() {
    if (cache) return cache;
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      cache = Array.isArray(raw)
        ? raw
            .filter((d) => d && cleanId(d.id))
            .map((d) => ({
              id: d.id,
              name: cleanName(d.name),
              addedAt: Number(d.addedAt) || Date.now(),
              lastSeen: Number(d.lastSeen) || 0,
            }))
        : [];
    } catch {
      cache = [];
    }
    return cache;
  }

  function save(list) {
    cache = list;
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(list, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, file);
  }

  const api = {
    file,
    list: () => load().map((d) => ({ ...d })),
    has(id) {
      const key = cleanId(id);
      return !!key && load().some((d) => d.id === key);
    },
    add(id, name) {
      const key = cleanId(id);
      if (!key) return api.list();
      const list = load();
      const now = Date.now();
      const existing = list.find((d) => d.id === key);
      if (existing) {
        existing.name = cleanName(name);
        existing.lastSeen = now;
      } else {
        list.push({ id: key, name: cleanName(name), addedAt: now, lastSeen: now });
      }
      list.sort((a, b) => b.lastSeen - a.lastSeen);
      save(list.slice(0, MAX_DEVICES));
      return api.list();
    },
    remove(id) {
      const key = cleanId(id);
      const list = load();
      const next = list.filter((d) => d.id !== key);
      if (next.length !== list.length) save(next);
      return api.list();
    },
  };
  return api;
}

export const trusted = createTrustedStore(
  process.env.CASTFLOW_DATA || path.join(os.homedir(), ".castflow"),
);
