import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLES } from "./samples";
import { genreLine, lessonFrom, reshootCompare } from "./lesson";

test("a lesson is the photo's own weak note, not a stock drill", () => {
  const dog = SAMPLES.find((item) => item.id === "04");
  assert.ok(dog);
  const lesson = lessonFrom(dog.critique);
  assert.ok(lesson);
  assert.equal(lesson.lesson, dog.critique.improve[0].observation);
  assert.match(lesson.drill, new RegExp(dog.critique.reshootSteps[0].title));
  assert.match(lesson.drill, new RegExp(dog.critique.reshootSteps[0].detail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(lessonFrom(null), null);
});

test("the genre line uses the engine's words", () => {
  assert.equal(genreLine("Still life"), "This is a still life.");
  assert.equal(genreLine("Other"), null);
  assert.equal(reshootCompare(44, 60, "Step closer."), "Last time the score was 44. This time it is 60. Last time I said: Step closer.");
});
