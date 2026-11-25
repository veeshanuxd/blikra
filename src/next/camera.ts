import type { ExifFacts } from "../critique/types";
import type { StoredCritique } from "../storage/history";

/** One quiet line under the photo. Returns null when the file has no settings. */
export function cameraCaption(exif: ExifFacts | null | undefined): string | null {
  if (!exif) return null;
  const parts = [
    spaced(exif.focalLength, "mm"),
    exif.aperture?.replace(/\s+/g, "") || null,
    spaced(exif.shutter, "s"),
    isoPart(exif.iso),
    shortCamera(exif.camera),
  ].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(" · ") : null;
}

export function cameraAriaLabel(caption: string): string {
  return `Camera settings: ${caption}. Tap to explain.`;
}

/** One plain line per number, only for values that are really there. */
export function cameraExplain(exif: ExifFacts, sampleId?: string): string[] {
  const specific = sampleId ? SAMPLE_LINES[sampleId] : undefined;
  if (specific) return specific;
  const lines: string[] = [];
  const focal = numberBefore(exif.focalLength, "mm");
  if (focal != null) {
    if (focal >= 85) lines.push(`${spaced(exif.focalLength, "mm")}. A long lens. You were farther from the subject.`);
    else if (focal <= 35) lines.push(`${spaced(exif.focalLength, "mm")}. A wide lens. More of the scene fits.`);
    else lines.push(`${spaced(exif.focalLength, "mm")}. A middle lens.`);
  }
  const aperture = numberBefore(exif.aperture, "f/");
  if (exif.aperture) {
    if (aperture != null && aperture <= 2.8) lines.push(`${exif.aperture}. A wide opening. The background can go soft.`);
    else if (aperture != null && aperture >= 8) lines.push(`${exif.aperture}. A small opening. More of the photo stays sharp.`);
    else lines.push(`${exif.aperture}. A middle opening.`);
  }
  const shutter = shutterSeconds(exif.shutter);
  if (exif.shutter) {
    const label = spaced(exif.shutter, "s");
    if (shutter != null && shutter <= 1 / 500) lines.push(`${label}. Fast. A moving subject can stay sharp.`);
    else if (shutter != null && shutter >= 1 / 60) lines.push(`${label}. Slow. A small shake can blur the photo.`);
    else lines.push(`${label}. A middle shutter speed.`);
  }
  const iso = numberBefore(exif.iso, "ISO");
  if (iso != null) {
    if (iso >= 1600) lines.push(`ISO ${iso}. High. The photo can look grainy.`);
    else if (iso <= 400) lines.push(`ISO ${iso}. Low. The photo stays clean.`);
    else lines.push(`ISO ${iso}. A middle ISO.`);
  }
  const camera = shortCamera(exif.camera);
  if (camera) lines.push(camera);
  return lines;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayLabel(localDate: string): string {
  const [year, month, day] = localDate.split("-").map(Number);
  if (!year || !month || !day || month < 1 || month > 12) return localDate;
  return `${day} ${MONTHS[month - 1]}`;
}

function nearestLens(current: ExifFacts, pool: StoredCritique[], skipId?: string | null): { item: StoredCritique; gap: number } | null {
  const focal = numberBefore(current.focalLength, "mm");
  if (focal == null || focal === 0) return null;
  let best: StoredCritique | null = null;
  let bestGap = Infinity;
  for (const item of pool) {
    if (item.id === skipId) continue;
    const other = numberBefore(item.exif?.focalLength, "mm");
    if (other == null) continue;
    const gap = Math.abs(other - focal) / focal;
    if (gap < bestGap) {
      best = item;
      bestGap = gap;
    }
  }
  return best ? { item: best, gap: bestGap } : null;
}

function settingPairs(then: ExifFacts, now: ExifFacts): string[] {
  const pairs: string[] = [];
  const thenLens = spaced(then.focalLength, "mm");
  const nowLens = spaced(now.focalLength, "mm");
  if (thenLens && nowLens) pairs.push(`Lens ${thenLens} then, ${nowLens} now`);
  if (then.aperture && now.aperture) pairs.push(`opening ${then.aperture} then, ${now.aperture} now`);
  const thenShutter = spaced(then.shutter, "s");
  const nowShutter = spaced(now.shutter, "s");
  if (thenShutter && nowShutter) pairs.push(`shutter ${thenShutter} then, ${nowShutter} now`);
  const thenIso = numberBefore(then.iso, "ISO");
  const nowIso = numberBefore(now.iso, "ISO");
  if (thenIso != null && nowIso != null) pairs.push(`ISO ${thenIso} then, ${nowIso} now`);
  return pairs;
}

/**
 * Compare with an earlier photo that has a real lens.
 * Your own photos come first. Examples are used only when you have no close photo,
 * and the sentence says they are examples.
 */
export function compareWithEarlier(current: ExifFacts, history: StoredCritique[], skipId?: string | null): string | null {
  const own = nearestLens(current, history.filter((item) => !item.sample), skipId);
  const examples = nearestLens(current, history.filter((item) => item.sample), skipId);
  const chosen = own ?? examples;
  if (!chosen) return null;
  const example = Boolean(chosen.item.sample);
  const name = chosen.item.sampleLabel || "An example";
  const when = dayLabel(chosen.item.localDate);
  const pairs = settingPairs(chosen.item.exif, current);
  const numbers = pairs.length ? ` ${pairs.join(". ")}.` : "";
  if (chosen.gap <= 0.35) {
    return example
      ? `An example, not one of your photos. ${name}, on ${when}, was close to this lens.${numbers}`
      : `On ${when} one of your photos was close to this lens.${numbers}`;
  }
  const thenLens = spaced(chosen.item.exif.focalLength, "mm");
  const nowLens = spaced(current.focalLength, "mm");
  if (!thenLens || !nowLens) return null;
  return example
    ? `An example, not one of your photos. Nothing here is close to this ${nowLens} lens. The nearest example is ${name}, ${thenLens}, on ${when}.`
    : `None of your photos is close to this ${nowLens} lens. The nearest is ${thenLens}, on ${when}.`;
}

function spaced(value: string | null, unit: string): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/,$/, "");
  const fraction = trimmed.match(new RegExp(`^(\\d+)\\s*/\\s*(\\d+)\\s*${unit}$`, "i"));
  if (fraction) return `${fraction[1]}/${fraction[2]} ${unit}`;
  const match = trimmed.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*${unit}$`, "i"));
  if (match) return `${match[1]} ${unit}`;
  return trimmed;
}

function isoPart(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/iso/i, "").trim();
  return digits ? `ISO ${digits}` : null;
}

function shortCamera(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/,$/, "");
  return trimmed.length > 0 && trimmed.length <= 22 ? trimmed : null;
}

function numberBefore(value: string | null, unit: string): number | null {
  if (!value) return null;
  const match = value.replace(/iso/i, "").match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  if (unit === "f/" && !/f/i.test(value) && !value.includes("/")) return Number(match[1]);
  return Number(match[1]);
}

function shutterSeconds(value: string | null): number | null {
  if (!value) return null;
  const fraction = value.match(/(\d+)\s*\/\s*(\d+)/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const whole = value.match(/(\d+(?:\.\d+)?)/);
  return whole ? Number(whole[1]) : null;
}

/** Lines tied to the EXIF already stored for each sample. Not guessed. */
const SAMPLE_LINES: Record<string, string[]> = {
  "01": [
    "47 mm. A short zoom, so the knight stays small on the wall.",
    "f/4.9. A middle opening. The wall and the toy are both sharp.",
    "1/60 s. Slow for indoors. Hold the camera still.",
    "ISO 160. Low ISO. The photo stays clean.",
    "DMC-TZ4.",
  ],
  "02": [
    "5 mm. A very wide lens, close to the statue.",
    "f/3.3. A wide opening, for a dim room.",
    "1/10 s. Slow. A small shake can blur the photo.",
    "ISO 400.",
    "DMC-TZ4.",
  ],
  "03": [
    "5 mm. Wide, so the brick walls stay in the frame.",
    "f/3.3. A wide opening in the dark tunnel.",
    "1/160 s. Fast enough for a person walking.",
    "ISO 400.",
    "DMC-TZ4.",
  ],
  "04": [
    "200 mm. A long lens. You were back from the dog.",
    "f/8.0. A small opening, so more of the grass stays sharp.",
    "1/250 s. Fast enough to keep the dog sharp.",
    "ISO 6400. High ISO. The grass looks grainy.",
    "Canon EOS 550D.",
  ],
  "05": [
    "26 mm. A wide lens. The path and the mountain both fit.",
    "f/5.6. A middle opening. The people and the far shore stay sharp.",
    "1/1600 s. Very fast. Walking people stay sharp in the sun.",
    "ISO 200. Low ISO. The photo stays clean.",
    "RICOH GR IIIx.",
  ],
  "06": [
    "26 mm. A wide lens. The lake and the people both fit.",
    "f/5.6. A middle opening. The people and the mountains stay sharp.",
    "1/1250 s. Very fast, in bright afternoon sun.",
    "ISO 200. Low ISO. The photo stays clean.",
    "RICOH GR IIIx.",
  ],
  "07": [
    "26 mm. A wide lens. The dock and the mountain both fit.",
    "f/5.6. A middle opening. The people and the mountain stay sharp.",
    "1/800 s. Fast. The people stay sharp.",
    "ISO 200. Low ISO. The photo stays clean.",
    "RICOH GR IIIx.",
  ],
  "08": [
    "26 mm. A wide lens. The whole pile fits.",
    "f/5.6. A middle opening. The pile stays sharp from front to back.",
    "1/500 s. Fast enough for a still pile.",
    "ISO 200. Low ISO. The photo stays clean.",
    "RICOH GR IIIx.",
  ],
};
