import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLES } from "./samples";
import type { StoredCritique } from "../storage/history";
import { cameraAriaLabel, cameraCaption, cameraExplain, compareWithEarlier } from "./camera";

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

test("a close photo of yours is preferred, and an example is labeled as an example", () => {
  const dog = SAMPLES.find((item) => item.id === "04");
  assert.ok(dog);
  const earlier = {
    id: "past",
    localDate: "2026-11-02",
    sample: false,
    exif: { ...dog.exif, focalLength: "180mm", aperture: "f/5.6", iso: "800" },
  } as StoredCritique;
  const far = {
    id: "far",
    localDate: "2026-11-03",
    sample: false,
    sampleLabel: "Far",
    exif: { ...dog.exif, focalLength: "24mm" },
  } as StoredCritique;
  const sample = { ...earlier, id: "sample", sample: true, sampleLabel: "Dog example" } as StoredCritique;
  const line = compareWithEarlier(dog.exif, [far, sample, earlier]);
  assert.ok(line);
  assert.match(line, /one of your photos/);
  assert.match(line, /2 Nov/);
  assert.match(line, /180 mm/);
  assert.match(line, /200 mm/);
  assert.doesNotMatch(line, /example/i);
  const fromExample = compareWithEarlier(dog.exif, [sample]);
  assert.ok(fromExample);
  assert.match(fromExample, /An example, not one of your photos/);
  assert.match(fromExample, /Dog example/);
  const notClose = compareWithEarlier(dog.exif, [far]);
  assert.ok(notClose);
  assert.match(notClose, /None of your photos is close/);
  assert.match(notClose, /24 mm/);
  assert.equal(compareWithEarlier(dog.exif, [earlier], "past"), null);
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
