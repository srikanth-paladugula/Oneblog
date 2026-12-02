// src/config/logger.ts — Structured logger with correlation ID propagation
import { trace, context } from "@opentelemetry/api";
import { randomUUID } from "node:crypto";

export interface LogContext {
  correlationId: string;
  [key: string]: unknown;
}

type LogLevel = "info" | "warn" | "error" | "debug";

function getActiveCorrelationId(): string | undefined {
  const span = trace.getActiveSpan();
  if (span) {
    const ctx = span.spanContext();
    return ctx.traceId;
  }
  return undefined;
}

function formatLog(level: LogLevel, message: string, ctx?: Partial<LogContext>, extra?: Record<string, unknown>) {
  const correlationId = ctx?.correlationId ?? getActiveCorrelationId() ?? "no-trace";
  const timestamp = new Date().toISOString();
  return {
    timestamp,
    level,
    correlationId,
    message,
    ...extra,
  };
}

export const logger = {
  info(message: string, ctx?: Partial<LogContext>, extra?: Record<string, unknown>) {
    console.log(JSON.stringify(formatLog("info", message, ctx, extra)));
  },
  warn(message: string, ctx?: Partial<LogContext>, extra?: Record<string, unknown>) {
    console.warn(JSON.stringify(formatLog("warn", message, ctx, extra)));
  },
  error(message: string, ctx?: Partial<LogContext>, extra?: Record<string, unknown>) {
    console.error(JSON.stringify(formatLog("error", message, ctx, extra)));
  },
  debug(message: string, ctx?: Partial<LogContext>, extra?: Record<string, unknown>) {
    if (process.env.NODE_ENV !== "production") {
      console.debug(JSON.stringify(formatLog("debug", message, ctx, extra)));
    }
  },

  /** Create a child logger with a fixed correlation ID */
  child(correlationId: string) {
    const ctx: LogContext = { correlationId };
    return {
      info: (msg: string, extra?: Record<string, unknown>) => logger.info(msg, ctx, extra),
      warn: (msg: string, extra?: Record<string, unknown>) => logger.warn(msg, ctx, extra),
      error: (msg: string, extra?: Record<string, unknown>) => logger.error(msg, ctx, extra),
      debug: (msg: string, extra?: Record<string, unknown>) => logger.debug(msg, ctx, extra),
    };
  },
};

/** Generate a new correlation ID (for operations not started by an HTTP request) */
export function generateCorrelationId(): string {
  return randomUUID();
}
