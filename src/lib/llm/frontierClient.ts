import { callLocalSubCli } from "@/lib/llm/localSubCli";
import type { ByokSettings } from "@/types/hardware";

export type FrontierProvider =
  | "gateway"
  | "openrouter"
  | "openai"
  | "anthropic"
  | "gemini"
  | "ollama"
  | "claude-cli"
  | "codex-cli";

export interface FrontierCallOptions {
  baseUrl?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface FrontierCallResult {
  text: string;
  modelUsed: string;
}

export interface ResolvedProviderAuth {
  provider: FrontierProvider;
  apiKey: string;
  isServerFunded: boolean;
  baseUrl?: string;
  model?: string;
}

export const FRONTIER_MODEL_DEFAULTS = {
  gateway: [
    "google/gemini-4-hydrogen",
    "google/gemini-3.8-flash",
    "openai/gpt-6.3-astra",
  ] as const,
  openrouter: [
    "google/gemini-3.8-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-5",
  ] as const,
  openai: ["gpt-6.3-astra", "gpt-6.2-sol"] as const,
  anthropic: ["claude-sonnet-5-5", "claude-opus-5-5"] as const,
  gemini: ["gemini-4-neon", "gemini-4-hydrogen", "gemini-3.8-flash"] as const,
  ollama: ["qwen2.5:1.5b"] as const,
};

export const IMAGE_MODEL_DEFAULTS = {
  gateway: ["google/gemini-3.1-flash-image", "openai/gpt-image-2"] as const,
  openrouter: ["google/gemini-3.1-flash-image", "openai/gpt-image-2"] as const,
  gemini: ["gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-2.0-flash"] as const,
  openai: ["gpt-image-1", "dall-e-3"] as const,
};

function dedupeModels(candidates: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function getModelChain(
  provider: FrontierProvider,
  explicitModel?: string
): string[] {
  if (provider === "gateway") {
    return dedupeModels([
      explicitModel,
      process.env.AI_GATEWAY_MODEL,
      ...FRONTIER_MODEL_DEFAULTS.gateway,
    ]);
  }
  if (provider === "openrouter") {
    return dedupeModels([
      explicitModel,
      process.env.OPENROUTER_MODEL,
      ...FRONTIER_MODEL_DEFAULTS.openrouter,
    ]);
  }
  if (provider === "openai") {
    return dedupeModels([
      explicitModel,
      process.env.OPENAI_MODEL,
      ...FRONTIER_MODEL_DEFAULTS.openai,
    ]);
  }
  if (provider === "anthropic") {
    return dedupeModels([
      explicitModel,
      process.env.ANTHROPIC_MODEL,
      ...FRONTIER_MODEL_DEFAULTS.anthropic,
    ]);
  }
  if (provider === "gemini") {
    return dedupeModels([
      explicitModel,
      process.env.GEMINI_MODEL,
      ...FRONTIER_MODEL_DEFAULTS.gemini,
    ]);
  }
  if (provider === "ollama") {
    return dedupeModels([
      explicitModel,
      process.env.OLLAMA_MODEL,
      ...FRONTIER_MODEL_DEFAULTS.ollama,
    ]);
  }
  return [provider];
}

export function getImageModelChain(
  provider: "gateway" | "openrouter" | "gemini" | "openai",
  explicitModel?: string
): string[] {
  if (provider === "gateway") {
    return dedupeModels([
      explicitModel,
      process.env.AI_GATEWAY_IMAGE_MODEL,
      ...IMAGE_MODEL_DEFAULTS.gateway,
    ]);
  }
  if (provider === "openrouter") {
    return dedupeModels([
      explicitModel,
      process.env.OPENROUTER_IMAGE_MODEL,
      ...IMAGE_MODEL_DEFAULTS.openrouter,
    ]);
  }
  if (provider === "gemini") {
    return dedupeModels([
      explicitModel,
      process.env.GEMINI_IMAGE_MODEL,
      ...IMAGE_MODEL_DEFAULTS.gemini,
    ]);
  }
  return dedupeModels([
    explicitModel,
    process.env.OPENAI_IMAGE_MODEL,
    ...IMAGE_MODEL_DEFAULTS.openai,
  ]);
}

export function resolveProviderAndKey(
  requestedProvider: ByokSettings["provider"] | undefined,
  suppliedKey: string | undefined,
  options?: {
    ollamaUrl?: string;
    ollamaModel?: string;
    allowLocalCli?: boolean;
  }
): ResolvedProviderAuth | null {
  const cleanKey = suppliedKey?.trim() ?? "";
  const allowLocalCli = Boolean(options?.allowLocalCli);

  if (requestedProvider === "claude-cli" || requestedProvider === "codex-cli") {
    return allowLocalCli
      ? { provider: requestedProvider, apiKey: "local-cli", isServerFunded: false }
      : null;
  }

  if (requestedProvider === "ollama") {
    if (!allowLocalCli) return null;
    return {
      provider: "ollama",
      apiKey: cleanKey || "ollama",
      isServerFunded: false,
      baseUrl: (
        options?.ollamaUrl?.trim() ||
        process.env.OLLAMA_BASE_URL?.trim() ||
        "http://127.0.0.1:11434/v1"
      ).replace(/\/$/, ""),
      model:
        options?.ollamaModel?.trim() ||
        process.env.OLLAMA_MODEL?.trim() ||
        "qwen2.5:1.5b",
    };
  }

  if (requestedProvider && requestedProvider !== "auto") {
    const envKey =
      requestedProvider === "gateway"
        ? process.env.AI_GATEWAY_API_KEY
        : requestedProvider === "openrouter"
        ? process.env.OPENROUTER_API_KEY
        : requestedProvider === "openai"
        ? process.env.OPENAI_API_KEY
        : requestedProvider === "anthropic"
        ? process.env.ANTHROPIC_API_KEY
        : process.env.GEMINI_API_KEY;
    const key = cleanKey || envKey?.trim() || "";
    return key
      ? { provider: requestedProvider, apiKey: key, isServerFunded: !cleanKey }
      : null;
  }

  // Auto-detect BYOK key prefix
  if (cleanKey) {
    if (cleanKey.startsWith("vck_")) {
      return { provider: "gateway", apiKey: cleanKey, isServerFunded: false };
    }
    if (cleanKey.startsWith("sk-or-")) {
      return { provider: "openrouter", apiKey: cleanKey, isServerFunded: false };
    }
    if (cleanKey.startsWith("sk-ant-")) {
      return { provider: "anthropic", apiKey: cleanKey, isServerFunded: false };
    }
    if (cleanKey.startsWith("AIza")) {
      return { provider: "gemini", apiKey: cleanKey, isServerFunded: false };
    }
    return { provider: "openai", apiKey: cleanKey, isServerFunded: false };
  }

  // Server-funded env var resolution (prefer unified gateways, then Gemini, OpenAI, Anthropic)
  if (process.env.AI_GATEWAY_API_KEY?.trim()) {
    return {
      provider: "gateway",
      apiKey: process.env.AI_GATEWAY_API_KEY.trim(),
      isServerFunded: true,
    };
  }
  if (process.env.OPENROUTER_API_KEY?.trim()) {
    return {
      provider: "openrouter",
      apiKey: process.env.OPENROUTER_API_KEY.trim(),
      isServerFunded: true,
    };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    return {
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY.trim(),
      isServerFunded: true,
    };
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY.trim(),
      isServerFunded: true,
    };
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    return {
      provider: "anthropic",
      apiKey: process.env.ANTHROPIC_API_KEY.trim(),
      isServerFunded: true,
    };
  }
  if (process.env.OLLAMA_BASE_URL?.trim() || process.env.OLLAMA_MODEL?.trim()) {
    return {
      provider: "ollama",
      apiKey: "ollama",
      isServerFunded: false,
      baseUrl: (
        process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434/v1"
      ).replace(/\/$/, ""),
      model: process.env.OLLAMA_MODEL?.trim() || "qwen2.5:1.5b",
    };
  }
  if (
    allowLocalCli &&
    (process.env.MAKEABLE_USE_LOCAL_SUB === "1" ||
      process.env.DETENT_USE_LOCAL_SUB === "1")
  ) {
    return { provider: "claude-cli", apiKey: "local-cli", isServerFunded: false };
  }
  return null;
}

function isRetryableModelMismatch(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  if (status === 400 || status === 403) {
    return /model|not_found|does not exist|unsupported|not available|permission|invalid_model/i.test(
      bodyText
    );
  }
  return false;
}

export async function callFrontierJsonLlm(
  provider: FrontierProvider,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  options?: FrontierCallOptions
): Promise<FrontierCallResult> {
  if (provider === "claude-cli" || provider === "codex-cli") {
    const text = await callLocalSubCli(provider, systemPrompt, userPrompt);
    return { text, modelUsed: provider };
  }

  const models = getModelChain(provider, options?.model);
  const timeoutMs = provider === "ollama" ? 45_000 : 35_000;
  const maxTokens = options?.maxTokens ?? 2200;
  const temperature = options?.temperature ?? 0.55;

  let lastError: Error | null = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const hasFallback = i < models.length - 1;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (
        provider === "gateway" ||
        provider === "openrouter" ||
        provider === "openai" ||
        provider === "ollama"
      ) {
        const baseUrl =
          provider === "gateway"
            ? (
                process.env.AI_GATEWAY_BASE_URL?.trim() ||
                "https://ai-gateway.vercel.sh/v1"
              ).replace(/\/$/, "")
            : provider === "openrouter"
            ? (
                process.env.OPENROUTER_BASE_URL?.trim() ||
                "https://openrouter.ai/api/v1"
              ).replace(/\/$/, "")
            : provider === "ollama"
            ? (options?.baseUrl || "http://127.0.0.1:11434/v1").replace(/\/$/, "")
            : (
                process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
              ).replace(/\/$/, "");

        const payload: Record<string, unknown> = {
          model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        };
        if (provider === "ollama") {
          payload.temperature = temperature;
        } else if (provider === "gateway" || provider === "openrouter") {
          payload.max_tokens = maxTokens;
          payload.temperature = temperature;
        } else {
          // Modern frontier OpenAI models use max_completion_tokens; omit temperature for reasoning-safe compatibility
          payload.max_completion_tokens = maxTokens;
        }

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        };
        if (provider === "openrouter") {
          headers["HTTP-Referer"] = "https://makeable.ajaysurie.com";
          headers["X-Title"] = "Makeable";
        }

        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          if (hasFallback && isRetryableModelMismatch(res.status, errText)) {
            lastError = new Error(`${provider} (${model}) HTTP ${res.status}`);
            continue;
          }
          throw new Error(`${provider} (${model}) HTTP ${res.status}`);
        }

        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        return {
          text: data.choices?.[0]?.message?.content ?? "",
          modelUsed: model,
        };
      }

      if (provider === "anthropic") {
        const baseUrl = (
          process.env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com"
        ).replace(/\/$/, "");

        const res = await fetch(`${baseUrl}/v1/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            system: systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
          }),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          if (hasFallback && isRetryableModelMismatch(res.status, errText)) {
            lastError = new Error(`Anthropic (${model}) HTTP ${res.status}`);
            continue;
          }
          throw new Error(`Anthropic (${model}) HTTP ${res.status}`);
        }

        const data = (await res.json()) as {
          content?: Array<{ type?: string; text?: string }>;
        };
        return {
          text: data.content?.find((c) => c.type === "text")?.text ?? "",
          modelUsed: model,
        };
      }

      // Gemini Developer API (gemini-4-neon -> gemini-4-hydrogen -> gemini-3.8-flash)
      const gemBase = (
        process.env.GEMINI_BASE_URL?.trim() ||
        "https://generativelanguage.googleapis.com"
      ).replace(/\/$/, "");
      const url = `${gemBase}/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        if (hasFallback && isRetryableModelMismatch(res.status, errText)) {
          lastError = new Error(`Gemini (${model}) HTTP ${res.status}`);
          continue;
        }
        throw new Error(`Gemini (${model}) HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return {
        text: data.candidates?.[0]?.content?.parts?.[0]?.text ?? "",
        modelUsed: model,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (!hasFallback) throw lastError;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError ?? new Error(`All frontier models failed for ${provider}`);
}
