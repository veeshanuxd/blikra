import { extractJson, modelCritiqueSchema, type ModelCritique } from "./schema";
import { stripCoordinateText, withoutCoordinates } from "./sanitize";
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
    title: withoutCoordinates(point.title, "Note"),
    observation: withoutCoordinates(point.observation, "This note named a place, so it was left out."),
    why: withoutCoordinates(point.why, "This note named a place, so it was left out."),
    howToImprove: withoutCoordinates(point.howToImprove, "This note named a place, so it was left out."),
    region,
    content: `${withoutCoordinates(point.observation, "")}\n\nWhy: ${withoutCoordinates(point.why, "")}\n\nTry: ${withoutCoordinates(point.howToImprove, "")}`,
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

export function toCritique(model: ModelCritique, modelName = ""): Critique {
  const scores = {
    framing: model.framingScore,
    composition: model.compositionScore,
    lighting: model.lightingScore,
    exposure: model.exposureScore,
  };
  const evidence = {
    framing: withoutCoordinates(model.categoryEvidence.framing, "Left out."),
    composition: withoutCoordinates(model.categoryEvidence.composition, "Left out."),
    lighting: withoutCoordinates(model.categoryEvidence.lighting, "Left out."),
    exposure: withoutCoordinates(model.categoryEvidence.exposure, "Left out."),
  };
  return {
    promptVersion: PROMPT_VERSION,
    detectedGenre: model.detectedGenre,
    genreConfidence: model.genreConfidence,
    scores,
    categoryEvidence: evidence,
    overallScore: computeOverallScore(scores),
    opening: withoutCoordinates(model.opening, "This note named a place, so it was left out."),
    intentReflection: model.intentReflection ? stripCoordinateText(model.intentReflection) : null,
    works: model.works.map(presentPoint),
    improve: model.improve.map(presentPoint),
    reshoot: model.reshoot.map(presentPoint),
    reshootSteps: model.reshootSteps.map((step) => ({
      title: withoutCoordinates(step.title, "Step"),
      detail: withoutCoordinates(step.detail, "This step named a place, so it was left out."),
    })),
    topFix: withoutCoordinates(model.topFix, "This note named a place, so it was left out."),
    genreAdvice: withoutCoordinates(model.genreAdvice, "This note named a place, so it was left out."),
    genreMetrics: model.genreMetrics,
    horizonTiltDeg: model.horizonTiltDeg,
    cropSuggestion: model.cropSuggestion ?? null,
    scene: {
      setting: model.scene.setting,
      light: withoutCoordinates(model.scene.light, "Light unclear"),
      timeOfDay: model.scene.timeOfDay ? stripCoordinateText(model.scene.timeOfDay) : null,
      placeNote: stripCoordinateText(model.scene.placeNote),
    },
    glossary: model.glossary.map((entry) => ({
      term: withoutCoordinates(entry.term, "term"),
      plain: withoutCoordinates(entry.plain, "This note named a place, so it was left out."),
    })),
    model: modelName,
    seeing: model.seeing
      ? {
          attention: model.seeing.attention,
          subject: model.seeing.subject,
          light: {
            degrees: model.seeing.light.degrees,
            note: withoutCoordinates(model.seeing.light.note, "Light unclear"),
            confidence: model.seeing.light.confidence,
          },
          instruments: model.seeing.instruments,
          horizonY: model.seeing.horizonY ?? null,
          lines: model.seeing.lines && model.seeing.lines.length > 0 ? model.seeing.lines : undefined,
        }
      : undefined,
  };
}
