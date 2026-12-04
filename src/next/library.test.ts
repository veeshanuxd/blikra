import assert from "node:assert/strict";
import test from "node:test";
import type { StoredCritique } from "../storage/history";
import { exampleHistory } from "../data/source";
import { LESSONS, lessonLink } from "./library";
import { latestCard } from "./home";

test("examples link framing and light lessons without calling them yours", () => {
  const history = exampleHistory("2026-12-04");
  const light = LESSONS.find((lesson) => lesson.id === "side-light");
  const closer = LESSONS.find((lesson) => lesson.id === "closer");
  assert.ok(light && closer);
  assert.equal(lessonLink(light, history), "examples");
  assert.equal(lessonLink(closer, history), "examples");
});

test("a photo of yours is marked from your photos", () => {
  const sample = exampleHistory("2026-12-04")[0];
  const yours: StoredCritique = { ...sample, id: "mine", sample: false, sampleLabel: undefined, localDate: "2026-12-03" };
  const light = LESSONS.find((lesson) => lesson.id === "side-light");
  assert.ok(light);
  assert.equal(lessonLink(light, [yours]), "yours");
});

test("the home card uses the newest example when you have no photo of your own", () => {
  const history = exampleHistory("2026-12-04");
  const card = latestCard(history, "2026-12-04");
  assert.ok(card);
  assert.equal(card.example, true);
  assert.equal(card.item.id, "sample-08");
  assert.equal(card.streak, "8 days in a row");
  assert.ok(card.line.length > 0);
  assert.equal(latestCard([]), null);
});
