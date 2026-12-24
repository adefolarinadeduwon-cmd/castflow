import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  desktopCapturer,
  dialog,
  ipcMain,
  nativeImage,
  session,
  utilityProcess,
} from "electron";
import { X509Certificate } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StartupGuard, logLine } from "./recovery.mjs";
import { usbStatus } from "./usb.mjs";

const guard = new StartupGuard(path.join(os.homedir(), ".castflow"));

const here = path.dirname(fileURLToPath(import.meta.url));
// In a packaged build the receiver sources live inside app.asar, which Node's
// ESM loader cannot execute directly. Extract the small receiver runtime to a
// private per-user directory once, then fork it normally.
const receiverDir = app.isPackaged
  ? path.join(os.homedir(), ".castflow", "app-runtime")
  : path.join(here, "receiver");
const serverPath = path.join(receiverDir, "signaling", "server.mjs");

function stageRuntime() {
  if (!app.isPackaged) return;
  const source = path.join(app.getAppPath(), "receiver");
  const stamp = path.join(receiverDir, ".version");
  const current = app.getVersion();
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === current && fs.existsSync(serverPath)) {
    return;
  }
  fs.rmSync(receiverDir, { recursive: true, force: true });
  fs.mkdirSync(receiverDir, { recursive: true, mode: 0o700 });
  fs.cpSync(source, receiverDir, { recursive: true });
  fs.writeFileSync(stamp, current);
}
const firewallScript = app.isPackaged
  ? path.join(process.resourcesPath, "scripts", "firewall-app.ps1")
  : path.join(here, "..", "..", "scripts", "firewall-app.ps1");

let win = null;
let tray = null;
let serverProcess = null;
let quitting = false;
let port = "4173";
let url = `https://127.0.0.1:${port}/`;

// Multiple instances are allowed on purpose: each window is its own receiver
// with its own code, which is how several devices are watched at once.
// (No single-instance lock is requested.)

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const value = typeof address === "object" && address ? address.port : 4173;
      probe.close(() => resolve(value));
    });
  });
}

function startServer(safeMode) {
  // Normal: HTTPS on every interface (local + phone pairing together).
  // Safe mode (after repeated failed starts): HTTP on loopback only, no mDNS,
  // so the graphical UI still opens for diagnosis.
  const args = safeMode ? [] : ["--https", "--mdns"];
  const host = safeMode ? "127.0.0.1" : process.env.CASTFLOW_HOST || "::";
  const scheme = safeMode ? "http" : "https";
  url = `${scheme}://127.0.0.1:${port}/`;
  serverProcess = utilityProcess.fork(serverPath, args, {
    cwd: receiverDir,
    serviceName: "CastFlow Receiver",
    stdio: "pipe",
    env: { ...process.env, PORT: port, HOST: host },
  });
  serverProcess.stdout?.on("data", (data) => process.stdout.write(String(data)));
  serverProcess.stderr?.on("data", (data) => process.stderr.write(String(data)));
}

function waitForServer(timeoutMs = 25000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    const attempt = () => {
      const req = client.request(
        url,
        url.startsWith("https") ? { method: "GET", rejectUnauthorized: false } : { method: "GET" },
        (res) => {
          res.resume();
          resolve();
        },
      );
      req.on("error", (error) => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`The receiver did not start at ${url}: ${error.message}`));
        } else {
          setTimeout(attempt, 300);
        }
      });
      req.setTimeout(1500, () => req.destroy());
      req.end();
    };
    attempt();
  });
}

const boundsFile = () => path.join(app.getPath("userData"), "window.json");

function savedBounds() {
  try {
    const value = JSON.parse(fs.readFileSync(boundsFile(), "utf8"));
    if (Number.isFinite(value.width) && Number.isFinite(value.height)) return value;
  } catch {
    /* first run */
  }
  return { width: 1280, height: 820 };
}

function createWindow() {
  win = new BrowserWindow({
    ...savedBounds(),
    minWidth: 900,
    minHeight: 620,
    backgroundColor: "#0a0c0d",
    backgroundThrottling: false,
    icon: path.join(here, "icon.ico"),
    title: "CastFlow",
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: path.join(here, "preload.cjs"),
    },
  });
  win.loadURL(url);
  win.on("close", () => {
    try {
      fs.mkdirSync(path.dirname(boundsFile()), { recursive: true });
      fs.writeFileSync(boundsFile(), JSON.stringify(win.getBounds()));
    } catch {
      /* not critical */
    }
  });
  win.on("closed", () => {
    win = null;
  });
}

function showGpuStatus() {
  const features = app.getGPUFeatureStatus();
  const detail =
    Object.entries(features)
      .map(([name, value]) => `${name}: ${value}`)
      .join("\n") +
    "\n\nHardware video decoding depends on the GPU and driver. CastFlow never disables GPU acceleration; enable browser hardware acceleration if the receiver reports software decoding.";
  void dialog.showMessageBox({ title: "Hardware acceleration", message: "GPU acceleration status", detail });
}

function showWindow() {
  if (win) {
    if (win.isMinimized()) win.restore();
    return win.focus();
  }
  createWindow();
}

function allowPhoneCasting() {
  if (process.platform !== "win32") {
    return Promise.resolve({ ok: false, reason: "Windows only" });
  }
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";
  const command =
    "Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList @(" +
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", firewallScript, "-Exe", exe]
      .map(quote)
      .join(",") +
    ")";
  return new Promise((resolve) => {
    execFile("powershell.exe", ["-NoProfile", "-Command", command], { windowsHide: true }, (error) => {
      if (error) {
        logLine(guard.logFile, "firewall helper: " + error.message);
        resolve({ ok: false, reason: "Administrator consent was not granted." });
      } else {
        resolve({ ok: true, reason: "Firewall rule requested (private networks, local subnet only)." });
      }
    });
  });
}
ipcMain.handle("allow-phone-casting", allowPhoneCasting);
ipcMain.handle("usb-status", usbStatus);

