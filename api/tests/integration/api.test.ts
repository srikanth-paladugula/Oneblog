// tests/integration/api.test.ts — Fastify route integration tests
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../../src/app.js";
import type { FastifyInstance } from "fastify";

let app: FastifyInstance;
let authCookie: string;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
  // Generate a test JWT for authenticated routes
  const token = app.jwt.sign({ id: "test-user-id", email: "test@example.com" });
  authCookie = `access_token=${token}`;
});

afterAll(async () => {
  await app.close();
});

describe("Health check", () => {
  it("GET /api/health returns 200", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toHaveProperty("status", "ok");
  });
});

describe("Blog routes", () => {
  it("GET /api/blogs returns an array", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/blogs",
      headers: { cookie: authCookie },
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(JSON.parse(res.body))).toBe(true);
  });

  it("POST /api/blogs with invalid URL returns 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/blogs",
      headers: { cookie: authCookie },
      payload: { url: "not-a-url" },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("Post routes", () => {
  it("GET /api/posts returns paginated result", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/posts",
      headers: { cookie: authCookie },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty("posts");
    expect(body).toHaveProperty("total");
    expect(body).toHaveProperty("page");
  });
});

describe("Settings routes", () => {
  it("GET /api/settings returns settings object", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/settings",
      headers: { cookie: authCookie },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty("postLimitDefault");
    expect(body).toHaveProperty("scrapeIntervalMinutes");
  });
});
