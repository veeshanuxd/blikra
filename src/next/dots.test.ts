import assert from "node:assert/strict";
import test from "node:test";
import { leaderLine, placeDots } from "./dots";
import { buildNotes } from "./sitting";

const samples = ["01", "02", "03", "04", "05", "06", "07", "08"];
const frames = [
  { width: 390, height: 260 },
  { width: 360, height: 240 },
  { width: 390, height: 293 },
  { width: 390, height: 585 },
];

test("the dog's eye note sits beside the eyes, not on the nose", () => {
  const notes = buildNotes("04").map((note) => ({ x: note.x, y: note.y }));
  const placed = placeDots(notes, 390, 260);
  const gap = Math.hypot((placed[0].x - notes[0].x) * 390, (placed[0].y - notes[0].y) * 260);
  assert.ok(gap >= 70, `eye note is only ${gap.toFixed(0)}px from the eyes`);
  assert.ok(Math.abs(placed[0].x - notes[0].x) * 390 >= 48, "the number should move sideways off the face");
});

test("every sample note stays off its subject and inside the photo", () => {
  for (const id of samples) {
    const notes = buildNotes(id).map((note) => ({ x: note.x, y: note.y }));
    for (const frame of frames) {
      const placed = placeDots(notes, frame.width, frame.height);
      placed.forEach((spot, index) => {
        const pad = index === 0 ? 40 : 16;
        assert.ok(spot.x * frame.width >= pad - 1 && spot.x * frame.width <= frame.width - pad + 1, `${id} note ${index} x is outside`);
        assert.ok(spot.y * frame.height >= 16 && spot.y * frame.height <= frame.height - (index === 0 ? 40 : 16), `${id} note ${index} y is outside`);
        const gap = Math.hypot((spot.x - notes[index].x) * frame.width, (spot.y - notes[index].y) * frame.height);
        assert.ok(gap >= 36, `${id} note ${index} covers its subject (${gap.toFixed(0)}px)`);
        placed.forEach((other, otherIndex) => {
          if (otherIndex <= index) return;
          const apart = Math.hypot((spot.x - other.x) * frame.width, (spot.y - other.y) * frame.height);
          assert.ok(apart >= 48, `${id} notes ${index} and ${otherIndex} overlap`);
        });
      });
    }
  }
});

test("the dog's ball note points at the ball, not the chest", () => {
  const notes = buildNotes("04");
  const placed = placeDots(notes, 390, 260);
  const ball = notes[2];
  const dot = placed[2];
  assert.ok(dot.x > ball.x + 0.08, "the number should sit in the grass to the right of the ball");
  assert.ok(Math.abs(dot.y - ball.y) < 0.12, "the number should stay level with the ball, not up on the chest");
});

test("people and the bottle step off the subject", () => {
  const pathNotes = buildNotes("05");
  const path = placeDots(pathNotes, 390, 585);
  assert.ok(path[0].x < pathNotes[0].x - 0.12, "the path number should stand left of the two people");
  const flagNotes = buildNotes("06");
  const flag = placeDots(flagNotes, 390, 260);
  assert.ok(flag[0].x < flagNotes[0].x - 0.12, "the lake number should stand left of the two people");
  const statueNotes = buildNotes("02");
  const statue = placeDots(statueNotes, 390, 293);
  assert.ok(statue[1].x > statueNotes[1].x + 0.12, "the bottle number should stand off the bottle");
  assert.ok(statue[2].x > statueNotes[2].x + 0.12, "the lace number should stand off the lace");
});

test("the leader stops before the subject", () => {
  const line = leaderLine({ x: 0.3, y: 0.4 }, { x: 0.51, y: 0.38 }, 390, 260);
  assert.ok(line);
  const endGap = Math.hypot(line.x2 - 0.51 * 390, line.y2 - 0.38 * 260);
  assert.ok(endGap >= 7 && endGap <= 10);
});
