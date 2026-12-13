import { callLocalSubCli } from "@/lib/llm/localSubCli";

export type FrontierProvider =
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

export const FRONTIER_MODEL_DEFAULTS = {
  openai: ["gpt-6.3-astra", "gpt-6.2-sol"] as const,
  anthropic: ["claude-sonnet-5-5", "claude-opus-5-5"] as const,
  gemini: ["gemini-4-neon", "gemini-4-hydrogen", "gemini-3.8-flash"] as const,
  ollama: ["qwen2.5:1.5b"] as const,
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

function isRetryableModelMismatch(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  if (status === 400 || status === 403) {
    return /model|not_found|does not exist|unsupported|not available|permission/i.test(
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
      if (provider === "openai" || provider === "ollama") {
        const baseUrl =
          provider === "ollama"
            ? (options?.baseUrl || "http://127.0.0.1:11434/v1").replace(/\/$/, "")
            : (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(
                /\/$/,
                ""
              );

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
        } else {
          // Modern frontier OpenAI models use max_completion_tokens; omit temperature for reasoning-safe compatibility
          payload.max_completion_tokens = maxTokens;
        }

        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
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
