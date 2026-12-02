// tests/unit/dtos.test.ts — Validation tests for DTOs
import { describe, it, expect } from "vitest";
import { CreateBlogSchema } from "../../src/domain/dtos/blog.dto.js";
import { PostQuerySchema } from "../../src/domain/dtos/post.dto.js";
import { UpdateSettingsSchema } from "../../src/domain/dtos/settings.dto.js";

describe("CreateBlogSchema", () => {
  it("accepts a valid URL", () => {
    const result = CreateBlogSchema.safeParse({ url: "https://example.com/blog" });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid URL", () => {
    const result = CreateBlogSchema.safeParse({ url: "not-a-url" });
    expect(result.success).toBe(false);
  });

  it("rejects missing url field", () => {
    const result = CreateBlogSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("PostQuerySchema", () => {
  it("provides defaults for page and limit", () => {
    const result = PostQuerySchema.parse({});
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
  });

  it("coerces string numbers", () => {
    const result = PostQuerySchema.parse({ page: "3", limit: "10" });
    expect(result.page).toBe(3);
    expect(result.limit).toBe(10);
  });

  it("rejects limit > 100", () => {
    const result = PostQuerySchema.safeParse({ limit: 200 });
    expect(result.success).toBe(false);
  });

  it("accepts optional blogId filter", () => {
    const result = PostQuerySchema.parse({ blogId: "abc-123" });
    expect(result.blogId).toBe("abc-123");
  });
});

describe("UpdateSettingsSchema", () => {
  it("accepts partial updates", () => {
    const result = UpdateSettingsSchema.parse({ postLimitDefault: 50 });
    expect(result.postLimitDefault).toBe(50);
    expect(result.scrapeIntervalMinutes).toBeUndefined();
  });

  it("rejects non-positive numbers", () => {
    const result = UpdateSettingsSchema.safeParse({ postLimitDefault: -5 });
    expect(result.success).toBe(false);
  });
});
