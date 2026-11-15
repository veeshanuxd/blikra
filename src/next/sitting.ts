import type { Critique, InstrumentId, Region } from "../critique/types";
import { copy, guideFixes, guideTools, type SampleVoice } from "../copy/strings";
import { instrumentsFor } from "./script";

export type StepKind = "works" | "improve" | "more" | "try" | "next";

export interface SittingStep {
  kind: StepKind;
  label: string;
  headline: string;
  body: string;
  why: string | null;
  instrument: InstrumentId | null;
  ring: Region | null;
  secondaries: Array<"why" | "ask" | "purpose">;
}

function sentence(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.split(/(?<=[.!?])\s/)[0] ?? clean;
}

function worksInstrument(critique: Critique): InstrumentId {
  const list = instrumentsFor(critique);
  if (list.includes("attention")) return "attention";
  if (list.includes("separation")) return "separation";
  if (list.includes("eye-line")) return "eye-line";
  return list[0] ?? "attention";
}

function tryInstrument(critique: Critique): InstrumentId {
  const list = instrumentsFor(critique);
  if (list.includes("crop")) return "crop";
  if (list.includes("thirds")) return "thirds";
  if (list.includes("horizon")) return "horizon";
  if (list.includes("light")) return "light";
  if (list.includes("eye-line")) return "eye-line";
  return list[0] ?? "attention";
}

export function buildSitting(critique: Critique, voice?: SampleVoice, sampleId?: string): SittingStep[] {
  const worksTool = worksInstrument(critique);
  const worksView = voice?.views[worksTool];
  const work = critique.works[0];
  const fix = sampleId ? guideFixes[sampleId] : undefined;
  const tool = tryInstrument(critique);
const tryCopy = guideTools[tool] ?? guideTools.crop;
  const steps: SittingStep[] = [
    {
      kind: "works",
      label: copy.guide.works,
      headline: worksView?.headline ?? sentence(work?.observation ?? critique.opening),
      body: worksView?.body ?? sentence(work?.why ?? critique.opening),
      why: work?.why ?? null,
      instrument: worksTool,
      ring: null,
      secondaries: ["why", "ask"],
    },
    {
      kind: "improve",
      label: copy.guide.improve,
      headline: fix?.improve.headline ?? sentence(critique.topFix),
      body: fix?.improve.body ?? sentence(critique.improve[0]?.why ?? critique.topFix),
      why: critique.improve[0]?.why ?? null,
      instrument: null,
      ring: critique.improve[0]?.region ?? null,
      secondaries: ["why", "ask", "purpose"],
    },
  ];
  if (fix?.more && critique.improve[1]?.region) {
    steps.push({
      kind: "more",
      label: copy.guide.more,
      headline: fix.more.headline,
      body: fix.more.body,
      why: critique.improve[1]?.why ?? null,
      instrument: null,
      ring: critique.improve[1]?.region ?? null,
      secondaries: ["why", "ask"],
    });
  }
  steps.push(
    {
      kind: "try",
      label: copy.guide.try,
      headline: tryCopy.headline,
      body: tryCopy.body,
      why: null,
      instrument: tool,
      ring: null,
      secondaries: ["ask"],
    },
    {
      kind: "next",
      label: copy.guide.next,
      headline: "Next time, try these steps.",
      body: voice?.line ?? sentence(critique.topFix),
      why: null,
      instrument: null,
      ring: null,
      secondaries: [],
    },
  );
  return steps;
}
