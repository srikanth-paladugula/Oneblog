// tests/blogs.spec.ts — E2E tests for blog management
import { test, expect } from "@playwright/test";

test.describe("Blog Management", () => {
  test("shows the add blog form", async ({ page }) => {
    await page.goto("/blogs");
    await expect(page.getByPlaceholder(/https:\/\/example/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /add blog/i })).toBeVisible();
  });

  test("rejects invalid URL submission", async ({ page }) => {
    await page.goto("/blogs");
    await page.getByPlaceholder(/https:\/\/example/i).fill("not-a-url");
    await page.getByRole("button", { name: /add blog/i }).click();
    // The browser's native validation should prevent submission, or API returns error
    // Check the form is still visible (no navigation away)
    await expect(page.getByPlaceholder(/https:\/\/example/i)).toBeVisible();
  });
});
