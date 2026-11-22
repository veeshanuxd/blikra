import type { ExperienceLevel, UserProfile } from "../critique/types";
import { EMPTY_PROFILE, isExperienceLevel } from "../critique/types";

const KEY = "blikra.profile";

export function normalizeProfile(value: unknown): UserProfile {
  if (!value || typeof value !== "object") return { ...EMPTY_PROFILE };
  const source = value as Record<string, unknown>;
  const list = (input: unknown) =>
    Array.isArray(input) ? input.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  return {
    experienceLevel: isExperienceLevel(source.experienceLevel) ? source.experienceLevel : "beginner",
    loves: list(source.loves).slice(0, 8),
    lovesNote: typeof source.lovesNote === "string" ? source.lovesNote.slice(0, 240) : "",
    improve: list(source.improve).slice(0, 8),
    improveNote: typeof source.improveNote === "string" ? source.improveNote.slice(0, 240) : "",
    introSeen: source.introSeen === true,
    keptChoices: list(source.keptChoices).slice(0, 24),
  };
}

export function loadProfile(): UserProfile {
  if (typeof localStorage === "undefined") return { ...EMPTY_PROFILE };
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeProfile(JSON.parse(raw)) : { ...EMPTY_PROFILE };
  } catch {
    return { ...EMPTY_PROFILE };
  }
}

export function saveProfile(profile: UserProfile): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(normalizeProfile(profile)));
}

export function setExperienceLevel(level: ExperienceLevel): UserProfile {
  const next = { ...loadProfile(), experienceLevel: level };
  saveProfile(next);
  return next;
}
