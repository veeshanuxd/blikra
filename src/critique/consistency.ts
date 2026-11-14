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
