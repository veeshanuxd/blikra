import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLES } from "./samples";
import { lessonFrom } from "./lesson";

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
