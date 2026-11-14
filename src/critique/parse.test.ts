import assert from "node:assert/strict";
import test from "node:test";
import { scoreSpread } from "./consistency";
import { parseModelOutput, toCritique } from "./parse";
import { buildUserPrompt } from "./rubric";
import { computeOverallScore } from "./score";
import { runCritique, CritiqueRequestError } from "./engine";
import { emptyExif, type CritiqueRequest } from "./types";

function validModel(overrides: Record<string, unknown> = {}) {
  const point = {
    title: "The edge",
    observation: "The white wall fills the frame behind the toy.",
    why: "The empty wall makes the small figure the only place to look.",
    howToImprove: "Step closer so the toy occupies more of the frame.",
    region: { x: 0.4, y: 0.2, width: 0.2, height: 0.5 },
  };
  return {
    detectedGenre: "Other",
    genreConfidence: 70,
    framingScore: 40,
    compositionScore: 50,
    lightingScore: 60,
    exposureScore: 70,
    overallScore: 99,
    opening: "The toy is the only dark shape on a bright wall.",
    intentReflection: "You wanted a moment of looking, and the toy is the thing being looked at.",
    works: [point],
    improve: [{ ...point, title: "The space", region: null }],
    reshoot: [{ ...point, title: "Closer", region: null }],
    reshootSteps: [
      { title: "Where to stand", detail: "Move a step closer so the figure is larger." },
      { title: "When", detail: "Wait until the shadow on the wall is softer." },
      { title: "Light", detail: "Keep the wall brighter than the toy." },
      { title: "Frame", detail: "Leave a little wall around the figure, not a vast field of it." },
    ],
    topFix: "Step closer so the figure has more weight in the frame.",
    genreAdvice: "Treat the object as a small portrait.",
    genreMetrics: [
      { label: "Subject weight", score: 48, advice: "The figure is small in the frame." },
      { label: "Background quiet", score: 80, advice: "The wall stays out of the way." },
    ],
    horizonTiltDeg: null,
    cropSuggestion: null,
    scene: { setting: "indoor", light: "soft room light", timeOfDay: null, placeNote: null },
    glossary: [{ term: "framing", plain: "What the edges include and what they leave out." }],
    ...overrides,
  };
}

const request = (partial: Partial<CritiqueRequest> = {}): CritiqueRequest => ({
  imageBase64: "abc",
  mimeType: "image/jpeg",
  experienceLevel: "advanced",
  genreHint: null,
  exif: emptyExif(),
  gps: null,
  capturedAt: null,
  intent: "Capturing moments: observing people, objects, situations, light and framing",
  profile: {
    experienceLevel: "advanced",
    loves: [],
    lovesNote: "",
    improve: [],
    improveNote: "",
    introSeen: true,
  },
  ...partial,
});

test("overall score is the mean of the four categories", () => {
  assert.equal(computeOverallScore({ framing: 40, composition: 50, lighting: 60, exposure: 70 }), 55);
});

test("a planted overall score is ignored", () => {
  const critique = toCritique(parseModelOutput(JSON.stringify(validModel())));
  assert.equal(critique.overallScore, 55);
  assert.notEqual(critique.overallScore, 99);
});

test("invalid output is rejected instead of defaulting a score", () => {
  const broken = validModel();
  delete (broken.works[0] as { why?: string }).why;
  assert.throws(() => parseModelOutput(JSON.stringify(broken)), /why/);
});

test("place notes that leak coordinates are dropped", () => {
  const critique = toCritique(parseModelOutput(JSON.stringify(validModel({
    scene: { setting: "outdoor", light: "low sun", timeOfDay: "late afternoon", placeNote: "Near 48.2082, 16.3738 the sun is low." },
  }))));
  assert.equal(critique.scene.placeNote, null);
});

test("the prompt names missing camera data and the photographer's intent", () => {
  const prompt = buildUserPrompt(request());
  assert.match(prompt, /Camera data: missing/);
  assert.match(prompt, /Capturing moments/);
  assert.match(prompt, /Location: not shared/);
  assert.doesNotMatch(prompt, /f\/2\.8/);
});

test("the engine computes the score from a recorded response", async () => {
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(validModel()) }] } }],
  }));
  const critique = await runCritique(request(), { apiKey: "test-key", fetchImpl, maxAttempts: 1 });
  assert.equal(critique.overallScore, 55);
  assert.equal(critique.promptVersion, "1.0.0");
});

test("invalid model output fails after retry instead of inventing a critique", async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "{\"detectedGenre\":\"Other\"}" }] } }],
    }));
  };
  await assert.rejects(
    () => runCritique(request(), { apiKey: "test-key", fetchImpl, maxAttempts: 2 }),
    (error: unknown) => error instanceof CritiqueRequestError && error.code === "invalid_output",
  );
  assert.equal(calls, 2);
});

test("score spread reports how far repeated runs drift", () => {
  assert.deepEqual(scoreSpread([60, 64, 62]), { min: 60, max: 64, mean: 62, spread: 4 });
});
