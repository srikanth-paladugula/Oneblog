// src/config/telemetry.ts — Azure Application Insights + OpenTelemetry setup
// MUST be imported before any other application module to ensure auto-instrumentation.
import { useAzureMonitor, shutdownAzureMonitor } from "@azure/monitor-opentelemetry";
import { trace, metrics, context, SpanStatusCode, type Span } from "@opentelemetry/api";

const connectionString = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING;

if (connectionString) {
  useAzureMonitor({
    azureMonitorExporterOptions: { connectionString },
    samplingRatio: 1.0, // capture all telemetry; tune down in high-traffic production
  });
  console.log("📡  Application Insights telemetry enabled");
} else {
  console.log("📡  Application Insights connection string not set — telemetry disabled");
}

// ── Convenience exports ────────────────────────────────

export const tracer = trace.getTracer("oneblog-api");
export const meter = metrics.getMeter("oneblog-api");

/** Wrap an async operation in a named span, propagating the current context. */
export async function withSpan<T>(
  name: string,
  attributes: Record<string, string | number | boolean>,
  fn: (span: Span) => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(name, { attributes }, async (span) => {
    try {
      const result = await fn(span);
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: (err as Error).message });
      span.recordException(err as Error);
      throw err;
    } finally {
      span.end();
    }
  });
}

/** Graceful shutdown — flush pending telemetry before process exit. */
export async function shutdownTelemetry(): Promise<void> {
  if (connectionString) {
    await shutdownAzureMonitor();
  }
}

// ── Common Metrics ─────────────────────────────────────

export const httpRequestDuration = meter.createHistogram("http.request.duration_ms", {
  description: "HTTP request duration in milliseconds",
  unit: "ms",
});

export const scraperRunCounter = meter.createCounter("scraper.runs.total", {
  description: "Total number of scraper runs",
});

export const scraperErrorCounter = meter.createCounter("scraper.errors.total", {
  description: "Total number of scraper errors",
});

export const scraperNewPostsCounter = meter.createCounter("scraper.new_posts.total", {
  description: "Total number of new posts scraped",
});

export const llmRequestDuration = meter.createHistogram("llm.request.duration_ms", {
  description: "LLM API request duration in milliseconds",
  unit: "ms",
});

export const llmRequestCounter = meter.createCounter("llm.requests.total", {
  description: "Total LLM API requests",
});

export const llmErrorCounter = meter.createCounter("llm.errors.total", {
  description: "Total LLM API errors",
});

export { trace, context, SpanStatusCode };
