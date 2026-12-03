import assert from "node:assert/strict";
import test from "node:test";
import { goingFor } from "../copy/strings";
import { composeIntent } from "../app/api";
import { notesShareText } from "./share";
import { SAMPLE_AIM, buildNotes } from "./sitting";

test("chips and a short note become one aim", () => {
  assert.equal(composeIntent(["A mood"], "quiet light"), "A mood. Quiet light");
  assert.equal(composeIntent(["A moment"], "the puppet"), "A moment. The puppet");
  assert.equal(composeIntent([], "  "), null);
});

test("the aim line stays plain", () => {
  assert.equal(goingFor("A mood"), "You were going for a mood.");
  assert.equal(goingFor("Just testing"), "You were going for just testing.");
  assert.equal(goingFor("A moment. The puppet"), "You were going for a moment. The puppet.");
});

test("each sample stores an aim, and a conflicting fix says so", () => {
  for (const id of ["01", "02", "03", "04", "05", "06", "07", "08"]) {
    assert.ok(SAMPLE_AIM[id], id);
  }
  const grass = buildNotes("04").find((note) => note.headline.includes("grass"));
  assert.match(grass?.body ?? "", /place/i);
  const knight = buildNotes("01").find((note) => note.headline.includes("knight"));
  assert.match(knight?.body ?? "", /mood/i);
  const flag = buildNotes("06").find((note) => note.headline.includes("flag"));
  assert.match(flag?.body ?? "", /moment/i);
});

test("shared notes name the aim and the kind", () => {
  const text = notesShareText("A place", [
    { kind: "works", headline: "The dog looks straight at you.", body: "The eyes are sharp." },
    { kind: "improve", headline: "Too much empty grass above.", body: "If you wanted the place, the grass can stay." },
  ]);
  assert.match(text, /You were going for a place/);
  assert.match(text, /Works/);
  assert.match(text, /Fix/);
  assert.match(text, /grass can stay/);
});
