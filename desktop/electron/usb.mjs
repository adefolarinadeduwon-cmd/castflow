import { execFile } from "node:child_process";

const ANDROID_VIDS = [
  "18D1", // Google / Nexus / Pixel / ADB
  "0BB4", // HTC
  "04E8", // Samsung
  "22B8", // Motorola
  "2A70", // OnePlus
  "0FCE", // Sony
  "05C6", // Qualcomm
  "12D1", // Huawei
  "2717", // Xiaomi
  "2E04", // ADB interface (common)
];

/** Pure parser for Get-PnpDevice JSON. Never guesses a device that isn't listed. */
export function detectAndroidUsb(pnpJson) {
  let rows = [];
  try {
    const parsed = JSON.parse(pnpJson || "[]");
    rows = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
  return rows
    .filter((row) => {
      const text = `${row?.FriendlyName || ""} ${row?.InstanceId || ""}`;
      const upper = text.toUpperCase();
      return ANDROID_VIDS.some((vid) => upper.includes(`VID_${vid}`)) ||
        /android|adb interface|mobile device/i.test(row?.FriendlyName || "");
    })
    .map((row) => ({
      name: String(row?.FriendlyName || "Android device").slice(0, 120),
      instanceId: String(row?.InstanceId || "").slice(0, 200),
      isAdb: /adb/i.test(String(row?.FriendlyName || "")),
    }));
}

function run(command, args) {
  return new Promise((resolve) => {
    execFile(command, args, { timeout: 6000, windowsHide: true }, (error, out) => {
      resolve(error ? "" : String(out || ""));
    });
  });
}

/** Windows PnP + ADB PATH check. All results are factual, never simulated. */
export async function usbStatus() {
  if (process.platform !== "win32")
    return { platform: process.platform, devices: [], adb: false, error: "Windows only" };
  const json = await run("powershell.exe", [
    "-NoProfile",
    "-Command",
    "Get-PnpDevice -Class USB -PresentOnly | Select-Object FriendlyName,InstanceId | ConvertTo-Json -Compress",
  ]);
  const adbOut = await run("where.exe", ["adb"]);
  return {
    platform: process.platform,
    devices: detectAndroidUsb(json),
    adb: adbOut.trim().length > 0,
    error: json ? null : "Could not query USB devices",
  };
}
