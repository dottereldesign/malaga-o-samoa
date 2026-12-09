import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5185/malaga-o-samoa/",
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: "npm run preview -- --port 5185 --strictPort",
    url: "http://127.0.0.1:5185/malaga-o-samoa/",
    reuseExistingServer: false,
  },
});
