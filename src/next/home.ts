import type { StoredCritique } from "../storage/history";
import { streakWords } from "../storage/streak";
import { cameraCaption } from "./camera";
import { buildNotes } from "./sitting";

export interface LatestCard {
  item: StoredCritique;
  line: string;
  streak: string | null;
  caption: string | null;
  example: boolean;
}

function oneLine(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length > 90 ? `${clean.slice(0, 87).replace(/\s+\S*$/, "")}…` : clean;
}

/** The newest photo of yours, or the newest example when you have none. */
export function latestCard(history: StoredCritique[], today?: string): LatestCard | null {
  if (history.length === 0) return null;
  const own = history.filter((item) => !item.sample && item.imageDataUrl);
  const pool = own.length > 0 ? own : history.filter((item) => item.imageDataUrl);
  const item = [...pool].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!item) return null;
  const sampleId = item.sample && item.id.startsWith("sample-") ? item.id.slice("sample-".length) : undefined;
  const notes = buildNotes(sampleId, item.result);
  const raw = notes.find((note) => note.kind === "works")?.headline
    ?? notes[0]?.headline
    ?? item.result.works[0]?.observation
    ?? item.result.topFix
    ?? "";
  return {
    item,
    line: oneLine(raw),
    streak: streakWords(pool.map((entry) => entry.localDate), today),
    caption: cameraCaption(item.exif),
    example: Boolean(item.sample),
  };
}
