import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:4174";
const desktop = { width: 1280, height: 800 };
const phone = { isMobile: true, hasTouch: true };
const chromium = [
  "chromium-1280",
  "chromium-761",
  "chromium-390",
  "chromium-360",
];
const speed = "speed.spec.ts";
const perf = ["demos-perf.spec.ts", "apps-perf.spec.ts"];

export default defineConfig({
  testDir: join("tests", "site-e2e"),
  testIgnore: [speed, ...perf],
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
    // Go/no-go 3: time the cold load alone, after the other Chromium tests.
    {
      name: "chromium-speed",
      testMatch: speed,
      testIgnore: [],
      dependencies: chromium,
      use: { ...phone, viewport: { width: 390, height: 844 } },
    },
    // 018 and 019: do not time two throttled pages at once.
    {
      name: "chromium-perf",
      workers: 1,
      testMatch: perf,
      testIgnore: [],
      dependencies: ["chromium-speed"],
      use: { ...phone, viewport: { width: 390, height: 844 } },
    },
    { name: "firefox", use: { browserName: "firefox", viewport: desktop } },
    { name: "webkit", use: { browserName: "webkit", viewport: desktop } },
    ...(["firefox", "webkit"] as const).flatMap((browserName) =>
      [
        { width: 761, height: 700 },
        { width: 390, height: 844 },
        { width: 360, height: 640 },
      ].map((viewport) => ({
        name: `${browserName}-${viewport.width}`,
        testMatch: ["apps-all.spec.ts", "apps-requests.spec.ts"],
        use: {
          browserName,
          viewport,
          hasTouch: viewport.width < 761,
          // Firefox supports touch emulation but not isMobile.
          isMobile: browserName === "webkit" && viewport.width < 761,
        },
      })),
    ),
  ],
});
