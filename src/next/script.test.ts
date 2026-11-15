import assert from "node:assert/strict";
import test from "node:test";
import { paletteFromPixels } from "./palette";
import { SAMPLE_CRITIQUE, beatFor, instrumentsFor, patternFromHistory } from "./script";

test("the sample critique stays inside the frame", () => {
  const regions = [
    SAMPLE_CRITIQUE.improve[0]?.region,
    SAMPLE_CRITIQUE.works[0]?.region,
    SAMPLE_CRITIQUE.cropSuggestion,
  ];
  for (const region of regions) {
    assert.ok(region);
    assert.ok(region.x >= 0 && region.y >= 0);
    assert.ok(region.x + region.width <= 1.01);
    assert.ok(region.y + region.height <= 1.01);
  }
  assert.equal(SAMPLE_CRITIQUE.promptVersion, "1.1.0");
  assert.match(SAMPLE_CRITIQUE.topFix, /grass|lower|camera/i);
});

test("a portrait is given eyes and a crop, a landscape a horizon", () => {
  const portrait = instrumentsFor(SAMPLE_CRITIQUE);
  assert.equal(portrait[0], "attention");
  assert.ok(portrait.includes("eye-line"));
  assert.equal(portrait.includes("horizon"), false);
  const land = instrumentsFor({ ...SAMPLE_CRITIQUE, detectedGenre: "Landscape", seeing: undefined });
  assert.ok(land.includes("horizon"));
  assert.ok(land.includes("thirds"));
});
test("follow-ups stay on one thought", () => {
  const why = beatFor(SAMPLE_CRITIQUE, "why", 0, null, null);
  const show = beatFor(SAMPLE_CRITIQUE, "show", 0, null, null);
  const reshoot = beatFor(SAMPLE_CRITIQUE, "reshoot", 0, null, null);
  assert.match(why.text, /grass|edge/i);
  assert.equal(show.mark, "dim");
  assert.match(reshoot.text, /lens|grass|collar/i);
  assert.equal(patternFromHistory(3, 3)?.includes("third"), true);
});

test("a warm photograph yields a dark ground and a lighter accent", () => {
  const pixels = new Uint8ClampedArray(16);
  pixels.set([180, 90, 40, 255, 40, 70, 30, 255]);
  const palette = paletteFromPixels(pixels);
  assert.match(palette.bg, /^rgb\(/);
  assert.match(palette.accent, /^rgb\(/);
  assert.notEqual(palette.bg, palette.accent);
});
