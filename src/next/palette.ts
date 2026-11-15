export interface Palette {
  bg: string;
  accent: string;
  ink: string;
  wash: string;
}

function channel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function linear(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: number[]): number {
  return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
}

function contrast(a: number[], b: number[]): number {
  const left = luminance(a);
  const right = luminance(b);
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

/** Lighten a colour until text on the dark ground reaches 4.5:1. */
function readableAccent(accent: number[], ground: number[]): number[] {
  let next = accent.slice();
  for (let step = 0; step < 12 && contrast(next, ground) < 4.5; step += 1) {
    next = next.map((value) => channel(value + (255 - value) * 0.18));
  }
  return next;
}

export function paletteFromPixels(data: Uint8ClampedArray): Palette {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  let bestScore = -1;
  let accent = [180, 140, 90];
  for (let i = 0; i < data.length; i += 16) {
    const pr = data[i];
    const pg = data[i + 1];
    const pb = data[i + 2];
    const alpha = data[i + 3];
    if (alpha < 200) continue;
    r += pr;
    g += pg;
    b += pb;
    count += 1;
    const max = Math.max(pr, pg, pb);
    const min = Math.min(pr, pg, pb);
    const sat = max === 0 ? 0 : (max - min) / max;
    const score = sat * 2 + max / 255;
    if (score > bestScore && max > 40) {
      bestScore = score;
      accent = [pr, pg, pb];
    }
  }
  const n = Math.max(1, count);
  const br = r / n;
  const bgc = g / n;
  const bb = b / n;
  const dark = (c: number) => channel(c * 0.38 + 16);
  const ground = [dark(br), dark(bgc), dark(bb)];
  const lift = (c: number) => channel(c * 0.55 + 90);
  const accentRgb = readableAccent([lift(accent[0]), lift(accent[1]), lift(accent[2])], ground);
  return {
    bg: `rgb(${ground[0]}, ${ground[1]}, ${ground[2]})`,
    accent: `rgb(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]})`,
    ink: "rgb(255, 250, 244)",
    wash: `rgba(${ground[0]}, ${ground[1]}, ${ground[2]}, 0.92)`,
  };
}

export function paletteFromImage(src: string): Promise<Palette> {
  return new Promise((resolve) => {
    const fallback: Palette = {
      bg: "rgb(18, 16, 14)",
      accent: "rgb(214, 176, 130)",
      ink: "rgb(255, 250, 244)",
      wash: "rgba(18, 16, 14, 0.72)",
    };
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 24;
      canvas.height = 32;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        resolve(fallback);
        return;
      }
      context.drawImage(image, 0, 0, 24, 32);
      resolve(paletteFromPixels(context.getImageData(0, 0, 24, 32).data));
    };
    image.onerror = () => resolve(fallback);
    image.src = src;
  });
}
