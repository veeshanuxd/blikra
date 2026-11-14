import type { ExifFacts, GpsFacts } from "../critique/types";
import { emptyExif } from "../critique/types";

export interface PhotoFacts {
  exif: ExifFacts;
  gps: GpsFacts | null;
  capturedAt: string | null;
}

export function tagText(description: unknown): string | null {
  if (description == null) return null;
  const value = String(description).trim();
  return value ? value : null;
}

function textOf(tag: { description?: unknown } | undefined): string | null {
  return tagText(tag?.description);
}

function formatAperture(tag: { description?: unknown } | undefined): string | null {
  const raw = textOf(tag);
  if (!raw) return null;
  return raw.toLowerCase().startsWith("f") ? raw : `f/${raw}`;
}

function formatShutter(tag: { description?: unknown } | undefined): string | null {
  const raw = textOf(tag);
  if (!raw) return null;
  if (raw.includes("/")) return raw.endsWith("s") ? raw : `${raw}s`;
  const value = parseFloat(raw);
  if (!Number.isFinite(value) || value <= 0) return raw;
  if (value < 1) return `1/${Math.round(1 / value)}s`;
  return `${raw}s`;
}

function formatFocal(tag: { description?: unknown } | undefined): string | null {
  const raw = textOf(tag);
  if (!raw) return null;
  const value = parseFloat(raw);
  if (!Number.isFinite(value)) return raw;
  return `${Math.round(value)}mm`;
}

function decimalPart(part: unknown): number | null {
  if (typeof part === "number" && Number.isFinite(part)) return part;
  if (Array.isArray(part) && part.length >= 2 && typeof part[0] === "number" && typeof part[1] === "number" && part[1] !== 0) {
    return part[0] / part[1];
  }
  if (part && typeof part === "object" && "numerator" in part && "denominator" in part) {
    const source = part as { numerator: number; denominator: number };
    if (source.denominator) return source.numerator / source.denominator;
  }
  return null;
}

function coordinate(tag: { description?: string; value?: unknown } | undefined, ref?: string): number | null {
  if (!tag) return null;
  const description = tag.description?.trim();
  if (description && /^-?\d+(\.\d+)?$/.test(description)) {
    const value = parseFloat(description);
    if (!Number.isFinite(value)) return null;
    return ref && /[SW]/i.test(ref) ? -Math.abs(value) : value;
  }
  if (Array.isArray(tag.value) && tag.value.length >= 3) {
    const degrees = decimalPart(tag.value[0]);
    const minutes = decimalPart(tag.value[1]);
    const seconds = decimalPart(tag.value[2]);
    if (degrees == null || minutes == null || seconds == null) return null;
    const value = degrees + minutes / 60 + seconds / 3600;
    return ref && /[SW]/i.test(ref) ? -Math.abs(value) : value;
  }
  return null;
}

export async function readPhotoFactsFromBuffer(buffer: ArrayBuffer | Uint8Array): Promise<PhotoFacts> {
  const facts: PhotoFacts = { exif: emptyExif(), gps: null, capturedAt: null };
  try {
    const ExifReader = (await import("exifreader")).default;
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const tags = ExifReader.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, { expanded: false });
    facts.exif = {
      aperture: formatAperture(tags.FNumber),
      shutter: formatShutter(tags.ExposureTime),
      iso: textOf(tags.ISOSpeedRatings) ?? textOf(tags.ISO),
      focalLength: formatFocal(tags.FocalLength),
      camera: textOf(tags.Model),
      lens: textOf(tags.LensModel),
    };
    const latitude = coordinate(tags.GPSLatitude, textOf(tags.GPSLatitudeRef) ?? undefined);
    const longitude = coordinate(tags.GPSLongitude, textOf(tags.GPSLongitudeRef) ?? undefined);
    if (latitude != null && longitude != null) {
      facts.gps = { latitude, longitude };
    }
    facts.capturedAt = textOf(tags.DateTimeOriginal) ?? textOf(tags.DateTime) ?? null;
  } catch {
    return facts;
  }
  return facts;
}

export async function readPhotoFacts(file: File): Promise<PhotoFacts> {
  return readPhotoFactsFromBuffer(await file.arrayBuffer());
}
