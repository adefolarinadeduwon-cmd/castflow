import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The receiver UI is served by the signaling server in production;
// in development Vite proxies the WS and API to it.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/ws": { target: "ws://127.0.0.1:47800", ws: true },
      "/api": "http://127.0.0.1:47800",
      "/healthz": "http://127.0.0.1:47800",
    },
  },
  build: { target: "es2022", sourcemap: true },
});
