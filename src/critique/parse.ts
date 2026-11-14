import { extractJson, modelCritiqueSchema, type ModelCritique } from "./schema";
import { stripCoordinateText } from "./sanitize";
import { computeOverallScore } from "./score";
import { PROMPT_VERSION, type Critique, type FeedbackPoint } from "./types";

export class CritiqueOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CritiqueOutputError";
  }
}

function presentPoint(point: ModelCritique["works"][number]): FeedbackPoint {
  const region = point.region ?? null;
  return {
    title: point.title,
    observation: point.observation,
    why: point.why,
    howToImprove: point.howToImprove,
    region,
    content: `${point.observation}\n\nWhy: ${point.why}\n\nTry: ${point.howToImprove}`,
  };
}

export function parseModelOutput(raw: string): ModelCritique {
  let json: unknown;
  try {
    json = extractJson(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unreadable model output.";
    throw new CritiqueOutputError(message);
  }
  const parsed = modelCritiqueSchema.safeParse(json);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    throw new CritiqueOutputError(detail || "The critique did not match the expected shape.");
  }
  return parsed.data;
}

export function toCritique(model: ModelCritique): Critique {
  const scores = {
    framing: model.framingScore,
    composition: model.compositionScore,
    lighting: model.lightingScore,
    exposure: model.exposureScore,
  };
  return {
    promptVersion: PROMPT_VERSION,
    detectedGenre: model.detectedGenre,
    genreConfidence: model.genreConfidence,
    scores,
    overallScore: computeOverallScore(scores),
    opening: model.opening,
    intentReflection: model.intentReflection ? stripCoordinateText(model.intentReflection) : null,
    works: model.works.map(presentPoint),
    improve: model.improve.map(presentPoint),
    reshoot: model.reshoot.map(presentPoint),
    reshootSteps: model.reshootSteps.map((step) => ({
      title: step.title,
      detail: stripCoordinateText(step.detail) ?? step.detail,
    })),
    topFix: model.topFix,
    genreAdvice: model.genreAdvice,
    genreMetrics: model.genreMetrics,
    horizonTiltDeg: model.horizonTiltDeg,
    cropSuggestion: model.cropSuggestion ?? null,
    scene: {
      setting: model.scene.setting,
      light: model.scene.light,
      timeOfDay: model.scene.timeOfDay,
      placeNote: stripCoordinateText(model.scene.placeNote),
    },
    glossary: model.glossary,
  };
}
