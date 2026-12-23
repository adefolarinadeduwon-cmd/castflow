import React, { useEffect, useState } from "react";
type Adapter = {
  name: string;
  ip: string;
  type: string;
  direct: boolean;
  allowed: boolean;
};
export function useNetwork(active: boolean) {
  const [info, set] = useState<{
    rows: Adapter[];
    port: number;
    secure: boolean;
    publicUrl?: string;
    gateway?: string;
    local: boolean;
  }>({ rows: [], port: 4173, secure: false, local: false });
  const [key, pick] = useState(localStorage.adapter || "");
  const [over, change] = useState(localStorage.directLink || "");
  const [awake, wake] = useState(false);
  useEffect(() => {
    let closed = false;
    async function refresh() {
      try {
        const r = await fetch("/network.json", { cache: "no-store" });
        if (!r.ok) return;
        const x = await r.json();
        if (!closed) set(x);
      } catch {}
    }
    refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener("online", refresh);
    return () => {
      closed = true;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | undefined,
      done = false;
    async function request() {
      if (document.hidden || !navigator.wakeLock) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (done) {
          l.release();
          return;
        }
        lock = l;
        wake(true);
        l.onrelease = () => wake(false);
      } catch {
        wake(false);
      }
    }
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      lock?.release();
      wake(false);
      document.removeEventListener("visibilitychange", request);
    };
  }, [active]);
  const options = info.rows.filter((x) => x.allowed);
  const selected =
    options.find((x) => x.name + "|" + x.ip === key) ||
    options.find((x) => x.name === key.split("|")[0]) ||
    options[0];
  const ip = selected?.ip;
  const direct =
    selected &&
    (over === selected.name
      ? true
      : over === "!" + selected.name
        ? false
        : selected.direct);
  const origin = ip
    ? "https://" + (ip.includes(":") ? "[" + ip + "]" : ip) + ":" + info.port
    : info.publicUrl?.startsWith("https://") &&
        !/^https:\/\/(localhost|127\.|\[::1\])/.test(info.publicUrl)
      ? info.publicUrl
      : "";
  const settings = (
    <>
      <p>
        Use the same Wi-Fi network, join the phone’s hotspot from your PC, or
        enable USB tethering. A hotspot can conflict with Miracast and may be
        metered.
      </p>
      {info.local && !info.secure && (
        <p>
          Start the HTTPS launcher for phone pairing. Use a certificate trusted
          by both devices.
        </p>
      )}
      {info.rows.map((x) => (
        <button
          key={x.name + x.ip}
          className="option net"
          disabled={!x.allowed}
          onClick={() => {
            localStorage.adapter = x.name + "|" + x.ip;
            pick(localStorage.adapter);
          }}
        >
          <span>
            {x.name} · {x.type}
            <small>{x.ip}</small>
          </span>
          {!x.allowed
            ? "Unavailable"
            : selected === x
              ? "Using for QR"
              : "Use for QR"}
        </button>
      ))}
      {selected && (
        <label className="option row">
          <input
            type="checkbox"
            checked={!!direct}
            onChange={(e) => {
              localStorage.directLink =
                (e.target.checked ? "" : "!") + selected.name;
              change(localStorage.directLink);
            }}
          />
          Mark as direct link
        </label>
      )}
      <p>
        Default gateway · {info.gateway || "Unknown"}
        <br />
        Wake lock · {awake ? "Active" : "Inactive"}
      </p>
      <p>
        Only private addresses covered by the certificate are selectable. Verify
        the adapter before scanning. Restart HTTPS after an address change to
        renew a generated certificate. Check private firewall access and client
        isolation if the phone cannot connect.
      </p>
      {info.publicUrl && (
        <p>
          Hosted preview uses its configured address. Browser sign-in may be
          required.
        </p>
      )}
    </>
  );
  return {
    origin,
    settings,
    label: ip
      ? (direct ? "Direct link · " : "") + ip
      : origin
        ? "Hosted connection"
        : "Network setup",
  };
}
