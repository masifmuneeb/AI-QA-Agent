
import "dotenv/config";
import { test, expect } from "@playwright/test";

const loginUrl = process.env.TEST_BASE_URL;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

if (!loginUrl) {
  throw new Error("TEST_BASE_URL is missing from .env");
}

if (!email || !password) {
  throw new Error("TEST_EMAIL or TEST_PASSWORD is missing from .env");
}

test.beforeEach(async ({ page }) => {
  await page.goto(loginUrl);
});

test("[KAN-4] TC-002 - Login with incorrect password", async ({ page }) => {
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("DefinitelyWrong-QA-Password-123!");
  await page.getByRole("button", { name: /sign in/i }).click();

  await expect(page.locator("body")).toContainText(
    /invalid|incorrect|failed|error|credentials|try again/i
  );
});

test("[KAN-4] TC-003 - Login with unregistered email", async ({ page }) => {
  await page.locator('input[type="email"]').fill("qa-unregistered@example.com");
  await page.locator('input[type="password"]').fill("TestPassword123!");
  await page.getByRole("button", { name: /sign in/i }).click();

  await expect(page.locator("body")).toContainText(
    /invalid|incorrect|failed|error|credentials|try again|not found/i
  );
});


test("[KAN-4] TC-004 - Submit login form with empty fields", async ({ page }) => {
  const emailField = page.locator('input[type="email"]');
  const passwordField = page.locator('input[type="password"]');

  await page.getByRole("button", { name: /sign in/i }).click();

  await expect(emailField).toHaveClass(/ant-input-status-error/);
  await expect(passwordField).toHaveClass(/ant-input-status-error/);
});


test("[KAN-4] TC-005 - Login with invalid email format", async ({ page }) => {
  const emailField = page.locator('input[type="email"]');

  await emailField.fill("invalid-email-format");
  await page.locator('input[type="password"]').fill("TestPassword123!");

  await expect(emailField).toHaveJSProperty("validity.typeMismatch", true);
});

test("[KAN-4] TC-006 - Verify password masking", async ({ page }) => {
  const passwordField = page.locator('input[type="password"]');

  await passwordField.fill("SamplePassword123!");

  await expect(passwordField).toHaveAttribute("type", "password");
});

test("[KAN-4] TC-001 - Login with valid credentials", async ({ page }) => {
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();

  await expect(page).not.toHaveURL(/\/login(?:[/?#]|$)/i);
  await expect(page.locator("body")).toContainText(/dashboard/i);
});
