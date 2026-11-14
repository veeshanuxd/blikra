import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readPhotoFactsFromBuffer, tagText } from "./read-exif";

test("numeric EXIF descriptions such as ISO stay readable", () => {
  assert.equal(tagText(6400), "6400");
  assert.equal(tagText(160), "160");
  assert.equal(tagText("  f/4.9 "), "f/4.9");
  assert.equal(tagText(null), null);
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const photos = path.join(root, "calibration/photos");

const cases = [
  {
    file: "01-knight-on-wall.jpg",
    camera: /DMC-TZ4|TZ4/i,
  },
  {
    file: "02-buddha-and-bottle.jpg",
    camera: null,
  },
  {
    file: "03-brick-underpass.jpg",
    camera: null,
  },
  {
    file: "04-vizsla-in-grass.jpg",
    camera: /550D|Canon/i,
    iso: "6400",
    focal: /^200/,
  },
  {
    file: "05-couple-on-path.jpg",
    camera: /GR IIIx|Ricoh/i,
  },
  {
    file: "06-jetty-red-flag.jpg",
    camera: /GR IIIx|Ricoh/i,
  },
  {
    file: "07-couple-on-jetty.jpg",
    camera: /GR IIIx|Ricoh/i,
  },
  {
    file: "08-log-pile.jpg",
    camera: /GR IIIx|Ricoh/i,
  },
];

test("founder calibration photos keep real camera data and no GPS", async (t) => {
  if (!existsSync(path.join(photos, cases[0].file))) {
    t.skip("calibration photographs are kept out of git when they are large");
    return;
  }
  for (const item of cases) {
    const bytes = await readFile(path.join(photos, item.file));
    const facts = await readPhotoFactsFromBuffer(bytes);
    assert.equal(facts.gps, null, `${item.file} should not expose GPS`);
    if (item.camera) assert.match(facts.exif.camera || "", item.camera, item.file);
    if ("iso" in item && item.iso) assert.equal(facts.exif.iso, item.iso, item.file);
    if ("focal" in item && item.focal) assert.match(facts.exif.focalLength || "", item.focal, item.file);
    const present = [facts.exif.aperture, facts.exif.shutter, facts.exif.iso, facts.exif.focalLength, facts.exif.camera].filter(Boolean);
    assert.ok(present.length > 0, `${item.file} should have some real EXIF, not an invented empty stand-in`);
  }
});
