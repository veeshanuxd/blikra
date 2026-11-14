const COORDINATE_LEAK = /\b(?:lat(?:itude)?|lon(?:gitude)?|gps|coordinates?)\b|[-+]?\d{1,3}\.\d{4,}/i;

export function containsCoordinates(text: string): boolean {
  return COORDINATE_LEAK.test(text);
}

export function stripCoordinateText(text: string | null): string | null {
  if (text == null) return null;
  const cleaned = text.replace(COORDINATE_LEAK, "").replace(/\s{2,}/g, " ").trim();
  if (!cleaned || containsCoordinates(cleaned)) return null;
  return cleaned;
}
