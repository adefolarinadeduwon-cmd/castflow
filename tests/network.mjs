import { interfaces, selfSigned } from "../signaling/network.mjs";
import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const rows = interfaces({
  lo: [{ address: "127.0.0.1", internal: true }],
  vpn: [{ address: "192.168.1.1" }],
  utun0: [{ address: "fd00::2" }],
  RNDIS: [{ address: "192.168.42.21" }],
  wifi: [{ address: "172.20.10.2" }, { address: "fd00::3" }],
});
assert.deepEqual(
  rows.map((x) => x.allowed),
  [false, false, false, true, true, true],
);
assert.ok(rows[3].direct && rows[4].direct);
process.env.HOME = mkdtempSync(tmpdir() + "/castflow-");
const cert = new X509Certificate(selfSigned(rows).cert);
assert.ok(cert.checkIP("192.168.42.21"));
assert.equal(cert.checkIP("192.168.1.1"), undefined);
assert.equal(
  cert.fingerprint256,
  new X509Certificate(selfSigned(rows).cert).fingerprint256,
);
