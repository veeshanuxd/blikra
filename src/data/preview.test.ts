import assert from "node:assert/strict";
import test from "node:test";
import { emptyExif } from "../critique/types";
import { DATA_MODE, resolveDataMode } from "./mode";
import { analyzePixels, previewCritique } from "./preview";

function paint(width: number, height: number, fill: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = fill(x, y);
      const index = (y * width + x) * 4;
      data[index] = r;
      data[index + 1] = g;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }
  return data;
}

test("the default data source is mock", () => {
  assert.equal(DATA_MODE, "mock");
  assert.equal(resolveDataMode(""), "mock");
  assert.equal(resolveDataMode("?preview=1"), "mock");
  assert.equal(resolveDataMode("?live=1"), "live");
  assert.equal(resolveDataMode("", "live"), "live");
});

test("a night frame finds the bright spot, the dark mass, and a quiet area", () => {
  const data = paint(60, 80, (x, y) => {
    if (x > 40 && y < 16) return [240, 240, 230];
    if (x < 18) return [8, 8, 12];
    return [18, 20, 28];
  });
  const stats = analyzePixels(data, 60, 80);
  assert.ok(stats.mean < 0.35, `mean ${stats.mean}`);
  assert.ok(stats.bright.x > 0.6, `bright x ${stats.bright.x}`);
  assert.ok(stats.bright.y < 0.4, `bright y ${stats.bright.y}`);
  assert.ok(stats.dark.x < 0.5, `dark x ${stats.dark.x}`);
  assert.ok(Math.hypot(stats.empty.x - stats.bright.x, stats.empty.y - stats.bright.y) > 0.15);
});

test("a preview critique is a full sitting and echoes the intent", () => {
  const stats = analyzePixels(paint(48, 32, (x, y) => (y < 12 ? [210, 220, 230] : [40, 90, 50])), 48, 32);
  const critique = previewCritique(stats, { ...emptyExif(), shutter: "1/60s", focalLength: "24mm" }, "A place");
  assert.equal(critique.preview, true);
  assert.equal(critique.works.length, 1);
  assert.equal(critique.improve.length, 2);
  assert.ok(critique.reshootSteps.length >= 3);
  assert.ok(critique.overallScore >= 28 && critique.overallScore <= 88);
  assert.match(critique.intentReflection ?? "", /a place/i);
  assert.match(critique.reshootSteps.map((step) => step.detail).join(" "), /1\/60s/);
  assert.equal(critique.detectedGenre, "Landscape");
});
