// src/app.ts — Fastify application factory
import Fastify, { type FastifyError } from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import fastifyJwt from "@fastify/jwt";
import fastifyCookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config/env.js";
import { authRoutes, blogRoutes, bookmarkRoutes, postRoutes, settingsRoutes, userRoutes, shareRoutes } from "./api/routes/index.js";
import { registerAuthHook } from "./api/middleware/auth.middleware.js";
import { tracer, httpRequestDuration, SpanStatusCode } from "./config/telemetry.js";
import { logger } from "./config/logger.js";
import { trace } from "@opentelemetry/api";

// Extend Fastify request with correlation tracking
declare module "fastify" {
  interface FastifyRequest {
    correlationId?: string;
    startTime?: number;
  }
}

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: "info",
      transport:
        process.env.NODE_ENV !== "production"
          ? { target: "pino-pretty", options: { colorize: true } }
          : undefined,
    },
  });

  // ── Plugins ─────────────────────────────────────────
  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
  });

  await app.register(fastifyCookie);

  await app.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    cookie: { cookieName: "access_token", signed: false },
  });

  await app.register(rateLimit, {
    global: false, // only apply to routes that opt in
  });

  // ── Correlation ID + Telemetry Hooks ────────────────
  // Attach correlation ID (from OpenTelemetry trace context) to every request
  app.addHook("onRequest", async (request, reply) => {
    const span = trace.getActiveSpan();
    const correlationId = span?.spanContext().traceId ?? request.id;
    // Make it accessible throughout the request lifecycle
    request.correlationId = correlationId;
    // Set response header so clients can correlate
    reply.header("x-correlation-id", correlationId);
    // Store request start time for duration metric
    request.startTime = Date.now();
  });

  // Log + metric on response
  app.addHook("onResponse", async (request, reply) => {
    const durationMs = Date.now() - (request.startTime ?? Date.now());
    const correlationId = request.correlationId ?? request.id;

    httpRequestDuration.record(durationMs, {
      method: request.method,
      route: request.routeOptions?.url ?? request.url,
      status: String(reply.statusCode),
    });

    logger.info("HTTP request completed", { correlationId }, {
      method: request.method,
      url: request.url,
      route: request.routeOptions?.url ?? request.url,
      statusCode: reply.statusCode,
      durationMs,
    });
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "OneBlog API",
        description: "Aggregate & browse posts from multiple blogs",
        version: "1.0.0",
      },
      tags: [
        { name: "Auth", description: "Authentication & authorization" },
        { name: "Blogs", description: "Blog management" },
        { name: "Bookmarks", description: "Bookmark collections" },
        { name: "Posts", description: "Aggregated post feed" },
        { name: "Settings", description: "App configuration" },
        { name: "Users", description: "User search" },
        { name: "Sharing", description: "Blog sharing between users" },
      ],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: "/docs",
    uiConfig: { docExpansion: "list", deepLinking: true },
  });

  // ── Auth middleware ─────────────────────────────────
  registerAuthHook(app);

  // ── Routes ──────────────────────────────────────────
  await app.register(authRoutes);
  await app.register(blogRoutes);
  await app.register(bookmarkRoutes);
  await app.register(postRoutes);
  await app.register(settingsRoutes);
  await app.register(userRoutes);
  await app.register(shareRoutes);

  // ── Global error handler ────────────────────────────
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const correlationId = request.correlationId ?? request.id;
    const span = trace.getActiveSpan();
    if (span) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      span.recordException(error);
    }

    // Log full details for debugging
    logger.error("Unhandled error", { correlationId }, {
      error: error.message,
      stack: error.stack,
      url: request.url,
      method: request.method,
    });

    // Fastify validation errors (JSON schema)
    if (error.validation) {
      const messages = error.validation.map((v) => {
        const field = v.instancePath?.replace(/^\//, "") || v.params?.missingProperty || "field";
        return `${field}: ${v.message}`;
      });
      return reply.status(400).send({
        error: messages.join("; "),
        code: "VALIDATION_ERROR",
      });
    }

    // Rate limit exceeded
    if (error.statusCode === 429) {
      return reply.status(429).send({
        error: "Too many requests. Please wait a moment and try again.",
        code: "RATE_LIMIT",
      });
    }

    // Known HTTP errors (e.g. 400/401/403/404 thrown intentionally)
    if (error.statusCode && error.statusCode < 500) {
      return reply.status(error.statusCode).send({
        error: error.message || "Request could not be processed.",
        code: "CLIENT_ERROR",
      });
    }

    // Unknown server errors — never leak internals
    return reply.status(500).send({
      error: "Something went wrong. Please try again later.",
      code: "INTERNAL_ERROR",
    });
  });

  // ── 404 handler ─────────────────────────────────────
  app.setNotFoundHandler((request, reply) => {
    request.log.warn({ url: request.url, method: request.method }, "Route not found");
    return reply.status(404).send({
      error: "The requested resource was not found.",
      code: "NOT_FOUND",
    });
  });

  // ── Health check ────────────────────────────────────
  app.get("/api/health", { schema: { hide: true } }, async () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
  }));

  return app;
}
