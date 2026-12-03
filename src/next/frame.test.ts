import assert from "node:assert/strict";
import test from "node:test";
import { photoShift } from "./frame";

const phone = { width: 390, height: 844 };

function contain(imageWidth: number, imageHeight: number, view = phone) {
  const scale = Math.min(view.width / imageWidth, view.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { top: (view.height - height) / 2, height, width };
}

test("a wide photo moves fully above the note sheet", () => {
  const photo = contain(1600, 1066);
  const sheetTop = phone.height * 0.55;
  const shift = photoShift({
    photoTop: photo.top,
    photoHeight: photo.height,
    bandTop: 72,
    bandBottom: sheetTop - 28,
    anchorY: photo.top + 0.38 * photo.height,
  });
  const top = photo.top + shift;
  const bottom = top + photo.height;
  assert.ok(top >= 72 - 1, `photo top ${top} sits under the buttons`);
  assert.ok(Math.abs(bottom - (sheetTop - 28)) < 2, `photo bottom ${bottom} should rest just above the sheet`);
  assert.ok(shift < -40, "the photo should lift, not stay centered behind the sheet");
});

test("a tall photo keeps the open note in the visible band", () => {
  const photo = contain(1066, 1600);
  const sheetTop = phone.height * 0.55;
  const bandTop = 72;
  const bandBottom = sheetTop - 28;
  const anchorY = photo.top + 0.58 * photo.height;
  const shift = photoShift({
    photoTop: photo.top,
    photoHeight: photo.height,
    bandTop,
    bandBottom,
    anchorY,
  });
  const dot = anchorY + shift;
  assert.ok(dot >= bandTop + 20, `note at ${dot} is too high`);
  assert.ok(dot <= bandBottom - 20, `note at ${dot} is still behind the sheet`);
  const top = photo.top + shift;
  const bottom = top + photo.height;
  assert.ok(top <= bandTop + 1 && bottom >= bandBottom - 1, "the visible band should stay filled");
});

test("the intro puts a short photo under the header", () => {
  const photo = contain(1600, 1066);
  const shift = photoShift({
    photoTop: photo.top,
    photoHeight: photo.height,
    bandTop: 72,
    bandBottom: 620,
    anchorY: null,
    align: "top",
  });
  assert.ok(Math.abs(photo.top + shift - 72) < 1, "the photo should start under the header");
});

test("with no sheet, the photo stays where it is", () => {
  assert.equal(photoShift({ photoTop: 200, photoHeight: 260, bandTop: 0, bandBottom: 0, anchorY: null }), 0);
});
