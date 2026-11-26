import { computeOverallScore } from "../critique/score";
import type { Critique, ExifFacts, FeedbackPoint, Genre, Region, ReshootStep } from "../critique/types";

export interface FrameStats {
  mean: number;
  contrast: number;
  bright: { x: number; y: number };
  dark: { x: number; y: number };
  empty: { x: number; y: number };
  tilt: number | null;
  horizonY: number | null;
}

interface Cell {
  x: number;
  y: number;
  mean: number;
  spread: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function regionAround(point: { x: number; y: number }, width: number, height: number): Region {
  const w = width;
  const h = height;
  return {
    x: clamp(point.x - w / 2, 0, 1 - w),
    y: clamp(point.y - h / 2, 0, 1 - h),
    width: w,
    height: h,
  };
}

/** Read a small grid of the photo. No network, no invented subject. */
export function analyzePixels(data: Uint8ClampedArray, width: number, height: number): FrameStats {
  const cols = 6;
  const rows = 8;
  const cells: Cell[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x0 = Math.floor((col / cols) * width);
      const x1 = Math.floor(((col + 1) / cols) * width);
      const y0 = Math.floor((row / rows) * height);
      const y1 = Math.floor(((row + 1) / rows) * height);
      let sum = 0;
      let sumSq = 0;
      let count = 0;
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const index = (y * width + x) * 4;
          const light = (0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]) / 255;
          sum += light;
          sumSq += light * light;
          count += 1;
        }
      }
      const mean = count ? sum / count : 0;
      const variance = count ? Math.max(0, sumSq / count - mean * mean) : 0;
      cells.push({
        x: (col + 0.5) / cols,
        y: (row + 0.5) / rows,
        mean,
        spread: Math.sqrt(variance),
      });
    }
  }
  const mean = cells.reduce((sum, cell) => sum + cell.mean, 0) / cells.length;
  const contrast = cells.reduce((sum, cell) => sum + cell.spread, 0) / cells.length;
  const bright = cells.reduce((best, cell) => (cell.mean > best.mean ? cell : best), cells[0]);
  const dark = cells.reduce((best, cell) => (cell.mean < best.mean ? cell : best), cells[0]);
  const empty = cells
    .filter((cell) => Math.hypot(cell.x - bright.x, cell.y - bright.y) > 0.22)
    .reduce((best, cell) => (cell.spread < best.spread ? cell : best), cells.find((cell) => cell !== bright) ?? cells[0]);

  let tilt: number | null = null;
  let horizonY: number | null = null;
  if (width > 8 && height > 8) {
    const rowJump = (xStart: number, xEnd: number) => {
      let bestRow = Math.floor(height / 2);
      let bestJump = 0;
      for (let y = Math.floor(height * 0.25); y < Math.floor(height * 0.75); y += 1) {
        let above = 0;
        let below = 0;
        let count = 0;
        for (let x = xStart; x < xEnd; x += 3) {
          const up = ((y - 1) * width + x) * 4;
          const down = ((y + 1) * width + x) * 4;
          above += data[up] + data[up + 1] + data[up + 2];
          below += data[down] + data[down + 1] + data[down + 2];
          count += 1;
        }
        const jump = Math.abs(below - above) / Math.max(1, count);
        if (jump > bestJump) {
          bestJump = jump;
          bestRow = y;
        }
      }
      return { row: bestRow, jump: bestJump };
    };
    const left = rowJump(0, Math.floor(width / 2));
    const right = rowJump(Math.floor(width / 2), width);
    if (left.jump > 12 && right.jump > 12) {
      const rise = (right.row - left.row) / height;
      tilt = clamp((Math.atan2(rise, 0.5) * 180) / Math.PI, -12, 12);
      horizonY = clamp(((left.row + right.row) / 2) / height, 0.15, 0.85);
      if (Math.abs(tilt) < 0.4) tilt = null;
    }
  }

  const spreadPoint = (point: { x: number; y: number }, other: { x: number; y: number }) => {
    if (Math.hypot(point.x - other.x, point.y - other.y) > 0.18) return point;
    return { x: clamp(point.x + 0.22, 0.08, 0.92), y: clamp(point.y + 0.18, 0.08, 0.92) };
  };
  const darkPoint = spreadPoint(dark, bright);
  const emptyPoint = spreadPoint(empty, bright);

  return {
    mean,
    contrast,
    bright: { x: bright.x, y: bright.y },
    dark: darkPoint,
    empty: emptyPoint,
    tilt,
    horizonY,
  };
}

function score(value: number): number {
  return clamp(Math.round(value), 28, 88);
}

function guessGenre(stats: FrameStats, exif: ExifFacts): Genre {
  const focal = exif.focalLength ? Number(exif.focalLength.replace(/[^\d.]/g, "")) : null;
  if (stats.mean < 0.24) return "Street";
  if (focal != null && focal >= 70) return "Portrait";
  if (focal != null && focal <= 30) return "Landscape";
  return "Other";
}

function aimPhrase(intent: string): string {
  return intent.trim().replace(/^A\s+/i, "a ").replace(/^Just\s+/i, "just ");
}

function point(title: string, observation: string, why: string, how: string, spot: { x: number; y: number }): FeedbackPoint {
  return {
    title,
    observation,
    why,
    howToImprove: how,
    region: regionAround(spot, 0.22, 0.18),
    content: observation,
  };
}

function exifStep(exif: ExifFacts): ReshootStep | null {
  if (exif.shutter) {
    return { title: "Look at the shutter", detail: `This file says ${exif.shutter}. If the photo is dark, a slower shutter lets in more light. Hold still.` };
  }
  if (exif.iso) {
    const digits = exif.iso.replace(/iso/i, "").trim();
    return { title: "Look at the ISO", detail: `This file says ISO ${digits}. A high number can look grainy. Use it only when you need it.` };
  }
  return null;
}

