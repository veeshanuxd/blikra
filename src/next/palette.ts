export interface Palette {
  bg: string;
  accent: string;
  ink: string;
  wash: string;
}

function channel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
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
  const bg = g / n;
  const bb = b / n;
  const dark = (c: number) => channel(c * 0.16 + 8);
  const lift = (c: number) => channel(c * 0.55 + 90);
  return {
    bg: `rgb(${dark(br)}, ${dark(bg)}, ${dark(bb)})`,
    accent: `rgb(${lift(accent[0])}, ${lift(accent[1])}, ${lift(accent[2])})`,
    ink: "rgba(255, 250, 244, 0.94)",
    wash: `rgba(${dark(br)}, ${dark(bg)}, ${dark(bb)}, 0.72)`,
  };
}

export function paletteFromImage(src: string): Promise<Palette> {
  return new Promise((resolve) => {
    const fallback: Palette = {
      bg: "rgb(18, 16, 14)",
      accent: "rgb(214, 176, 130)",
      ink: "rgba(255, 250, 244, 0.94)",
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
