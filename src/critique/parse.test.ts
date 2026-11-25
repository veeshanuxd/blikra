import assert from "node:assert/strict";
import test from "node:test";
import { scoreSpread } from "./consistency";
import { parseModelOutput, toCritique } from "./parse";
import { buildSystemPrompt, buildUserPrompt } from "./rubric";
import { computeOverallScore } from "./score";
import { runCritique, CritiqueRequestError, DEFAULT_MODEL } from "./engine";
import { stripCoordinateText } from "./sanitize";
import { findContradictions, hedgingMessage } from "./consistency";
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
    categoryEvidence: {
      framing: "The toy sits in a wide field of empty wall.",
      composition: "Nothing else in the picture competes with the toy.",
      lighting: "The light hits the toy straight on and stays flat.",
      exposure: "The wall is bright and the toy is still readable.",
    },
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
    keptChoices: [],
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
  assert.equal(critique.scene.placeNote, "Near, the sun is low.");
  assert.doesNotMatch(critique.scene.placeNote ?? "", /48\.2082|16\.3738/);
});

test("the prompt includes an exact JSON shape and refuses a default of 50", () => {
  const prompt = buildUserPrompt(request());
  const system = buildSystemPrompt("beginner");
  assert.match(prompt, /Camera data: missing/);
  assert.match(prompt, /Capturing moments/);
  assert.match(prompt, /fights that aim/);
  assert.match(prompt, /Location: not shared/);
  assert.doesNotMatch(prompt, /f\/2\.8/);
  assert.match(system, /Use exactly this JSON shape/);
  assert.match(system, /"reshootSteps": \[\{ "title":/);
  assert.match(system, /Still life/);
  assert.match(system, /50 is not a default/);
  assert.match(system, /hindquarter/);
});

test("the engine computes the score from a recorded response", async () => {
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(validModel()) }] } }],
  }));
  const critique = await runCritique(request(), { apiKey: "test-key", fetchImpl, maxAttempts: 1 });
  assert.equal(critique.overallScore, 55);
  assert.equal(critique.promptVersion, "1.1.0");
  assert.equal(critique.model, "gemini-3.6-flash");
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

test("coordinate stripping removes every match and does not return the original", () => {
  const original = "Near 48.2082, 16.3738 the sun is low.";
  const cleaned = stripCoordinateText(original);
  assert.notEqual(cleaned, original);
  assert.equal(cleaned?.includes("48.2082"), false);
  assert.equal(cleaned?.includes("16.3738"), false);
  assert.equal(stripCoordinateText("48.2101, 16.3700"), null);
});

test("three scores parked on 50 are treated as hedging", () => {
  assert.ok(hedgingMessage({ framing: 50, composition: 50, lighting: 50, exposure: 70 }));
  assert.equal(hedgingMessage({ framing: 50, composition: 72, lighting: 40, exposure: 80 }), null);
});

test("opposing reshoot instructions are flagged", () => {
  const critique = toCritique(parseModelOutput(JSON.stringify(validModel({
    topFix: "Step closer so the figure fills the picture.",
    reshootSteps: [
      { title: "Where", detail: "Step back so the whole wall is in the picture." },
      { title: "When", detail: "Wait until the shadow softens." },
      { title: "Light", detail: "Keep the wall brighter than the toy." },
      { title: "Frame", detail: "Leave a little wall around the figure." },
    ],
  }))));
  assert.match(findContradictions(critique) || "", /distance/);
});

test("score spread reports how far repeated runs drift", () => {
  assert.deepEqual(scoreSpread([60, 64, 62]), { min: 60, max: 64, mean: 62, spread: 4 });
});

test("the default model is one new accounts can call", () => {
  assert.equal(DEFAULT_MODEL, "gemini-3.6-flash");
});