/** A full sitting built from the measured frame. It is a preview, not a model critique. */
export function previewCritique(stats: FrameStats, exif: ExifFacts, intent: string | null): Critique {
  const onThird = Math.min(
    Math.abs(stats.bright.x - 0.33),
    Math.abs(stats.bright.x - 0.66),
    Math.abs(stats.bright.y - 0.33),
    Math.abs(stats.bright.y - 0.66),
  ) < 0.12;
  const centered = Math.abs(stats.bright.x - 0.5) < 0.08 && Math.abs(stats.bright.y - 0.5) < 0.08;
  const scores = {
    framing: score(centered ? 46 : onThird ? 74 : 58),
    composition: score(50 + (1 - Math.hypot(stats.empty.x - stats.bright.x, stats.empty.y - stats.bright.y)) * 20),
    lighting: score(40 + stats.contrast * 160),
    exposure: score(82 - Math.abs(stats.mean - 0.45) * 110),
  };
  const aim = intent ? aimPhrase(intent) : null;
  const intentReflection = aim
    ? `You were going for ${aim}. I kept that in mind. If that was the point, the quiet part of the frame can stay. I would only step closer if that was not the aim.`
    : null;
  const steps: ReshootStep[] = [
    { title: "Find the bright part", detail: "Stand so the brightest thing is not stuck in the middle, unless you meant it to be." },
    { title: "Watch the dark mass", detail: stats.mean < 0.28
      ? "The frame is dark. Wait for a little more light, or move so the dark part is not most of the photo."
      : "See if the dark part is helping the shape, or just filling the frame." },
    { title: "Check the quiet area", detail: "If you wanted that empty space, leave it. If you wanted the subject, step closer." },
  ];
  const extra = exifStep(exif);
  if (extra) steps.push(extra);
  const subject = regionAround(stats.bright, 0.28, 0.24);
  const critique: Critique = {
    promptVersion: "preview",
    detectedGenre: guessGenre(stats, exif),
    genreConfidence: 40,
    scores,
    categoryEvidence: {
      framing: onThird ? "The bright part sits near a third." : "The bright part is not sitting on a third.",
      composition: "One part of the frame is much quieter than the rest.",
      lighting: stats.contrast < 0.08 ? "The light is flat across the frame." : "The light changes across the frame.",
      exposure: stats.mean < 0.28 ? "The frame is dark overall." : stats.mean > 0.72 ? "The frame is very bright." : "The overall brightness is in a middle range.",
    },
    overallScore: computeOverallScore(scores),
    model: "preview",
    opening: "The brightest part is where my eye goes first.",
    intentReflection,
    works: [point(
      "Bright part",
      "The brightest part is clear.",
      onThird ? "It sits near a third, so the eye has somewhere to land." : "It is the part I see first. Keep it easy to find.",
      "Keep that bright part in the frame.",
      stats.bright,
    )],
    improve: [
      point(
        "Dark mass",
        "A dark mass takes part of the frame.",
        aim
          ? `If you wanted ${aim}, that dark can stay. If you did not, give the bright part more room.`
          : "It is large enough to pull the eye off the bright part.",
        "Move so the dark part is smaller, or wait for more light on it.",
        stats.dark,
      ),
      point(
        "Quiet area",
        "One area of the frame is almost empty.",
        aim
          ? `If you wanted ${aim}, the quiet space can be part of it. Step closer only if that was not the aim.`
          : "Little is happening there, so the frame feels larger than the subject.",
        "Step closer if you want the subject to fill more of the photo.",
        stats.empty,
      ),
    ],
    reshoot: [point(
      "Step closer or wait",
      "Take it again with the bright part still easy to see.",
      "The next frame can keep what works and give the subject more room.",
      "Move, then look at the edges before you press the shutter.",
      stats.bright,
    )],
    reshootSteps: steps,
    topFix: aim
      ? `If ${aim} was the point, keep the quiet space. If not, step closer to the bright part.`
      : "Step closer so the bright part has more room, unless you wanted the empty space.",
    genreAdvice: "This is only a preview of the frame, not a full reading of the subject.",
    genreMetrics: [
      { label: "Bright part", score: scores.framing },
      { label: "How dark", score: scores.exposure },
    ],
    horizonTiltDeg: stats.tilt,
    cropSuggestion: subject,
    scene: {
      setting: stats.mean < 0.22 ? "outdoor" : "unclear",
      light: stats.mean < 0.22 ? "The frame is dark, with one brighter part." : "The light is the bright part against the rest.",
      timeOfDay: stats.mean < 0.2 ? "It looks like night or a dark room." : null,
      placeNote: null,
    },
    glossary: [],
    seeing: {
      attention: [
        { x: stats.bright.x, y: stats.bright.y, weight: 1 },
        { x: stats.dark.x, y: stats.dark.y, weight: 0.4 },
      ],
      subject,
      light: {
        degrees: stats.bright.x < 0.5 ? 270 : 90,
        note: "The bright part is the light I can measure.",
        confidence: 0.4,
      },
      instruments: ["thirds", "light", "crop"],
      horizonY: stats.horizonY,
    },
    preview: true,
  };
  return critique;
}

export function analyzeImage(src: string): Promise<FrameStats> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const width = 48;
      const height = Math.max(32, Math.round(48 * (image.naturalHeight / Math.max(1, image.naturalWidth))));
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        reject(new Error("canvas"));
        return;
      }
      context.drawImage(image, 0, 0, width, height);
      resolve(analyzePixels(context.getImageData(0, 0, width, height).data, width, height));
    };
    image.onerror = () => reject(new Error("image"));
    image.src = src;
  });
}
