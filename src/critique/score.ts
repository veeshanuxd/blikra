import type { CategoryScores } from "./types";

/**
 * The overall score is the unweighted mean of the four category scores,
 * rounded to the nearest integer. The model does not choose it.
 * Experience level never moves this number.
 */
export function computeOverallScore(scores: CategoryScores): number {
  const mean = (scores.framing + scores.composition + scores.lighting + scores.exposure) / 4;
  return Math.round(mean);
}
