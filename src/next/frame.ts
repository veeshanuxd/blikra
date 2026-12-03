/** How far to slide the photo so a note sheet does not cover the subject. */

export function photoShift({
  photoTop,
  photoHeight,
  bandTop,
  bandBottom,
  anchorY,
  align = "rest",
}: {
  photoTop: number;
  photoHeight: number;
  bandTop: number;
  bandBottom: number;
  /** Stage-relative Y of the open note, or null when the sheet has no spot. */
  anchorY: number | null;
  /** "top" puts the photo under the header. "rest" sits it on the sheet. */
  align?: "top" | "rest";
}): number {
  const band = bandBottom - bandTop;
  if (photoHeight <= 0 || band <= 8) return 0;

  if (photoHeight <= band) {
    const rested = bandBottom - photoHeight - photoTop;
    const cleared = bandTop - photoTop;
    return align === "top" ? cleared : Math.max(rested, cleared);
  }

  const coverMin = bandBottom - (photoTop + photoHeight);
  const coverMax = bandTop - photoTop;
  if (anchorY == null) return align === "top" ? coverMax : (coverMin + coverMax) / 2;

  const margin = Math.min(36, band / 3);
  const target = Math.min(bandBottom - margin, Math.max(bandTop + margin, bandTop + band * 0.4));
  return Math.min(coverMax, Math.max(coverMin, target - anchorY));
}
