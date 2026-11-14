import type { StoredCritique } from "../storage/history";
import { computeStreak, localDateString } from "../storage/streak";

export type PillarName = "Framing" | "Composition" | "Lighting" | "Exposure";

const PILLAR_KEYS = {
  Framing: "framing",
  Composition: "composition",
  Lighting: "lighting",
  Exposure: "exposure",
} as const;

export interface PillarTrend {
  current: number;
  improvement: number | null;
  series: Array<{ date: string; score: number }>;
}

export interface ProgressView {
  currentStreak: number;
  longestStreak: number;
  total: number;
  averageScore: number | null;
  latestScore: number | null;
  weakest: PillarName | null;
  timeline: Array<{ date: string; score: number }>;
  pillars: Record<PillarName, PillarTrend>;
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(5, 10);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function weakestPillar(scores: { framing: number; composition: number; lighting: number; exposure: number }): PillarName {
  const ranked: Array<[PillarName, number]> = [
    ["Framing", scores.framing],
    ["Composition", scores.composition],
    ["Lighting", scores.lighting],
    ["Exposure", scores.exposure],
  ];
  ranked.sort((a, b) => a[1] - b[1]);
  return ranked[0][0];
}

export function deriveProgress(history: StoredCritique[], today = localDateString()): ProgressView {
  const oldestFirst = [...history].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const streak = computeStreak(history.map((item) => item.localDate), today);
  const timeline = oldestFirst.map((item) => ({ date: shortDate(item.createdAt), score: item.result.overallScore }));
  const averageScore = history.length
    ? Math.round(history.reduce((sum, item) => sum + item.result.overallScore, 0) / history.length)
    : null;
  const latest = oldestFirst[oldestFirst.length - 1];

  const pillars = Object.fromEntries(
    (Object.keys(PILLAR_KEYS) as PillarName[]).map((name) => {
      const key = PILLAR_KEYS[name];
      const scores = oldestFirst.map((item) => item.result.scores[key]);
      const series = oldestFirst.map((item) => ({ date: shortDate(item.createdAt), score: item.result.scores[key] }));
      const current = scores.length ? Math.round(average(scores.slice(-5))) : 0;
      let improvement: number | null = null;
      if (scores.length >= 2) {
        const mid = Math.floor(scores.length / 2);
        const earlier = Math.round(average(scores.slice(0, mid)));
        const recent = Math.round(average(scores.slice(mid)));
        improvement = recent - earlier;
      }
      return [name, { current, improvement, series }];
    }),
  ) as Record<PillarName, PillarTrend>;

  return {
    currentStreak: streak.current,
    longestStreak: streak.longest,
    total: history.length,
    averageScore,
    latestScore: latest ? latest.result.overallScore : null,
    weakest: latest ? weakestPillar(latest.result.scores) : null,
    timeline,
    pillars,
  };
}

export function formatExifLine(exif: { aperture: string | null; shutter: string | null; iso: string | null; focalLength: string | null }): string | null {
  const parts = [exif.focalLength, exif.aperture, exif.shutter, exif.iso ? `ISO ${exif.iso}` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export function displayExif(value: string | null): string {
  return value ?? "Missing";
}

export function focalBuckets(history: StoredCritique[]): Array<{ range: string; count: number; percentage: number }> | null {
  const ranges = [
    { range: "<24mm", test: (value: number) => value < 24 },
    { range: "24-35mm", test: (value: number) => value >= 24 && value < 35 },
    { range: "35-50mm", test: (value: number) => value >= 35 && value < 50 },
    { range: "50-85mm", test: (value: number) => value >= 50 && value < 85 },
    { range: "85-135mm", test: (value: number) => value >= 85 && value < 135 },
    { range: "135mm+", test: (value: number) => value >= 135 },
  ];
  const values = history
    .map((item) => {
      const raw = item.exif.focalLength;
      if (!raw) return null;
      const parsed = parseFloat(raw);
      return Number.isFinite(parsed) ? parsed : null;
    })
    .filter((value): value is number => value != null);
  if (values.length === 0) return null;
  return ranges.map((range) => {
    const count = values.filter(range.test).length;
    return { range: range.range, count, percentage: Math.round((count / values.length) * 100) };
  });
}
