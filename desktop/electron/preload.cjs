const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("castflow", {
  platform: process.platform,
  allowPhoneCasting: () => ipcRenderer.invoke("allow-phone-casting"),
  usbStatus: () => ipcRenderer.invoke("usb-status"),
});
