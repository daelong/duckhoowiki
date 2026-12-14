import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3215";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL,
    browserName: "chromium",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3215",
    url: baseURL,
  },
});
