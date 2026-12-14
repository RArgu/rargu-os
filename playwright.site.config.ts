import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:4174";
const desktop = { width: 1280, height: 800 };
const phone = { isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: join("tests", "site-e2e"),
  reporter: "list",
  use: { baseURL },
  webServer: {
    command: "npm run site:build && npm run site:preview",
    env: {
      DPOS_EMAIL: join("tests", "fixtures", "sheet-content", "email.json"),
    },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: "chromium-1280", use: { viewport: desktop } },
    { name: "chromium-761", use: { viewport: { width: 761, height: 700 } } },
    {
      name: "chromium-390",
      use: { ...phone, viewport: { width: 390, height: 844 } },
    },
    {
      name: "chromium-360",
      use: { ...phone, viewport: { width: 360, height: 640 } },
    },
    { name: "firefox", use: { browserName: "firefox", viewport: desktop } },
    { name: "webkit", use: { browserName: "webkit", viewport: desktop } },
  ],
});
