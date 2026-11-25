import assert from "node:assert/strict";
import test from "node:test";
import { resolvedA11y, type AppSettings } from "./settings";

const base: AppSettings = {
  readAloud: false,
  sharePlace: false,
  keepCenterHabit: true,
  placeAsked: false,
  largeText: null,
  higherContrast: null,
  reduceMotion: null,
};

test("accessibility follows the system until a choice is saved", () => {
  const system = { contrast: true, motion: true };
  assert.deepEqual(resolvedA11y(base, system), { largeText: false, contrast: true, motion: true });
  assert.deepEqual(resolvedA11y({ ...base, higherContrast: false, reduceMotion: false }, system), {
    largeText: false,
    contrast: false,
    motion: false,
  });
  assert.equal(resolvedA11y({ ...base, largeText: true }, { contrast: false, motion: false }).largeText, true);
});
