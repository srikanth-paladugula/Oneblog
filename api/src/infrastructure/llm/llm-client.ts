// src/infrastructure/llm/llm-client.ts — Unified LLM API client using native fetch
import { withSpan, llmRequestDuration, llmRequestCounter, llmErrorCounter } from "../../config/telemetry.js";
import { logger } from "../../config/logger.js";

export interface LLMRequest {
  provider: string;
  model: string;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  endpointUrl?: string;
}

/** Call an LLM provider and return the text response */
export async function callLLM(req: LLMRequest): Promise<string> {
  return withSpan("llm.call", {
    "llm.provider": req.provider,
    "llm.model": req.model,
  }, async (span) => {
    const startTime = Date.now();
    llmRequestCounter.add(1, { provider: req.provider, model: req.model });

    try {
      let result: string;
      switch (req.provider) {
        case "openai":
          result = await callOpenAI(req);
          break;
        case "google":
          result = await callGoogle(req);
          break;
        case "anthropic":
          result = await callAnthropic(req);
          break;
        case "groq":
          result = await callGroq(req);
          break;
        case "azure-foundry":
          result = await callAzureFoundry(req);
          break;
        default:
          throw new Error(`Unsupported LLM provider: ${req.provider}`);
      }

      const durationMs = Date.now() - startTime;
      llmRequestDuration.record(durationMs, { provider: req.provider, model: req.model });
      span.setAttribute("llm.durationMs", durationMs);
      span.setAttribute("llm.responseLength", result.length);
      logger.info(`LLM call completed`, undefined, {
        provider: req.provider,
        model: req.model,
        durationMs,
        responseLength: result.length,
      });
      return result;
    } catch (err) {
      const durationMs = Date.now() - startTime;
      llmErrorCounter.add(1, { provider: req.provider, model: req.model });
      llmRequestDuration.record(durationMs, { provider: req.provider, model: req.model, error: "true" });
      logger.error(`LLM call failed`, undefined, {
        provider: req.provider,
        model: req.model,
        durationMs,
        error: (err as Error).message,
      });
      throw err;
    }
  });
}

async function callOpenAI({ model, apiKey, systemPrompt, userPrompt }: LLMRequest): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? `OpenAI API error (${res.status})`;
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    choices: { message: { content: string } }[];
  };
  return data.choices[0]?.message?.content?.trim() ?? "";
}

async function callGoogle({ model, apiKey, systemPrompt, userPrompt }: LLMRequest): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: { maxOutputTokens: 1024 },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? `Google AI API error (${res.status})`;
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    candidates: { content: { parts: { text: string }[] } }[];
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
}

async function callAnthropic({ model, apiKey, systemPrompt, userPrompt }: LLMRequest): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? `Anthropic API error (${res.status})`;
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    content: { type: string; text: string }[];
  };
  return data.content?.find((c) => c.type === "text")?.text?.trim() ?? "";
}

async function callGroq({ model, apiKey, systemPrompt, userPrompt }: LLMRequest): Promise<string> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? `Groq API error (${res.status})`;
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    choices: { message: { content: string } }[];
  };
  return data.choices[0]?.message?.content?.trim() ?? "";
}

async function callAzureFoundry({ model, apiKey, systemPrompt, userPrompt, endpointUrl }: LLMRequest): Promise<string> {
  if (!endpointUrl) {
    throw new Error("Azure AI Foundry requires an endpoint URL");
  }

  // Ensure endpoint ends with /chat/completions
  let url = endpointUrl.replace(/\/+$/, "");
  if (!url.endsWith("/chat/completions")) {
    url += "/chat/completions";
  }
  // Add api-version if not present
  if (!url.includes("api-version")) {
    url += (url.includes("?") ? "&" : "?") + "api-version=2024-12-01-preview";
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = (body as any)?.error?.message ?? `Azure AI Foundry API error (${res.status})`;
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    choices: { message: { content: string } }[];
  };
  return data.choices[0]?.message?.content?.trim() ?? "";
}
