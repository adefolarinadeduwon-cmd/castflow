import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { startUrl } from "../signaling/server.mjs";

// This launcher is for the portable/browser receiver only. The installed
// CastFlow desktop app opens its own native window and never needs a browser.
const candidates = {
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  win32: [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ],
  linux: ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"],
}[process.platform] ?? ["chromium"];

function waitForServer(url, attempts = 60) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    const attempt = () => {
      const req = client.get(url, { rejectUnauthorized: false }, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (--attempts <= 0) reject(new Error("The receiver did not start at " + url));
        else setTimeout(attempt, 250);
      });
      req.setTimeout(1200, () => req.destroy());
    };
    attempt();
  });
}

try {
  await waitForServer(startUrl);
} catch (error) {
  console.error(error.message);
  console.error("Keep this window open and try again, or open the URL once the receiver is running.");
  process.exitCode = 1;
} 

const browser =
  process.env.BROWSER ||
  candidates.find((candidate) =>
    candidate.includes("\\") || candidate.includes("/") ? fs.existsSync(candidate) : true,
  );

if (!browser) {
  console.log("No Chrome or Edge found. Open", startUrl, "in your browser.");
} else {
  const child = spawn(browser, ["--window-size=1280,720", "--app=" + startUrl], {
    stdio: "inherit",
  });
  child.on("error", () => {
    // Never exit here: that would kill the receiver the user is about to open.
    console.log("Could not launch a browser. Open", startUrl, "manually.");
    console.log("Keep this window open while casting. Press Ctrl+C to stop.");
  });
  child.on("exit", () => process.exit(0));
}
