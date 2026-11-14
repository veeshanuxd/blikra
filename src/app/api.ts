import type { Critique, CritiqueRequest } from "../critique/types";

export async function requestCritique(input: CritiqueRequest, userApiKey?: string): Promise<Critique> {
  let response: Response;
  try {
    response = await fetch("/api/critique", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...input,
        userApiKey: userApiKey?.trim() ? userApiKey.trim() : undefined,
      }),
    });
  } catch {
    throw new Error("I couldn't reach the critique service. Check the connection and try again.");
  }

  const payload = (await response.json().catch(() => null)) as { critique?: Critique; error?: string } | null;
  if (!response.ok || !payload?.critique) {
    throw new Error(payload?.error || "I couldn't finish looking at this photograph. Please try again.");
  }
  return payload.critique;
}

export function composeIntent(chips: string[], note: string): string | null {
  const parts = [...chips, note.trim()].map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(". ").replace(/\.\s*\./g, ".");
}
