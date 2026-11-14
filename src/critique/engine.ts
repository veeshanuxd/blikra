import { parseModelOutput, toCritique, CritiqueOutputError } from "./parse";
import { buildSystemPrompt, buildUserPrompt } from "./rubric";
import { findContradictions, hedgingMessage } from "./consistency";
import type { Critique, CritiqueRequest } from "./types";

export class CritiqueRequestError extends Error {
  status: number;
  code: "missing_key" | "bad_request" | "upstream" | "invalid_output";

  constructor(status: number, code: CritiqueRequestError["code"], message: string) {
    super(message);
    this.name = "CritiqueRequestError";
    this.status = status;
    this.code = code;
  }
}

export interface EngineOptions {
  apiKey: string;
  fetchImpl?: typeof fetch;
  model?: string;
  maxAttempts?: number;
}

export const DEFAULT_MODEL = "gemini-3.6-flash";
export const REQUEST_TIMEOUT_MS = 120_000;

export function resolveModel(explicit?: string): string {
  const fromEnv = typeof process !== "undefined" ? process.env.GEMINI_MODEL : undefined;
  return explicit?.trim() || fromEnv?.trim() || DEFAULT_MODEL;
}

function friendlyUpstream(status: number): string {
  if (status === 400) return "The critique service couldn't read this photograph. Try another image.";
  if (status === 403 || status === 401) return "The critique key was rejected. Check the server key, or the optional key in Settings.";
  if (status === 429) return "The critique service is busy. Wait a moment and try again.";
  return "The critique service didn't answer. Check the connection and try again.";
}

async function generate(
  fetchImpl: typeof fetch,
  apiKey: string,
  input: CritiqueRequest,
  repairNote: string,
  model: string,
): Promise<string> {
  const userText = repairNote
    ? `${buildUserPrompt(input)}\n\nYour previous reply was rejected: ${repairNote}\nReturn only a corrected JSON object.`
    : buildUserPrompt(input);

  let response: Response;
  try {
    response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt(input.experienceLevel) }] },
          contents: [
            {
              role: "user",
              parts: [
                { text: userText },
                { inlineData: { mimeType: input.mimeType, data: input.imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 8192,
            responseMimeType: "application/json",
          },
        }),
      },
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "AbortError" || name === "TimeoutError") {
      throw new CritiqueRequestError(504, "upstream", "This look is taking too long. Try again in a moment.");
    }
    throw new CritiqueRequestError(502, "upstream", "The critique service didn't answer. Check the connection and try again.");
  }

  if (!response.ok) {
    throw new CritiqueRequestError(502, "upstream", friendlyUpstream(response.status));
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    promptFeedback?: { blockReason?: string };
  };
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("\n").trim();
  if (!text) {
    const reason = payload.promptFeedback?.blockReason;
    throw new CritiqueRequestError(
      502,
      "upstream",
      reason ? `The model declined this photograph (${reason}). Try another image.` : "The model returned an empty critique.",
    );
  }
  return text;
}

export async function runCritique(input: CritiqueRequest, options: EngineOptions): Promise<Critique> {
  if (!options.apiKey.trim()) {
    throw new CritiqueRequestError(
      503,
      "missing_key",
      "Blikra doesn't have a critique key yet. Add your own under Settings, or set GEMINI_API_KEY for the server.",
    );
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const maxAttempts = options.maxAttempts ?? 2;
  const model = resolveModel(options.model);
  let repairNote = "";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let text: string;
    try {
      text = await generate(fetchImpl, options.apiKey.trim(), input, repairNote, model);
    } catch (error) {
      if (error instanceof CritiqueRequestError && error.code === "upstream" && attempt < maxAttempts) {
        repairNote = error.message;
        continue;
      }
      throw error;
    }

    try {
      const critique = toCritique(parseModelOutput(text), model);
      const problems = [hedgingMessage(critique.scores), findContradictions(critique)].filter(Boolean);
      if (problems.length > 0) {
        repairNote = problems.join(" ");
        if (attempt === maxAttempts) return critique;
        continue;
      }
      return critique;
    } catch (error) {
      repairNote = error instanceof CritiqueOutputError ? error.message : "The JSON did not match the rubric.";
    }
  }

  throw new CritiqueRequestError(
    502,
    "invalid_output",
    "The critique came back in a shape we couldn't trust, so nothing was scored. Please try again.",
  );
}