function buildTray() {
  try {
    const icon = nativeImage
      .createFromPath(path.join(here, "tray.png"))
      .resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    tray.setToolTip("CastFlow receiver");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open receiver", click: showWindow },
        { label: "Allow phone casting (firewall)", click: allowPhoneCasting },
        { type: "separator" },
        {
          label: "Quit CastFlow",
          click: () => {
            quitting = true;
            app.quit();
          },
        },
      ]),
    );
    tray.on("double-click", showWindow);
  } catch {
    // A tray icon can fail on minimal Linux desktops; the window still works.
  }
}

function ownCertificateFingerprint() {
  try {
    const pem = fs.readFileSync(path.join(os.homedir(), ".castflow", "receiver.crt"));
    return new X509Certificate(pem).fingerprint256;
  } catch {
    return null;
  }
}

function setupNativeCapture(origin) {
  const expected = origin.replace(/\/$/, "");
  // Native OS picker for browser screen sharing inside CastFlow, with Windows
  // loopback audio support. Falls back to Chromium's picker when unavailable.
  try {
    session.defaultSession.setDisplayMediaRequestHandler(
      async (req, respond) => {
        if (
          !req.userGesture ||
          req.securityOrigin.replace(/\/$/, "") !== expected
        )
          return respond({});
        try {
          const sources = await desktopCapturer.getSources({
            types: ["window", "screen"],
            thumbnailSize: { width: 0, height: 0 },
          });
          const options = sources.map((s) => ({
            label: s.name.replaceAll("&", "&&"),
            click: () => {
              chosen = s;
            },
          }));
          let chosen;
          if (!options.length) return respond({});
          Menu.buildFromTemplate([
            ...options,
            { type: "separator" },
            { label: "Cancel" },
          ]).popup({
            callback: () =>
              setTimeout(
                () =>
                  respond(
                    chosen
                      ? {
                          video: chosen,
                          ...(req.audioRequested && process.platform === "win32"
                            ? { audio: "loopback" }
                            : {}),
                        }
                      : {},
                  ),
                0,
              ),
          });
        } catch {
          respond({});
        }
      },
      { useSystemPicker: true },
    );
  } catch {
    /* older Electron: Chromium's picker remains available */
  }
}

function setupCertificateVerifier(origin) {
  const fingerprint = ownCertificateFingerprint();
  if (!fingerprint) return;
  session.defaultSession.setCertificateVerifyProc((req, done) => {
    const own =
      new URL(origin).hostname === req.hostname &&
      new X509Certificate(req.certificate.data).fingerprint256 === fingerprint;
    done(own ? 0 : -3);
  });
}

function showConnectionDetails() {
  const fingerprint = ownCertificateFingerprint();
  void dialog.showMessageBox({
    title: "Connection details",
    message: "Receiver address",
    detail:
      url +
      (fingerprint
        ? "\n\nCertificate SHA-256\n" + fingerprint
        : "\n\nNo custom certificate is active."),
  });
}

function buildMenu() {
  const template = [
    {
      label: "CastFlow",
      submenu: [
        { role: "about" },
        {
          label: "Open at login",
          type: "checkbox",
          checked: app.getLoginItemSettings().openAtLogin,
          click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "View",
      submenu: [
        { label: "Fullscreen", accelerator: "F11", click: () => win?.setFullScreen(!win.isFullScreen()) },
        {
          label: "Always on top",
          type: "checkbox",
          accelerator: "Ctrl+T",
          click: (item) => win?.setAlwaysOnTop(item.checked),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "toggleDevTools" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
      ],
    },
    {
      label: "Help",
      submenu: [
        { label: "Connection details", click: showConnectionDetails },
        { label: "Allow phone casting (firewall)", click: allowPhoneCasting },
        { label: "Hardware acceleration status", click: showGpuStatus },
        { label: "Open logs folder", click: () => app.getPath("logs") },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// The receiver's certificate is self-signed; only trust it for this machine.
app.on("certificate-error", (event, _contents, failedUrl, _error, _cert, callback) => {
  try {
    const host = new URL(failedUrl).hostname;
    if (host === "127.0.0.1" || host === "localhost" || host === "::1") {
      event.preventDefault();
      return callback(true);
    }
  } catch {
    /* fall through */
  }
  callback(false);
});

app.whenReady().then(async () => {
  try {
    const safeMode = guard.begin();
    console.log("CastFlow ready:", { appPath: app.getAppPath(), packaged: app.isPackaged, safeMode });
    port = String(await freePort());
    stageRuntime();
    startServer(safeMode);
    console.log("Starting receiver at", url);
    await waitForServer();
    console.log("Receiver responding");
    setupCertificateVerifier(url);
    setupNativeCapture(url);
    buildMenu();
    buildTray();
    createWindow();
    guard.markHealthy();
    app.on("activate", showWindow);
  } catch (error) {
    console.error("CastFlow startup failed:", error);
    logLine(guard.logFile, "startup failed: " + error.message);
    app.quit();
  }
});

// Closing the window keeps the receiver in the tray so it stays available.
// On a desktop without a tray there would be no way back, so quit there.
app.on("window-all-closed", () => {
  if (quitting || !tray) app.quit();
});
app.on("before-quit", () => {
  quitting = true;
  try {
    tray?.destroy();
    serverProcess?.kill();
  } catch {
    /* already gone */
  }
});
