import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// In a desktop browser the app talks to the API through this same-origin proxy
// (exactly like apps/web). On a phone it uses the absolute server URL instead —
// see src/lib/api/base.ts.
export default defineConfig(({ mode }) => {
  // Production builds bake in the one API base URL; refuse to build without it (no silent localhost fallback).
  if (mode === "production") {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    const base = process.env.VITE_API_BASE ?? env.VITE_API_BASE;
    if (!base) throw new Error("VITE_API_BASE is required for production builds (e.g. VITE_API_BASE=https://beta-staffsy.up.railway.app npm run build).");
  }
  return {
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 5174,
    proxy: { "/api": { target: process.env.STAFFSY_DEV_API ?? "http://localhost:3000", changeOrigin: true } },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  };
});
