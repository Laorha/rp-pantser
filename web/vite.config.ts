import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// L'UI parle au serveur local via /api (proxifié). La clé API ne touche jamais le navigateur.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
});
