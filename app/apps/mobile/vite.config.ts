import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// In a desktop browser the app talks to the API through this same-origin proxy
// (exactly like apps/web). On a phone it uses the absolute server URL instead —
// see src/lib/api/base.ts.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 5174,
    proxy: { "/api": { target: "http://localhost:3000", changeOrigin: true } },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
});
