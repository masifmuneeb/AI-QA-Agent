
import { test, expect } from "@playwright/test";

const BASE_URL =
  "https://ec2-3-144-47-9.us-east-2.compute.amazonaws.com";

const FORGOT_PASSWORD_URL =
  `${BASE_URL}/login/forgot-password`;

const REGISTERED_EMAIL = process.env.RESET_TEST_EMAIL;

async function openForgotPassword(page: any) {
  await page.goto(`${BASE_URL}/login`);

  await page.getByText(/forgot password/i).click();

  await expect(page).toHaveURL(/forgot-password/);
}

test("[KAN-5] TC-007 - Navigate to Forgot Password page", async ({ page }) => {
  await page.goto(`${BASE_URL}/login`);

  await page.getByText(/forgot password/i).click();

  await expect(page).toHaveURL(/forgot-password/);
  await expect(
    page.getByRole("heading", { name: /forgot password/i })
  ).toBeVisible();

  await expect(
    page.locator('input[formcontrolname="email"]')
  ).toBeVisible();
});

test("[KAN-5] TC-008 - Submit registered email address", async ({ page }) => {
  if (!REGISTERED_EMAIL) {
    throw new Error(
      "RESET_TEST_EMAIL is missing from the .env file."
    );
  }

  await page.goto(FORGOT_PASSWORD_URL);

  const emailField = page.locator('input[formcontrolname="email"]');

  await emailField.fill(REGISTERED_EMAIL);

  await page.getByRole("button", {
    name: /reset password/i
  }).click();

  await expect(
    page.getByText("If email exists, reset instructions were sent.")
  ).toBeVisible();
});

test("[KAN-5] TC-009 - Submit empty email field", async ({ page }) => {
  await page.goto(FORGOT_PASSWORD_URL);

  const emailField = page.locator('input[formcontrolname="email"]');

  await expect(emailField).toBeEmpty();

  await page.getByRole("button", {
    name: /reset password/i
  }).click();

  await expect(emailField).toBeVisible();
  await expect(emailField).toBeEmpty();

  await expect(
    page.getByText("If email exists, reset instructions were sent.")
  ).toHaveCount(0);
});

test("[KAN-5] TC-010 - Submit invalid email format", async ({ page }) => {
  await page.goto(FORGOT_PASSWORD_URL);

  const emailField = page.locator('input[formcontrolname="email"]');

  await emailField.fill("invalid-email");

  const isValid = await emailField.evaluate(
    (element: HTMLInputElement) => element.validity.valid
  );

  expect(isValid).toBe(false);

  await page.getByRole("button", {
    name: /reset password/i
  }).click();

  await expect(emailField).toHaveValue("invalid-email");
  await expect(
    page.getByText("If email exists, reset instructions were sent.")
  ).toHaveCount(0);
});

test("[KAN-5] TC-011 - Submit unregistered email address", async ({ page }) => {
  await page.goto(FORGOT_PASSWORD_URL);

  const emailField = page.locator('input[formcontrolname="email"]');

  await emailField.fill("qa-unregistered-2026@example.invalid");

  await page.getByRole("button", {
    name: /reset password/i
  }).click();

  await expect(
    page.getByText("If email exists, reset instructions were sent.")
  ).toBeVisible();
});
