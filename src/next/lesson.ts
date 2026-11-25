import type { Critique } from "../critique/types";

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
