import { requestCritique } from "../app/api";
import type { Critique, CritiqueRequest } from "../critique/types";
import { SAMPLE_AIM } from "../next/sitting";
import { SAMPLES } from "../next/samples";
import { loadHistory, saveCritique, type StoredCritique } from "../storage/history";
import { resolveDataMode, type DataMode } from "./mode";
import { analyzeImage, previewCritique } from "./preview";

export interface CritiqueSource {
  mode: DataMode;
  critiquePhoto(input: CritiqueRequest & { imageDataUrl: string }): Promise<Critique>;
  loadHistory(): Promise<StoredCritique[]>;
  saveCritique(record: StoredCritique): Promise<void>;
}

const DAYS = ["2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];

export function exampleHistory(): StoredCritique[] {
  return SAMPLES.map((item, index) => ({
    id: `sample-${item.id}`,
    createdAt: `${DAYS[index]}T12:00:00.000Z`,
    localDate: DAYS[index],
    imageDataUrl: item.image,
    exif: item.exif,
    capturedAt: item.capturedAt,
    experienceLevel: "beginner" as const,
    intent: SAMPLE_AIM[item.id] ?? null,
    result: item.critique,
    sample: true,
    sampleLabel: item.label,
  }));
}

async function savedHistory(): Promise<StoredCritique[]> {
  try {
    return await loadHistory();
  } catch {
    return [];
  }
}

export const mockSource: CritiqueSource = {
  mode: "mock",
  async critiquePhoto(input) {
    const stats = await analyzeImage(input.imageDataUrl);
    return previewCritique(stats, input.exif, input.intent);
  },
  async loadHistory() {
    const saved = await savedHistory();
    const byId = new Map(saved.map((item) => [item.id, item]));
    for (const example of exampleHistory()) {
      if (!byId.has(example.id)) byId.set(example.id, example);
    }
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  saveCritique,
};

export const liveSource: CritiqueSource = {
  mode: "live",
  async critiquePhoto(input) {
    const { imageDataUrl: _image, ...request } = input;
    return requestCritique(request);
  },
  async loadHistory() {
    const saved = await savedHistory();
    const byId = new Map(saved.map((item) => [item.id, item]));
    for (const example of exampleHistory()) {
      if (!byId.has(example.id)) byId.set(example.id, example);
    }
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  saveCritique,
};

export function sourceFor(mode: DataMode): CritiqueSource {
  return mode === "live" ? liveSource : mockSource;
}

export function currentSource(search = "", session: DataMode | null = null): CritiqueSource {
  return sourceFor(resolveDataMode(search, session));
}
