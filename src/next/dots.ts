/** Where a note points, and where its number sits so it does not cover that spot. */

export interface Point {
  x: number;
  y: number;
  side?: "left" | "right" | "up" | "down";
}

/** Pixels from the subject to the center of the number. Clears a face-sized spot. */
const CLEAR_PX = 78;
const CIRCLE_PX = 16;

export function placeDots(anchors: Point[], width: number, height: number): Point[] {
  const placed: Point[] = [];
  anchors.forEach((anchor, index) => {
    placed.push(offsetDot(anchor, index, anchors, placed, width, height));
  });
  return placed;
}

export function leaderLine(from: Point, to: Point, width: number, height: number) {
  const fx = from.x * width;
  const fy = from.y * height;
  const tx = to.x * width;
  const ty = to.y * height;
  const dx = tx - fx;
  const dy = ty - fy;
  const distance = Math.hypot(dx, dy) || 1;
  const start = CIRCLE_PX + 2;
  const end = 8;
  if (distance <= start + end) return null;
  const rest = distance - end;
  return {
    x1: fx + (dx / distance) * start,
    y1: fy + (dy / distance) * start,
    x2: fx + (dx / distance) * rest,
    y2: fy + (dy / distance) * rest,
  };
}

function offsetDot(anchor: Point, index: number, anchors: Point[], placed: Point[], width: number, height: number): Point {
  const reach = anchor.side ? 112 : CLEAR_PX;
  let best = clampSpot(anchor, index, width, height);
  let bestScore = Number.POSITIVE_INFINITY;
  for (let step = 0; step < 16; step += 1) {
    const angle = (step / 16) * Math.PI * 2;
    const raw = {
      x: anchor.x + (Math.cos(angle) * reach) / width,
      y: anchor.y + (Math.sin(angle) * reach) / height,
    };
    const spot = clampSpot(raw, index, width, height);
    const score = scoreSpot(spot, anchor, index, anchors, placed, width, height, angle, reach);
    if (score < bestScore) {
      best = spot;
      bestScore = score;
    }
  }
  return best;
}

function clampSpot(spot: Point, index: number, width: number, height: number): Point {
  const padX = (index === 0 ? 46 : 22) / width;
  const padTop = 22 / height;
  const padBottom = (index === 0 ? 48 : 22) / height;
  return {
    x: Math.min(1 - padX, Math.max(padX, spot.x)),
    y: Math.min(1 - padBottom, Math.max(padTop, spot.y)),
  };
}

function scoreSpot(
  spot: Point,
  anchor: Point,
  index: number,
  anchors: Point[],
  placed: Point[],
  width: number,
  height: number,
  angle: number,
  reach: number,
): number {
  let score = 0;
  const own = pixels(spot, anchor, width, height);
  const minClear = Math.min(70, reach - 8);
  if (own < minClear) score += 2000 + (minClear - own) * 10;
  else score += Math.max(0, reach - own) * 2;

  anchors.forEach((other) => {
    if (other === anchor) return;
    const gap = pixels(spot, other, width, height);
    if (gap < CLEAR_PX) score += 900 + (CLEAR_PX - gap);
  });

  placed.forEach((other, otherIndex) => {
    const gap = pixels(spot, other, width, height);
    if (gap < 56) score += 1200 + (56 - gap) * 8;
    if (otherIndex === 0) {
      const label = { x: other.x, y: other.y + 34 / height };
      const labelGap = pixels(spot, label, width, height);
      if (labelGap < 40) score += 700;
    }
  });

  if (index === 0) {
    const label = { x: spot.x, y: spot.y + 34 / height };
    if (pixels(label, anchor, width, height) < 40) score += 800;
  }

  const vertical = Math.abs(Math.sin(angle));
  score += vertical * 28;
  if (anchor.side === "left" || anchor.side === "right") score += Math.abs(spot.y - anchor.y) * height * 12;
  if (anchor.side === "up" || anchor.side === "down") score += Math.abs(spot.x - anchor.x) * width * 12;
  if (anchor.side && compass(angle) === anchor.side) score -= 500;
  return score;
}

function compass(angle: number): NonNullable<Point["side"]> {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  if (Math.abs(cos) >= Math.abs(sin)) return cos >= 0 ? "right" : "left";
  return sin >= 0 ? "down" : "up";
}

function pixels(a: Point, b: Point, width: number, height: number): number {
  return Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
}
