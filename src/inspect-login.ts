
import { chromium } from "@playwright/test";

async function inspectForgotPassword() {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: false
  });

  const page = await browser.newPage({
    ignoreHTTPSErrors: true
  });

  await page.goto(
    "https://ec2-3-144-47-9.us-east-2.compute.amazonaws.com/login/forgot-password"
  );

  await page.waitForLoadState("networkidle");

  console.log("\n========== PAGE INFORMATION ==========");
  console.log("Page title:", await page.title());
  console.log("URL:", page.url());

  console.log("\n========== INPUT ELEMENTS ==========");

  const inputs = await page.locator("input").evaluateAll(elements =>
    elements.map(element => ({
      tag: element.tagName,
      type: element.getAttribute("type"),
      name: element.getAttribute("name"),
      placeholder: element.getAttribute("placeholder"),
      id: element.id,
      outerHTML: element.outerHTML
    }))
  );

  console.log(JSON.stringify(inputs, null, 2));

  console.log("\n========== BUTTON ELEMENTS ==========");

  const buttons = await page.locator("button").evaluateAll(elements =>
    elements.map(element => ({
      text: element.textContent?.trim(),
      type: element.getAttribute("type"),
      outerHTML: element.outerHTML
    }))
  );

  console.log(JSON.stringify(buttons, null, 2));

  console.log("\n========== LINKS ==========");

  const links = await page.locator("a").evaluateAll(elements =>
    elements.map(element => ({
      text: element.textContent?.trim(),
      href: element.getAttribute("href")
    }))
  );

  console.log(JSON.stringify(links, null, 2));

  console.log("\n========== PAGE TEXT ==========");
  console.log((await page.locator("body").innerText()).slice(0, 2000));

  await browser.close();
}

inspectForgotPassword().catch(error => {
  console.error("Inspection failed:", error);
  process.exitCode = 1;
});
