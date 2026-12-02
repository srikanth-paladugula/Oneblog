// tests/read-status.spec.ts — E2E tests for mark as read / unread
import { test, expect } from "@playwright/test";

// Helper: log in and navigate to home
async function login(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByPlaceholder(/email/i).fill("test@oneblog.com");
  await page.getByPlaceholder(/password/i).fill("Test1234!");
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  // Wait for redirect to home / posts
  await page.waitForURL(/\/(home|$)/, { timeout: 10000 });
}

test.describe("Mark as Read / Unread", () => {
  test.use({ viewport: { width: 1400, height: 900 } }); // wide viewport to show reader panel

  test("API: mark as read then unread returns correct data", async ({ page, request }) => {
    // Log in via UI to get session cookies
    await login(page);

    // Get cookies from browser context for API calls
    const cookies = await page.context().cookies();
    const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join("; ");

    // Fetch posts to get a real post ID
    const postsRes = await request.get("http://localhost:3001/api/posts?limit=1", {
      headers: { Cookie: cookieHeader },
    });
    expect(postsRes.ok()).toBeTruthy();
    const postsData = await postsRes.json();
    expect(postsData.posts.length).toBeGreaterThan(0);
    const postId = postsData.posts[0].id;

    // Mark as read
    const readRes = await request.post(`http://localhost:3001/api/posts/${postId}/read`, {
      headers: { Cookie: cookieHeader },
    });
    expect(readRes.ok()).toBeTruthy();
    const readData = await readRes.json();
    console.log("Mark as read response:", JSON.stringify(readData));
    expect(readData.percentage).toBe(100);
    expect(readData.isRead).toBe(true);

    // Mark as unread
    const unreadRes = await request.delete(`http://localhost:3001/api/posts/${postId}/read`, {
      headers: { Cookie: cookieHeader },
    });
    console.log("Mark as unread status:", unreadRes.status());
    const unreadData = await unreadRes.json();
    console.log("Mark as unread response:", JSON.stringify(unreadData));
    expect(unreadRes.ok()).toBeTruthy();
    expect(unreadData.percentage).toBe(0);
    expect(unreadData.isRead).toBe(false);

    // Verify via GET that the post now shows unread
    const postRes = await request.get(`http://localhost:3001/api/posts/${postId}`, {
      headers: { Cookie: cookieHeader },
    });
    const postData = await postRes.json();
    console.log("Post after unread:", JSON.stringify({ readPercentage: postData.readPercentage, isRead: postData.isRead }));
    expect(postData.isRead).toBe(false);
    expect(postData.readPercentage).toBe(0);
  });

  test("UI: mark as read shows green, unread resets", async ({ page }) => {
    await login(page);

    // Wait for posts to load
    await page.waitForSelector("[data-post-id]", { timeout: 15000 });

    // Click the first post to open reader
    const firstPost = page.locator("[data-post-id]").first();
    const postId = await firstPost.getAttribute("data-post-id");
    await firstPost.click();

    // Wait for reader panel to load
    const readerToolbar = page.locator('[role="toolbar"][aria-label="Reader controls"]');
    await expect(readerToolbar).toBeVisible({ timeout: 10000 });

    // Find the mark as read/unread button
    const readBtn = readerToolbar.getByRole("button", { name: /mark as read|mark as unread/i });
    await expect(readBtn).toBeVisible();

    // Get initial state
    const initialLabel = await readBtn.getAttribute("aria-label");
    console.log("Initial button label:", initialLabel);

    if (initialLabel === "Mark as read") {
      // Mark as read
      await readBtn.click();
      // Wait for the button to switch to "Mark as unread"
      await expect(readBtn).toHaveAttribute("aria-label", "Mark as unread", { timeout: 5000 });
      // Check green color class
      await expect(readBtn).toHaveClass(/text-green-500/);

      // Check progress bar is green
      const progressBar = page.locator('[role="progressbar"] > div');
      await expect(progressBar).toHaveClass(/bg-green-500/);
      // Check progress bar width is 100%
      const width = await progressBar.evaluate((el) => el.style.width);
      expect(width).toBe("100%");

      // Now mark as unread
      await readBtn.click();
      await expect(readBtn).toHaveAttribute("aria-label", "Mark as read", { timeout: 5000 });
      // Green should be gone
      await expect(readBtn).not.toHaveClass(/text-green-500/);

      // Progress bar should reset
      const widthAfter = await progressBar.evaluate((el) => el.style.width);
      console.log("Progress bar width after unread:", widthAfter);
      expect(widthAfter).toBe("0%");
    } else {
      // Already read — mark as unread first
      await readBtn.click();
      await expect(readBtn).toHaveAttribute("aria-label", "Mark as read", { timeout: 5000 });
      await expect(readBtn).not.toHaveClass(/text-green-500/);

      // Then mark as read
      await readBtn.click();
      await expect(readBtn).toHaveAttribute("aria-label", "Mark as unread", { timeout: 5000 });
      await expect(readBtn).toHaveClass(/text-green-500/);
    }
  });
});
