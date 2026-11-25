import assert from "node:assert/strict";
import test from "node:test";
import type { Critique, ExifFacts } from "../critique/types";
import type { StoredCritique } from "../storage/history";
import { whatINotice } from "./progress";

function photo(id: string, scores: Critique["scores"], sample = false): StoredCritique {
  return {
    id,
    createdAt: `2026-11-1${id}T12:00:00.000Z`,
    localDate: `2026-11-1${id}`,
    imageDataUrl: null,
    exif: {} as ExifFacts,
    capturedAt: null,
    experienceLevel: "beginner",
    intent: null,
    sample,
    result: { scores, overallScore: 50 } as Critique,
  };
}

test("examples do not count as your photos", () => {
  assert.deepEqual(whatINotice([photo("1", { framing: 40, composition: 50, lighting: 60, exposure: 70 }, true)]), []);
});

test("one photo names the lowest score and invents no trend", () => {
  const lines = whatINotice([photo("2", { framing: 30, composition: 70, lighting: 80, exposure: 60 })]);
  assert.deepEqual(lines, [
    "I have one photo of yours so far.",
    "On the last photo, framing is the lowest score.",
  ]);
});

test("each pillar gets at most one trend, and only from a real change", () => {
  const lines = whatINotice([
    photo("1", { framing: 40, composition: 50, lighting: 50, exposure: 50 }),
    photo("2", { framing: 55, composition: 50, lighting: 40, exposure: 51 }),
  ]);
  assert.match(lines.join(" "), /I have looked at 2 of your photos/);
  assert.equal(lines.filter((line) => line.startsWith("Framing")).length, 1);
  assert.match(lines.join("\n"), /Framing is a little stronger/);
  assert.match(lines.join("\n"), /Light is a little quieter/);
  assert.doesNotMatch(lines.join("\n"), /streak|Composition is|Exposure is/i);
});
