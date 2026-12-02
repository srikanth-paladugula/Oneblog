// tests/home.spec.ts — E2E tests for the home page
import { test, expect } from "@playwright/test";

test.describe("Home Page", () => {
  test("shows the page title", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /latest posts/i })).toBeVisible();
  });

  test("navigates to blogs page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /blogs/i }).click();
    await expect(page.getByRole("heading", { name: /manage blogs/i })).toBeVisible();
  });

  test("navigates to settings page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /settings/i }).click();
    await expect(page.getByRole("heading", { name: /settings/i })).toBeVisible();
  });
});
