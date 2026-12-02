// tests/unit/env.test.ts — Environment config validation tests
import { describe, it, expect } from "vitest";
import { z } from "zod";

// Replicate the schema to test independently
const envSchema = z.object({
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().default("file:./dev.db"),
  POST_LIMIT_DEFAULT: z.coerce.number().int().positive().default(20),
  SCRAPE_INTERVAL_MINUTES: z.coerce.number().int().positive().default(30),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
});

describe("envSchema", () => {
  it("provides sensible defaults when env is empty", () => {
    const result = envSchema.parse({});
    expect(result.PORT).toBe(3001);
    expect(result.HOST).toBe("0.0.0.0");
    expect(result.POST_LIMIT_DEFAULT).toBe(20);
  });

  it("coerces PORT from string", () => {
    const result = envSchema.parse({ PORT: "8080" });
    expect(result.PORT).toBe(8080);
  });

  it("rejects negative POST_LIMIT_DEFAULT", () => {
    const result = envSchema.safeParse({ POST_LIMIT_DEFAULT: "-1" });
    expect(result.success).toBe(false);
  });
});
