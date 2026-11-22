import { runCritique, CritiqueRequestError } from "../../src/critique/engine";
import {
  EMPTY_PROFILE,
  emptyExif,
  isExperienceLevel,
  type CritiqueRequest,
  type ExperienceLevel,
  type ExifFacts,
  type GpsFacts,
  type UserProfile,
} from "../../src/critique/types";

interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

const MAX_IMAGE_CHARS = 6_000_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readExif(value: unknown): ExifFacts {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    aperture: asString(source.aperture),
    shutter: asString(source.shutter),
    iso: asString(source.iso),
    focalLength: asString(source.focalLength),
    camera: asString(source.camera),
    lens: asString(source.lens),
  };
}

function readGps(value: unknown): GpsFacts | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const latitude = source.latitude;
  const longitude = source.longitude;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function readProfile(value: unknown, level: ExperienceLevel): UserProfile {
  if (!value || typeof value !== "object") return { ...EMPTY_PROFILE, experienceLevel: level };
  const source = value as Record<string, unknown>;
  const list = (input: unknown) =>
    Array.isArray(input) ? input.filter((item): item is string => typeof item === "string").slice(0, 8) : [];
  return {
    experienceLevel: level,
    loves: list(source.loves),
    lovesNote: asString(source.lovesNote) ?? "",
    improve: list(source.improve),
    improveNote: asString(source.improveNote) ?? "",
    introSeen: true,
    keptChoices: [],
  };
}

function readRequest(body: unknown): CritiqueRequest {
  if (!body || typeof body !== "object") {
    throw new CritiqueRequestError(400, "bad_request", "The critique request was empty.");
  }
  const source = body as Record<string, unknown>;
  const imageBase64 = asString(source.imageBase64);
  const mimeType = asString(source.mimeType);
  if (!imageBase64 || !mimeType?.startsWith("image/")) {
    throw new CritiqueRequestError(400, "bad_request", "Choose a photograph and try again.");
  }
  if (imageBase64.length > MAX_IMAGE_CHARS) {
    throw new CritiqueRequestError(400, "bad_request", "That photograph is too large. Try a smaller file.");
  }
  const experienceLevel = isExperienceLevel(source.experienceLevel) ? source.experienceLevel : "beginner";
  return {
    imageBase64,
    mimeType,
    experienceLevel,
    genreHint: asString(source.genreHint),
    exif: readExif(source.exif) ?? emptyExif(),
    gps: readGps(source.gps),
    capturedAt: asString(source.capturedAt),
    intent: asString(source.intent),
    profile: readProfile(source.profile, experienceLevel),
  };
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: "The critique request was unreadable.", code: "bad_request" }, 400);
  }

  let critiqueInput: CritiqueRequest;
  try {
    critiqueInput = readRequest(body);
  } catch (error) {
    if (error instanceof CritiqueRequestError) {
      return json({ error: error.message, code: error.code }, error.status);
    }
    return json({ error: "The critique request was unreadable.", code: "bad_request" }, 400);
  }

  const userKey =
    body && typeof body === "object" ? asString((body as Record<string, unknown>).userApiKey) : null;
  const apiKey = userKey || context.env.GEMINI_API_KEY || "";

  try {
    const critique = await runCritique(critiqueInput, {
      apiKey,
      model: context.env.GEMINI_MODEL,
    });
    return json({ critique, model: critique.model });
  } catch (error) {
    if (error instanceof CritiqueRequestError) {
      return json({ error: error.message, code: error.code }, error.status);
    }
    return json(
      { error: "The critique service didn't answer. Try again in a moment.", code: "upstream" },
      502,
    );
  }
}

export async function onRequestGet(): Promise<Response> {
  return json({ error: "Send a photograph with POST.", code: "bad_request" }, 405);
}
