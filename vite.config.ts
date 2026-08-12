import { resolve } from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { cors: true },
  build: {
    rollupOptions: {
      input: {
        action: resolve(__dirname, "src/action/action.html"),
        settings: resolve(__dirname, "src/settings/settings.html"),
        background: resolve(__dirname, "background.html"), // 對準根目錄的 background.html
      },
    },
  },
});