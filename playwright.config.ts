
import "dotenv/config";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,

  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/results.json" }],
    ["html", {
      outputFolder: "playwright-report",
      open: "never"
    }]
  ],

  use: {
    channel: "chrome",
    headless: false,
    ignoreHTTPSErrors: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  }
});
