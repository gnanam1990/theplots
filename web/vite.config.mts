import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Builds the Ask island into public/assets/ask.js and ask.css, which public/index.html loads.
// The rest of the page stays hand-written HTML served by server.js.
export default defineConfig({
  plugins: [react()],
  root: fileURLToPath(new URL(".", import.meta.url)),
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL("../public/assets", import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: fileURLToPath(new URL("./src/main.tsx", import.meta.url)),
      output: { entryFileNames: "ask.js", chunkFileNames: "ask-[name].js", assetFileNames: "ask[extname]" },
    },
  },
});
