import {guideRelease} from "./scripts/guide-release.mjs";
import { defineConfig } from "vite";
import { privateSymbols } from "./diagnostics/symbols.js";
import { localDiagnostics } from "./diagnostics/vite-plugin.js";
const release = guideRelease();
export default defineConfig({
  base: "/malaga-o-samoa/",
  plugins: [localDiagnostics(), privateSymbols(release)],
  build: { outDir: process.env.MALAGA_BUILD_DIR || "dist", sourcemap: process.env.CI ? false : "hidden" },
  define: { __GUIDE_RELEASE__: JSON.stringify(release) },
  optimizeDeps: { include: ["sortablejs"] },
});
