import type { Critique } from "../critique/types";

export function genreLine(genre: string): string {
  return `I read this as ${genre.toLowerCase()}.`;
}

export function reshootCompare(previous: number, now: number, fix: string): string {
  return `Last time the score was ${previous}. This time it is ${now}. Last time I said: ${fix}`;
}

/** One lesson and one drill taken from this critique. Nothing is stored in a library. */
export function lessonFrom(critique: Critique | null | undefined): { lesson: string; drill: string } | null {
  if (!critique) return null;
  const weak = critique.improve[0];
  const step = critique.reshootSteps[0];
  const lesson = weak?.observation?.trim() || critique.topFix?.trim();
  const drill = step ? `${step.title}. ${step.detail}` : critique.topFix?.trim();
  if (!lesson || !drill) return null;
  return { lesson, drill };
}
