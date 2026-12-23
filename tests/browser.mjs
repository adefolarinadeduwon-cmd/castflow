import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 940 },
  });
  const r = await context.newPage();
  const t = await context.newPage();
  for (const page of [r, t]) {
    page.setDefaultTimeout(8500);
    page.on("pageerror", console.error);
  }
  const base = "http://127.0.0.1:" + (process.env.TEST_PORT || 4173) + "/";
  await r.goto(base);
  await r.click(".heading button:last-child");
  // Experimental profiles are opt-in: select the Experimental channel first.
  await r.locator(".channels button").filter({ hasText: "Experimental" }).click();
  await r.locator(".modes button").last().click();
  assert.match(
    await r.locator(".report").innerText(),
    /7680 × 4320 at up to 480/,
  );
  await r.click("[title=Close]");
  await r.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async (options) => {
      window.requested = options.video;
      throw Error("Test cancellation");
    };
  });
  await r.click(".sources");
  await r.click("text=Choose a window");
  await r.waitForSelector("text=Window capture unavailable");
  assert.deepEqual(
    await r.evaluate(() => [
      window.requested.width.ideal,
      window.requested.height.ideal,
      window.requested.frameRate.ideal,
    ]),
    [7680, 4320, 480],
  );
  await r.click("[title=Close]");
  await r.click(".heading button:last-child");
  await r.locator(".modes button").first().click();
  await r.click("[title=Close]");
  await r.setViewportSize({ width: 375, height: 812 });
  await r.waitForSelector(".refresh:enabled");
  assert.ok(
    await r.evaluate(() => document.documentElement.scrollWidth <= 375),
  );
  await r.setViewportSize({ width: 1360, height: 940 });
  await r.waitForSelector(".refresh:enabled");
  const code = async () =>
    (await r.locator(".digits").innerText()).replace(/\D/g, "");
  const before = await code();
  await r.click(".refresh");
  await r.waitForSelector(".refresh:enabled");
  await r.waitForFunction(
    (old) =>
      document.querySelector(".digits").innerText.replace(/[^0-9]/g, "")
        .length === 6 &&
      document.querySelector(".digits").innerText.replace(/[^0-9]/g, "") !==
        old,
    before,
  );
  assert.notEqual(before, await code());
  await t.goto(base + "?send#" + (await code()));
  await t.click("text=Request connection");
  await r.click('button:text-is("Accept")');
  if (!process.env.DIRECT) await t.check("#bridge");
  await t.click("text=Choose a screen");
  await r.waitForSelector("video");
  await r.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 8000 },
  );
  await r.bringToFront();
  await r.waitForFunction(
    () => document.querySelector("video").currentTime > 0.2,
  );
  await r.waitForFunction(
    () =>
      document.querySelector("video").currentTime > 4 &&
      document.querySelector("video").getVideoPlaybackQuality()
        .totalVideoFrames > 15,
    null,
    { timeout: 18000 },
  );
  console.log(await r.locator(".metrics").innerText());
  await r.click("[title=Picture]");
  await r.click("text=Vivid");
  await r.click("[title=Close]");
  assert.match(
    await r.locator("video").evaluate((v) => v.style.filter),
    /contrast/,
  );
  await r.keyboard.press("b");
  await r.click(".restore");
  await r.click('[title="Capture output"]');
  await r.click("text=Start clean output");
  await r.waitForSelector("body.clean");
  assert.equal(await r.title(), "CastFlow Output");
  assert.equal(await r.locator(".toolbar").isVisible(), false);
  assert.equal(
    await r
      .locator("video")
      .evaluate(
        (v) => v.clientWidth === innerWidth && v.clientHeight === innerHeight,
      ),
    true,
  );
  await r.keyboard.press("f");
  await r.waitForFunction(() => !!document.fullscreenElement);
  await r.keyboard.press("f");
  await r.waitForFunction(() => !document.fullscreenElement);
  await r.keyboard.press("o");
  await r.waitForSelector(".toolbar");
  await t.click('button:text-is("Pause")');
  await r.waitForSelector("text=Stream paused");
  await t.click("text=Resume");
  await r.click("[title=Rotate]");
  await Promise.all([
    r.waitForEvent("download"),
    r.click("[title^=Screenshot]"),
  ]);
  await r.click("[title^=Record]");
  await r.waitForTimeout(1100);
  await Promise.all([r.waitForEvent("download"), r.click("[title^=Record]")]);
  await r.click("text=Disconnect");
  await r.waitForSelector(".refresh:enabled");
} finally {
  await browser.close();
}
