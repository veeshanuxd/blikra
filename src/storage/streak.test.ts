import assert from "node:assert/strict";
import test from "node:test";
import { computeStreak } from "./streak";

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

test("a gap resets the current streak and keeps the longest run", () => {
  assert.deepEqual(
    computeStreak(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-14"], "2026-11-14"),
    { current: 1, longest: 3 },
  );
});
