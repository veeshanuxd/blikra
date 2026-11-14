function coordinatePattern(): RegExp {
  return /\b(?:lat(?:itude)?|lon(?:gitude)?|gps|coordinates?)\b|[-+]?\d{1,3}\.\d{4,}/gi;
}

export function containsCoordinates(text: string): boolean {
  return coordinatePattern().test(text);
}

/** Removes every coordinate-like token. Returns null when nothing safe remains. Never returns the original text. */
export function stripCoordinateText(text: string | null): string | null {
  if (text == null) return null;
  const cleaned = text
    .replace(coordinatePattern(), "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;])/g, "$1")
    .trim();
  if (!cleaned || !/[a-z]/i.test(cleaned) || containsCoordinates(cleaned)) return null;
  return cleaned;
}

export function withoutCoordinates(text: string, fallback: string): string {
  return stripCoordinateText(text) ?? fallback;
}
