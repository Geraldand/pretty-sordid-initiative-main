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
        status: resolve(__dirname, "src/status/status.html"),
        background: resolve(__dirname, "background.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("@mui/") || id.includes("@emotion/")) {
            return "vendor-mui";
          }
          if (id.includes("@owlbear-rodeo/sdk")) {
            return "vendor-obr";
          }
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
            return "vendor-react";
          }
        },
      },
    },
  },
});
