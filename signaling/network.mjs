import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { X509Certificate, randomBytes } from "node:crypto";
import forge from "node-forge";
import { execFile } from "node:child_process";
export function interfaces(list = os.networkInterfaces()) {
  return Object.entries(list).flatMap(([name, rows]) =>
    rows.map(({ address: ip, internal }) => {
      const direct =
        /rndis|mobile device|tether|usb/i.test(name) ||
        /^192\.168\.4[23]\./.test(ip) ||
        (/^172\.20\.10\./.test(ip) && +ip.split(".")[3] < 16);
      const vpn =
        /vpn|tun|tap|wireguard|^wg|tailscale|zerotier|docker|veth|virtual|vmnet|wsl|hamachi|utun|bridge|hyper-v|vEthernet/i.test(
          name,
        );
      const lan =
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd][0-9a-f]{2}:)/i.test(
          ip,
        );
      return {
        name,
        ip,
        direct,
        allowed: !internal && !vpn && lan,
        type: internal
          ? "Loopback"
          : vpn
            ? "VPN / virtual"
            : direct
              ? "Possible tether"
              : /wi-?fi|wlan|^wl/i.test(name)
                ? "Wi-Fi"
                : /ether|^en|eth/i.test(name)
                  ? "Ethernet / LAN"
                  : "Network",
      };
    }),
  );
}
export function gateway(done) {
  const win = process.platform === "win32",
    mac = process.platform === "darwin";
  execFile(
    win ? "route.exe" : mac ? "route" : "ip",
    win
      ? ["print", "-4"]
      : mac
        ? ["-n", "get", "default"]
        : ["route", "show", "default"],
    { timeout: 2000, windowsHide: true },
    (_, out) =>
      done(
        out?.match(/(?:gateway:|via|0\.0\.0\.0\s+0\.0\.0\.0)\s+([\d.]+)/)?.[1],
      ),
  );
}
export function selfSigned(rows) {
  const dir = path.join(os.homedir(), ".castflow");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, "receiver.pem");
  const ips = [
    "127.0.0.1",
    "::1",
    ...rows.filter((x) => x.allowed).map((x) => x.ip),
  ];
  if (fs.existsSync(file)) {
    const pem = fs.readFileSync(file);
    const cert = new X509Certificate(pem);
    if (
      Date.parse(cert.validTo) > Date.now() + 86400000 &&
      ips.every((ip) => cert.checkIP(ip))
    )
      return { cert: pem, key: pem };
  }
  const { privateKey, publicKey } = forge.pki.rsa.generateKeyPair(2048);
  const c = forge.pki.createCertificate();
  c.publicKey = publicKey;
  c.serialNumber = "01" + randomBytes(15).toString("hex");
  c.validity.notBefore = new Date(Date.now() - 60000);
  c.validity.notAfter = new Date(Date.now() + 90 * 86400000);
  c.setSubject([{ name: "commonName", value: "CastFlow" }]);
  c.setIssuer(c.subject.attributes);
  c.setExtensions([
    { name: "basicConstraints", cA: false },
    { name: "extKeyUsage", serverAuth: true },
    {
      name: "subjectAltName",
      altNames: [
        { type: 2, value: "localhost" },
        ...ips.map((ip) => ({ type: 7, ip })),
      ],
    },
  ]);
  c.sign(privateKey, forge.md.sha256.create());
  const cert = forge.pki.certificateToPem(c),
    key = forge.pki.privateKeyToPem(privateKey);
  fs.writeFileSync(file, cert + key, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, "receiver.crt"), cert);
  return { cert, key };
}
