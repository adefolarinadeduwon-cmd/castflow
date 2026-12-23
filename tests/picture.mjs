import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const clip = execFileSync("ffmpeg", [
  "-loglevel",
  "error",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=size=320x180:rate=24",
  "-t",
  "5",
  "-c:v",
  "libvpx",
  "-threads",
  "2",
  "-speed",
  "8",
  "-f",
  "webm",
  "pipe:1",
]);
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage();
  p.on("pageerror", console.error);
  p.on("console", (m) => console.log(m.text().slice(0, 90)));
  await p.goto("http://127.0.0.1:" + (process.env.TEST_PORT || 4173) + "");
  await p.click(".sources");
  await p.setInputFiles("input[type=file]", {
    name: "test.webm",
    mimeType: "video/webm",
    buffer: clip,
  });
  await p.waitForFunction(
    () => document.querySelector("video")?.currentTime > 0.1,
  );
  await p.click("[title=Picture]");
  await p.check("dialog input[type=checkbox]");
  await p.click("[title=Close]");
  await p.waitForSelector("canvas.motion", { timeout: 10000 });
  await p.click(".details");
  await p.waitForFunction(
    () =>
      /submitted\)\s*[1-9]/.test(document.querySelector("dialog").innerText),
    null,
    { timeout: 12000 },
  );
  console.log(await p.locator("dialog").innerText());
  await p.click("[title=Close]");
  await p.click("text=Disconnect");
  await p.waitForSelector(".refresh:enabled");
  assert.equal(await p.locator("video").count(), 0);
} finally {
  await b.close();
}
