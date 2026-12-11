import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import { defineConfig } from "@playwright/test";
const port = Number(process.env.MALAGA_TEST_PORT || 5185);
const baseURL = `http://127.0.0.1:${port}/malaga-o-samoa/`;
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  workers: 1,
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    env: { MALAGA_DIAGNOSTICS_DB: join(tmpdir(), "malaga-browser-" + randomUUID() + ".sqlite3") },
    command: `npm run preview -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
