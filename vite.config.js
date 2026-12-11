import { defineConfig } from "vite";
export default defineConfig({
  base: "/malaga-o-samoa/",
  optimizeDeps: { include: ["sortablejs"] },
});
