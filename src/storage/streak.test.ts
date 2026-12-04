import assert from "node:assert/strict";
import test from "node:test";
import { computeStreak, streakWords } from "./streak";

test("several critiques on one day count as one streak day", () => {
  assert.deepEqual(computeStreak(["2026-11-14", "2026-11-14"], "2026-11-14"), { current: 1, longest: 1 });
});

test("a streak is consecutive days ending today or yesterday", () => {
  assert.deepEqual(
    computeStreak(["2026-11-12", "2026-11-13", "2026-11-14"], "2026-11-14"),
    { current: 3, longest: 3 },
  );
  assert.deepEqual(
    computeStreak(["2026-11-12", "2026-11-13"], "2026-11-14"),
    { current: 2, longest: 2 },
  );
  assert.deepEqual(computeStreak(["2026-11-10"], "2026-11-14"), { current: 0, longest: 1 });
});

test("the home line names a run, or the days this week", () => {
  assert.equal(streakWords(["2026-11-12", "2026-11-13", "2026-11-14"], "2026-11-14"), "3 days in a row");
  assert.equal(streakWords(["2026-11-14"], "2026-11-14"), "You looked at a photo today");
  assert.equal(streakWords(["2026-11-13"], "2026-11-14"), "You looked at a photo yesterday");
  assert.equal(
    streakWords(["2026-11-08", "2026-11-10", "2026-11-12"], "2026-11-14"),
    "You looked at photos on 3 days this week",
  );
  assert.equal(streakWords(["2026-10-01"], "2026-11-14"), null);
});

test("a gap resets the current streak and keeps the longest run", () => {
  assert.deepEqual(
    computeStreak(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-14"], "2026-11-14"),
    { current: 1, longest: 3 },
  );
});
