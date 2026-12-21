
import { chromium } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config();

async function inspectLoginPage() {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: false
  });

  try {
    // Temporarily ignore SSL certificate errors for staging inspection.
    const context = await browser.newContext({
      ignoreHTTPSErrors: true
    });

    const page = await context.newPage();

    const url = process.env.TEST_BASE_URL;

    if (!url) {
      throw new Error("TEST_BASE_URL is missing from .env");
    }

    console.log("Opening staging application...");

    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });

    await page.waitForTimeout(5000);

    console.log("\nPage Information:");
    console.log("URL:", page.url());
    console.log("Title:", await page.title());

    console.log("\nPage Text:");
    console.log(
      (await page.locator("body").innerText()).slice(0, 2000)
    );

    console.log("\nInput Fields:");

    const inputs = await page.locator("input").evaluateAll(elements =>
      elements.map(element => {
        const input = element as HTMLInputElement;

        return {
          type: input.type,
          name: input.name,
          id: input.id,
          placeholder: input.placeholder
        };
      })
    );

    console.log(inputs);

    console.log("\nButtons:");

    const buttons = await page.locator("button").evaluateAll(elements =>
      elements.map(element => {
        const button = element as HTMLButtonElement;

        return {
          text: button.innerText,
          ariaLabel: button.getAttribute("aria-label")
        };
      })
    );

    console.log(buttons);

    await page.screenshot({
      path: "staging-login.png",
      fullPage: true
    });

    console.log("\nInspection complete!");
    console.log("Screenshot saved: staging-login.png");

    await context.close();

  } catch (error) {
    console.error("Inspection failed:", error);
  } finally {
    await browser.close();
  }
}

inspectLoginPage();
