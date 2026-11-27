import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // MediaPipe ships its own WASM loader; keep it out of dependency pre-bundling.
  optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] },
});
