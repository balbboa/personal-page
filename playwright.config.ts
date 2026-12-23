import { defineConfig, devices } from "@playwright/test";

const PORT = 3310;
/** Point at a deployed URL with E2E_BASE_URL; otherwise build and serve locally. */
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  testDir: "./tests/e2e",
  retries: 0,
  workers: 4,
  fullyParallel: true,
  forbidOnly: true,
  timeout: 30_000,
  reporter: [["list"]],
  // Software WebGL, so the 3D scene also runs on machines without a graphics card.
  use: { baseURL, launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }, screenshot: "only-on-failure", ...(bypass ? { extraHTTPHeaders: { "x-vercel-protection-bypass": bypass } } : {}) },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npm run build && npx next start -p ${PORT}`, url: baseURL, reuseExistingServer: false, timeout: 180_000 },
});
