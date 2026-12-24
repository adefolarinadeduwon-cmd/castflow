/**
 * Deterministic local performance harness (measurement only, no claims beyond
 * this machine/run). Uses a synthetic 1080p60 Y4M source via Chromium's
 * --use-file-for-fake-video-capture so results are reproducible.
 *
 * Usage (with signaling/server.mjs running):
 *   node scripts/perf.mjs [seconds]
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const seconds = Number(process.argv[2] || 10);
const y4m = path.join(os.tmpdir(), "castflow-perf-1080p60.y4m");
if (!fs.existsSync(y4m)) {
  const { execFileSync } = await import("node:child_process");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1920x1080:rate=60",
      "-t",
      "4",
      "-pix_fmt",
      "yuv420p",
      "-f",
      "yuv4mpegpipe",
      y4m,
    ],
    { stdio: "ignore" },
  );
}
const chrome =
  process.env.CHROME ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({
  executablePath: chrome,
  args: [
    "--no-sandbox",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${y4m}`,
  ],
});
const context = await browser.newContext({ viewport: { width: 1360, height: 940 } });
const rx = await context.newPage();
const tx = await context.newPage();
const base = "http://127.0.0.1:" + (process.env.TEST_PORT || "4173") + "/";

async function installObserver(page) {
  await page.evaluate(() => {
    window.__perf = { longtasks: [], frames: 0 };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__perf.longtasks.push(e.duration);
    }).observe({ type: "longtask", buffered: true });
    const loop = () => {
      window.__perf.frames++;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

try {
  await rx.goto(base);
  await tx.goto(base + "?send");
  await installObserver(rx);
  await installObserver(tx);
  await rx.waitForSelector(".digits");
  const code = (await rx.locator(".digits").innerText()).replace(/\D/g, "");
  await tx.locator('input[aria-label="Pairing code"]').fill(code);
  await tx.click('button:text-is("Request connection")');
  await rx.waitForSelector('button:text-is("Accept")');
  await rx.click('button:text-is("Accept")');
  await tx.waitForSelector('button:text-is("Choose a screen")');
  await tx.click('button:text-is("Choose a screen")');
  await rx.bringToFront();
  await rx.waitForTimeout(seconds * 1000);
  const data = await Promise.all([
    rx.evaluate(() => ({
      longtasks: window.__perf.longtasks.length,
      maxLongtaskMs: Math.max(0, ...window.__perf.longtasks),
      rafFrames: window.__perf.frames,
      presentedFpsText: document.querySelector(".metrics")?.innerText || "",
    })),
    tx.evaluate(() => ({
      longtasks: window.__perf.longtasks.length,
      maxLongtaskMs: Math.max(0, ...window.__perf.longtasks),
      rafFrames: window.__perf.frames,
    })),
  ]);
  const result = {
    date: new Date().toISOString(),
    durationSeconds: seconds,
    source: "ffmpeg testsrc2 1920x1080 60fps Y4M (synthetic, deterministic)",
    browser: "Chromium/Edge headless via Playwright",
    receiver: {
      longTasks: data[0].longtasks,
      maxLongTaskMs: Number(data[0].maxLongtaskMs.toFixed(1)),
      rafFps: Number((data[0].rafFrames / seconds).toFixed(1)),
    },
    sender: {
      longTasks: data[1].longtasks,
      maxLongTaskMs: Number(data[1].maxLongtaskMs.toFixed(1)),
      rafFps: Number((data[1].rafFrames / seconds).toFixed(1)),
    },
  };
  console.log(JSON.stringify(result, null, 2));
  const out = path.resolve("docs/performance-local.json");
  fs.writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  console.log("Saved", out);
} finally {
  await browser.close();
}
