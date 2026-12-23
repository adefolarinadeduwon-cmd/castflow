import { spawn } from "node:child_process";
import { startUrl } from "../signaling/server.mjs";
const browser =
  process.env.BROWSER ||
  {
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  }[process.platform] ||
  "chromium";
spawn(browser, ["--window-size=1280,720", "--app=" + startUrl], {
  stdio: "inherit",
}).on("error", () => console.log("Open", startUrl, "in your browser."));
