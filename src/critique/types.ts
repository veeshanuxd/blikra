export const PROMPT_VERSION = "1.1.0";

export const EXPERIENCE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const GENRES = [
  "Portrait",
  "Street",
  "Landscape",
  "Architecture",
  "Food",
  "Wildlife",
  "Pet",
  "Still life",
  "People",
  "Nature",
  "Other",
] as const;
export type Genre = (typeof GENRES)[number];

export const PILLARS = ["framing", "composition", "lighting", "exposure"] as const;
export type Pillar = (typeof PILLARS)[number];

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExifFacts {
  aperture: string | null;
  shutter: string | null;
  iso: string | null;
  focalLength: string | null;
  camera: string | null;
  lens: string | null;
}

export interface GpsFacts {
  latitude: number;
  longitude: number;
}

export interface UserProfile {
  experienceLevel: ExperienceLevel;
  loves: string[];
  lovesNote: string;
  improve: string[];
  improveNote: string;
  introSeen: boolean;
  /** Improve notes the photographer chose to keep. */
  keptChoices: string[];
}

export interface CritiqueRequest {
  imageBase64: string;
  mimeType: string;
  experienceLevel: ExperienceLevel;
  genreHint: string | null;
  exif: ExifFacts;
  /** Present only when the photographer opted in for this photo. */
  gps: GpsFacts | null;
  capturedAt: string | null;
  /** What they hoped the picture would do. Null when they skipped. */
  intent: string | null;
  profile: UserProfile;
}

export interface FeedbackPoint {
  title: string;
  observation: string;
  why: string;
  howToImprove: string;
  region: Region | null;
  content: string;
}

export interface ReshootStep {
  title: string;
  detail: string;
}

export interface GlossaryEntry {
  term: string;
  plain: string;
}

export interface SceneContext {
  setting: "indoor" | "outdoor" | "unclear";
  light: string;
  timeOfDay: string | null;
  /** Words about the light only. Never coordinates. */
  placeNote: string | null;
}

export type InstrumentId = "attention" | "separation" | "eye-line" | "gaze" | "thirds" | "horizon" | "light" | "crop";

export interface Seeing {
  attention: Array<{ x: number; y: number; weight: number }>;
  subject: Region;
  light: { degrees: number; note: string; confidence: number };
  instruments?: InstrumentId[];
  /** 0 to 1. Where a horizon line sits. Omitted when there is no horizon. */
  horizonY?: number | null;
  /** Real lines from the engine. Omitted when it did not see any. */
  lines?: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

export interface CategoryScores {
  framing: number;
  composition: number;
  lighting: number;
  exposure: number;
}

export interface CategoryEvidence {
  framing: string;
  composition: string;
  lighting: string;
  exposure: string;
}

export interface GenreMetric {
  label: string;
  score: number;
  advice?: string;
}

export interface Critique {
  promptVersion: string;
  detectedGenre: Genre;
  genreConfidence: number;
  scores: CategoryScores;
  categoryEvidence: CategoryEvidence;
  overallScore: number;
  model: string;
  opening: string;
  intentReflection: string | null;
  works: FeedbackPoint[];
  improve: FeedbackPoint[];
  reshoot: FeedbackPoint[];
  reshootSteps: ReshootStep[];
  topFix: string;
  genreAdvice: string;
  genreMetrics: GenreMetric[];
  horizonTiltDeg: number | null;
  cropSuggestion: Region | null;
  scene: SceneContext;
  glossary: GlossaryEntry[];
  /** Optional visual reasoning. Older critiques omit it. */
  seeing?: Seeing;
  /** True when the notes were made on this phone, not by the critique service. */
  preview?: boolean;
}

export function emptyExif(): ExifFacts {
  return {
    aperture: null,
    shutter: null,
    iso: null,
    focalLength: null,
    camera: null,
    lens: null,
  };
}

export function exifHasAny(exif: ExifFacts): boolean {
  return Boolean(exif.aperture || exif.shutter || exif.iso || exif.focalLength || exif.camera || exif.lens);
}

export function isExperienceLevel(value: unknown): value is ExperienceLevel {
  return value === "beginner" || value === "intermediate" || value === "advanced";
}

export const EMPTY_PROFILE: UserProfile = {
  experienceLevel: "beginner",
  loves: [],
  lovesNote: "",
  improve: [],
  improveNote: "",
    introSeen: false,
    keptChoices: [],
  };
