import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLES } from "./samples";
import { cameraAriaLabel, cameraCaption, cameraExplain } from "./camera";

test("a photo with no settings shows nothing", () => {
  assert.equal(cameraCaption(null), null);
  assert.equal(cameraCaption({ aperture: null, shutter: null, iso: null, focalLength: null, camera: null, lens: null }), null);
});

test("the dog caption uses the stored EXIF, with spaces the eye can scan", () => {
  const dog = SAMPLES.find((item) => item.id === "04");
  assert.ok(dog);
  assert.equal(cameraCaption(dog.exif), "200 mm · f/8.0 · 1/250 s · ISO 6400 · Canon EOS 550D");
  assert.equal(
    cameraAriaLabel(cameraCaption(dog.exif) || ""),
    "Camera settings: 200 mm · f/8.0 · 1/250 s · ISO 6400 · Canon EOS 550D. Tap to explain.",
  );
});

test("each sample line names a setting that is actually stored", () => {
  for (const sample of SAMPLES) {
    const caption = cameraCaption(sample.exif);
    assert.ok(caption, `${sample.id} should have real stored settings`);
    const lines = cameraExplain(sample.exif, sample.id);
    assert.ok(lines.length >= 3, sample.id);
    const blob = `${sample.exif.focalLength} ${sample.exif.aperture} ${sample.exif.shutter} ${sample.exif.iso} ${sample.exif.camera}`;
    for (const line of lines) {
      const token = line.split(/[.\s]/).find((part) => /\d/.test(part) || part === "DMC-TZ4" || part.includes("GR") || part.includes("Canon"));
      assert.ok(token, line);
      assert.ok(blob.includes(token.replace(" mm", "mm").replace(" s", "s")) || blob.includes(token), `${sample.id} line is not in the stored EXIF: ${line}`);
    }
  }
});
