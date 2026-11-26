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

test("preview notes are not treated as your photos", () => {
  const blocks = whatINotice([photo("9", { framing: 10, composition: 10, lighting: 10, exposure: 10 }, false)]);
  const preview = photo("8", { framing: 90, composition: 90, lighting: 90, exposure: 90 }, false);
  preview.preview = true;
  const onlyPreview = whatINotice([preview]);
  assert.equal(onlyPreview.length, 0);
  assert.equal(blocks[0].source, "yours");
});

test("examples are a separate block, not counted as your photos", () => {
  const blocks = whatINotice([photo("1", { framing: 40, composition: 50, lighting: 60, exposure: 70 }, true)]);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].source, "examples");
  assert.match(blocks[0].lines[0], /example/);
  assert.doesNotMatch(blocks[0].lines.join(" "), /your photos/);
});

test("one photo names the lowest score and invents no trend", () => {
  const blocks = whatINotice([photo("2", { framing: 30, composition: 70, lighting: 80, exposure: 60 })]);
  assert.equal(blocks[0].source, "yours");
  assert.deepEqual(blocks[0].lines, [
    "I have one photo of yours so far.",
    "On your last photo, framing is the lowest score.",
  ]);
});

test("your photos and the examples are both reported, kept apart", () => {
  const blocks = whatINotice([
    photo("1", { framing: 40, composition: 50, lighting: 50, exposure: 50 }),
    photo("2", { framing: 55, composition: 50, lighting: 40, exposure: 51 }),
    photo("3", { framing: 20, composition: 20, lighting: 20, exposure: 80 }, true),
    photo("4", { framing: 40, composition: 20, lighting: 20, exposure: 80 }, true),
  ]);
  assert.deepEqual(blocks.map((block) => block.source), ["yours", "examples"]);
  const yours = blocks[0].lines.join("\n");
  const examples = blocks[1].lines.join("\n");
  assert.match(yours, /I have looked at 2 of your photos/);
  assert.match(yours, /Framing is a little stronger than in your earlier photos/);
  assert.match(yours, /Light is a little quieter than in your earlier photos/);
  assert.match(examples, /2 examples/);
  assert.match(examples, /earlier examples/);
  assert.doesNotMatch(yours, /streak/i);
});
