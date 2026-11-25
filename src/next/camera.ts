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

/** A real earlier photo of yours with a similar lens. Null when none is close. */
export function compareWithEarlier(current: ExifFacts, history: StoredCritique[], skipId?: string | null): string | null {
  const focal = numberBefore(current.focalLength, "mm");
  const own = history.filter((item) => !item.sample && item.id !== skipId);
  let best: StoredCritique | null = null;
  let bestGap = Infinity;
  for (const item of own) {
    const other = numberBefore(item.exif.focalLength, "mm");
    if (focal == null || other == null || focal === 0) continue;
    const gap = Math.abs(other - focal) / focal;
    if (gap <= 0.35 && gap < bestGap) {
      best = item;
      bestGap = gap;
    }
  }
  if (!best) return null;
  const pairs: string[] = [];
  const push = (label: string, then: string | null, now: string | null) => {
    if (!then || !now) return;
    pairs.push(`${label} ${then} then, ${now} now`);
  };
  push("Lens", spaced(best.exif.focalLength, "mm"), spaced(current.focalLength, "mm"));
  if (best.exif.aperture && current.aperture) pairs.push(`opening ${best.exif.aperture} then, ${current.aperture} now`);
  push("shutter", spaced(best.exif.shutter, "s"), spaced(current.shutter, "s"));
  const thenIso = numberBefore(best.exif.iso, "ISO");
  const nowIso = numberBefore(current.iso, "ISO");
  if (thenIso != null && nowIso != null) pairs.push(`ISO ${thenIso} then, ${nowIso} now`);
  if (pairs.length === 0) return null;
  return `On ${dayLabel(best.localDate)} your photo was close to this lens. ${pairs.join(". ")}.`;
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
