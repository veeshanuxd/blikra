import assert from "node:assert/strict";
import test from "node:test";
import { horizonLine, tiltLabel } from "./guides";

test("a level horizon makes no degree claim, and a lean names a side", () => {
  assert.equal(tiltLabel(null), null);
  assert.equal(tiltLabel(0), "Level");
  assert.equal(tiltLabel(-2), "Tilted 2° left");
  assert.equal(tiltLabel(1.6), "Tilted 2° right");
});

test("the horizon line leans with the detected tilt", () => {
  const level = horizonLine(0, 0.4);
  assert.equal(level.y1, level.y2);
  assert.equal(level.label, "Level");
  const lean = horizonLine(-2, 0.5);
  assert.ok(lean.y1 > lean.y2);
  assert.equal(lean.label, "Tilted 2° left");
  const missing = horizonLine(null, null);
  assert.equal(missing.y1, 50);
  assert.equal(missing.label, null);
});
