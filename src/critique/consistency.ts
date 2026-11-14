import type { CategoryScores, Critique } from "./types";

export interface ScoreSpread {
  min: number;
  max: number;
  mean: number;
  spread: number;
}

export function scoreSpread(values: number[]): ScoreSpread {
  if (values.length === 0) {
    return { min: 0, max: 0, mean: 0, spread: 0 };
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    min,
    max,
    mean: Math.round(mean * 10) / 10,
    spread: max - min,
  };
}

export function hedgingMessage(scores: CategoryScores): string | null {
  const parked = Object.values(scores).filter((score) => score === 50).length;
  if (parked >= 3) {
    return "Three or more category scores are exactly 50. 50 is a specific middle, not a default. Re-read the anchors and move any category the evidence separates.";
  }
  return null;
}

const OPPOSITES: Array<[string, RegExp, RegExp]> = [
  ["camera height", /\b(get lower|kneel|lie down|crouch)\b/i, /\b(shoot from above|from overhead|look down on|raise the camera|stand taller)\b/i],
  ["distance", /\b(step closer|move closer|get closer|walk closer)\b/i, /\b(step back|back up|move back|farther away)\b/i],
  ["flash", /\b(turn off the flash|no flash|without the flash)\b/i, /\b(turn the flash on|use the flash|with the flash)\b/i],
];

export function adviceText(critique: Pick<Critique, "improve" | "reshoot" | "reshootSteps" | "topFix">): string {
  return [
    critique.topFix,
    ...critique.improve.map((point) => point.howToImprove),
    ...critique.reshoot.map((point) => point.howToImprove),
    ...critique.reshootSteps.map((step) => step.detail),
  ].join("\n");
}

export function findContradictions(critique: Pick<Critique, "improve" | "reshoot" | "reshootSteps" | "topFix">): string | null {
  const text = adviceText(critique);
  const hits = OPPOSITES.filter(([, left, right]) => left.test(text) && right.test(text)).map(([name]) => name);
  if (hits.length === 0) return null;
  return `The advice contradicts itself about ${hits.join(" and ")}. Pick one direction and make opening, the points, the reshoot steps, and the top fix all say that.`;
}
