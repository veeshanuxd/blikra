import { z } from "zod";
import { GENRES } from "./types";

const scoreSchema = z
  .number()
  .finite()
  .min(0)
  .max(100)
  .transform((value) => Math.round(value));

export const regionSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite(),
    height: z.number().finite(),
  })
  .nullable()
  .optional()
  .transform((region) => {
    if (!region) return null;
    const { x, y, width, height } = region;
    if (width <= 0 || height <= 0) return null;
    if (x < 0 || y < 0 || x > 1 || y > 1) return null;
    if (x + width > 1.02 || y + height > 1.02) return null;
    return {
      x: clamp01(x),
      y: clamp01(y),
      width: clamp01(width),
      height: clamp01(height),
    };
  });

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

const pointSchema = z.object({
  title: z.string().trim().min(2).max(80),
  observation: z.string().trim().min(8).max(500),
  why: z.string().trim().min(8).max(500),
  howToImprove: z.string().trim().min(8).max(500),
  region: regionSchema,
});

export const modelCritiqueSchema = z.object({
  detectedGenre: z.enum(GENRES),
  genreConfidence: scoreSchema,
  framingScore: scoreSchema,
  compositionScore: scoreSchema,
  lightingScore: scoreSchema,
  exposureScore: scoreSchema,
  categoryEvidence: z.object({
    framing: z.string().trim().min(8).max(320),
    composition: z.string().trim().min(8).max(320),
    lighting: z.string().trim().min(8).max(320),
    exposure: z.string().trim().min(8).max(320),
  }),
  opening: z.string().trim().min(8).max(320),
  intentReflection: z.string().trim().min(8).max(500).nullable(),
  works: z.array(pointSchema).min(1).max(4),
  improve: z.array(pointSchema).min(1).max(4),
  reshoot: z.array(pointSchema).min(1).max(4),
  reshootSteps: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(80),
        detail: z.string().trim().min(8).max(400),
      }),
    )
    .min(3)
    .max(5),
  topFix: z.string().trim().min(8).max(280),
  genreAdvice: z.string().trim().min(8).max(400),
  genreMetrics: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(40),
        score: scoreSchema,
        advice: z.string().trim().min(2).max(180).optional(),
      }),
    )
    .min(2)
    .max(4),
  horizonTiltDeg: z.number().finite().min(-45).max(45).nullable(),
  cropSuggestion: regionSchema,
  scene: z.object({
    setting: z.enum(["indoor", "outdoor", "unclear"]),
    light: z.string().trim().min(2).max(120),
    timeOfDay: z.string().trim().min(2).max(80).nullable(),
    placeNote: z.string().trim().min(2).max(180).nullable(),
  }),
  glossary: z
    .array(
      z.object({
        term: z.string().trim().min(2).max(40),
        plain: z.string().trim().min(8).max(220),
      }),
    )
    .max(12),
  seeing: z
    .object({
      attention: z.array(z.object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        weight: z.number().min(0).max(1),
      })).min(2).max(8),
      subject: z.object({
        x: z.number(),
        y: z.number(),
        width: z.number(),
        height: z.number(),
      }),
      light: z.object({
        degrees: z.number().min(0).max(360),
        note: z.string().trim().min(2).max(160),
        confidence: z.number().min(0).max(1),
      }),
      instruments: z.array(z.enum(["attention", "separation", "eye-line", "gaze", "thirds", "horizon", "light", "crop"])).max(6).optional(),
      horizonY: z.number().min(0).max(1).nullable().optional(),
      lines: z.array(z.object({
        x1: z.number(),
        y1: z.number(),
        x2: z.number(),
        y2: z.number(),
      })).max(8).optional().transform((lines) => lines?.filter((line) => [line.x1, line.y1, line.x2, line.y2].every((value) => value >= 0 && value <= 1)).slice(0, 6)),
    })
    .optional(),
});

export type ModelCritique = z.infer<typeof modelCritiqueSchema>;

export function extractJson(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced?.[1] ?? raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("The model did not return a JSON object.");
  }
  return JSON.parse(body.slice(start, end + 1));
}
