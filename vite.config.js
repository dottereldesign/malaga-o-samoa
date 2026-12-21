import {guideRelease} from "./scripts/guide-release.mjs";
import { defineConfig } from "vite";
import {translationBundles} from "./scripts/translation-bundles.mjs";
import { privateSymbols } from "./diagnostics/symbols.js";
import { localDiagnostics } from "./diagnostics/vite-plugin.js";
const release = guideRelease();
export default defineConfig({
  base: "/malaga-o-samoa/",
  plugins: [localDiagnostics(), privateSymbols(release), translationBundles(), {
    name: "compact-guide-html",
    apply: "build",
    // Keep line breaks between elements, but omit indentation in the offline bundle.
    transformIndexHtml: html => html.replace(/^ +</gm, "<"),
  }],
  build: { outDir: process.env.MALAGA_BUILD_DIR || "dist", sourcemap: process.env.CI ? false : "hidden" },
  define: { __GUIDE_RELEASE__: JSON.stringify(release) },
  optimizeDeps: { include: ["sortablejs"] },
});
