// playwright.config.ts — E2E test configuration
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "mobile", use: { ...devices["iPhone 14"] } },
  ],
  // Start dev servers before running tests
  webServer: [
    {
      command: "cd ../api && npm run dev",
      port: 3001,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "cd ../ui && npm run dev",
      port: 5173,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
