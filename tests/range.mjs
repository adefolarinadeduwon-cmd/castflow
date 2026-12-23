import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const clip = execFileSync(
  "ffmpeg",
  "-loglevel error -f lavfi -i testsrc2=size=320x180:rate=24 -t 2 -vf format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc -color_primaries bt2020 -color_trc smpte2084 -colorspace bt2020nc -c:v libvpx-vp9 -threads 2 -speed 8 -f webm pipe:1".split(
    " ",
  ),
);
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:" + (process.env.TEST_PORT || 4173) + "");
  await p.click(".sources");
  await p.setInputFiles("input[type=file]", {
    name: "pq.webm",
    mimeType: "video/webm",
    buffer: clip,
  });
  await p.waitForFunction(
    () => document.querySelector("video")?.currentTime > 0,
  );
  await p.click(".details");
  const details = await p.locator("dialog").innerText();
  console.log(details);
  assert.match(details, /smpte2084|pq/i);
} finally {
  await b.close();
}
