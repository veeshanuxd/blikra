/** Degrees are clockwise. A negative tilt drops the left side of the line. */

export function tiltLabel(deg: number | null | undefined): string | null {
  if (deg == null || Number.isNaN(deg)) return null;
  if (Math.abs(deg) < 0.5) return "Level";
  const shown = Math.round(Math.abs(deg));
  return `Tilted ${shown}° ${deg < 0 ? "left" : "right"}`;
}

/** A horizon line in a 0–100 box. A missing tilt stays level and makes no claim. */
export function horizonLine(tilt: number | null | undefined, horizonY: number | null | undefined): { y1: number; y2: number; label: string | null } {
  const y = (horizonY == null ? 0.5 : horizonY) * 100;
  const deg = tilt ?? 0;
  const rise = Math.tan((deg * Math.PI) / 180) * 100;
  return { y1: y - rise / 2, y2: y + rise / 2, label: tiltLabel(tilt) };
}
