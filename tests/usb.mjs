import assert from "node:assert/strict";
import { test } from "node:test";
import { detectAndroidUsb } from "../desktop/electron/usb.mjs";

test("detects Android/ADB USB devices from PnP JSON and ignores unrelated ones", () => {
  const json = JSON.stringify([
    { FriendlyName: "USB Root Hub", InstanceId: "USB\\ROOT_HUB\\1" },
    {
      FriendlyName: "Android Composite ADB Interface",
      InstanceId: "USB\\VID_18D1&PID_D00D\\abc",
    },
    {
      FriendlyName: "USB Mass Storage Device",
      InstanceId: "USB\\VID_0781&PID_5583\\xyz",
    },
  ]);
  const found = detectAndroidUsb(json);
  assert.equal(found.length, 1);
  assert.equal(found[0].isAdb, true);
  assert.match(found[0].name, /Android/);
});

test("handles malformed or empty PnP output without throwing", () => {
  assert.deepEqual(detectAndroidUsb(""), []);
  assert.deepEqual(detectAndroidUsb("not json"), []);
  assert.deepEqual(detectAndroidUsb(JSON.stringify({ FriendlyName: "Android ADB" })).length, 1);
});
