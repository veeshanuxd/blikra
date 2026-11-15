import type { Critique, Genre, InstrumentId, Region } from "../critique/types";
import { copy } from "../copy/strings";
import { SAMPLES, VIZSLA, type SamplePhoto } from "./samples";

export interface Beat {
  id: string;
  text: string;
  mark: "none" | "region" | "dim" | "crop" | "line";
  region: Region | null;
  suggestions: Array<{ label: string; to: string }>;
}

export const SAMPLE_CRITIQUE: Critique = VIZSLA.critique;
export const SAMPLE_IMAGE = VIZSLA.image;
export const SAMPLE_MEMORY = `${copy.beats.habit} ${copy.beats.habitTry}`;

const PORTRAIT_LIKE = new Set<Genre>(["Portrait", "Pet", "Wildlife"]);
const PEOPLE = new Set<Genre>(["People"]);
const LAND_LIKE = new Set<Genre>(["Landscape", "Nature"]);
const STREET = new Set<Genre>(["Street"]);
const ARCHITECTURE = new Set<Genre>(["Architecture"]);

export function instrumentsFor(critique: Critique): InstrumentId[] {
  const chosen = critique.seeing?.instruments?.filter(Boolean);
  if (chosen && chosen.length > 0) return chosen.slice(0, 5);
  if (LAND_LIKE.has(critique.detectedGenre)) return ["attention", "horizon", "thirds", "light"];
  if (PORTRAIT_LIKE.has(critique.detectedGenre) || PEOPLE.has(critique.detectedGenre)) {
    return ["attention", "separation", "eye-line", "light", "crop"];
  }
  if (STREET.has(critique.detectedGenre)) return ["attention", "thirds", "light", "separation"];
  if (ARCHITECTURE.has(critique.detectedGenre)) return ["attention", "thirds", "light", "crop"];
  return ["attention", "separation", "thirds", "crop"];
}

export function instrumentCaption(critique: Critique, instrument: InstrumentId, disagreed: boolean): { text: string; trust: string } {
  if (disagreed && (instrument === "eye-line" || instrument === "thirds")) {
    return { text: copy.trust.eyeLineNoted, trust: copy.trust.eyeLine };
  }
  if (instrument === "attention") {
    return { text: critique.opening, trust: copy.trust.attention };
  }
  if (instrument === "separation") {
    return { text: copy.beats.separation, trust: copy.trust.separation };
  }
  if (instrument === "eye-line") {
    return { text: critique.topFix, trust: copy.trust.eyeLine };
  }
  if (instrument === "light") {
    const note = critique.seeing?.light.note ?? critique.scene.light;
    const confidence = critique.seeing?.light.confidence ?? 0.5;
    return { text: note, trust: confidence >= 0.65 ? copy.trust.lightSure : copy.trust.lightGuess };
  }
  if (instrument === "horizon") {
    const tilt = critique.horizonTiltDeg;
    if (tilt == null) return { text: copy.trust.horizonNone, trust: copy.trust.horizonNone };
    if (tilt === 0) return { text: copy.trust.horizonLevel, trust: copy.trust.horizonFact };
    return { text: `The horizon tilts about ${Math.abs(tilt).toFixed(1)} degrees.`, trust: copy.trust.horizonFact };
  }
  if (instrument === "thirds") {
    return { text: critique.improve[0]?.observation ?? critique.opening, trust: copy.trust.thirds };
  }
  if (instrument === "gaze") {
    return { text: critique.works[0]?.why ?? critique.opening, trust: copy.trust.gaze };
  }
  return { text: copy.beats.cropHint, trust: copy.trust.crop };
}

const NEXT_LABEL: Record<InstrumentId, string> = {
  attention: copy.actions.eyePath,
  separation: copy.actions.subject,
  "eye-line": copy.actions.eyeLine,
  gaze: copy.actions.gaze,
  thirds: copy.actions.thirds,
  horizon: copy.actions.horizon,
  light: copy.actions.light,
  crop: copy.actions.crop,
};

export function nextAction(critique: Critique, instrument: InstrumentId): { label: string; instrument: InstrumentId | "notes" } {
  const list = instrumentsFor(critique);
  const index = list.indexOf(instrument);
  const next = index >= 0 ? list[index + 1] : list[0];
  if (next) return { label: NEXT_LABEL[next], instrument: next };
  return { label: copy.actions.notes, instrument: "notes" };
}

export function noteForTap(critique: Critique, x: number, y: number): string {
  const points = [...critique.improve, ...critique.works, ...critique.reshoot];
  const hit = points.find((point) => {
    const region = point.region;
    if (!region) return false;
    return x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height;
  });
  if (hit) return `${hit.observation} ${hit.why}`;
  if (y < 0.28) return copy.beats.quietTop;
  if (x < 0.18) return copy.beats.quietLeft;
  return copy.beats.quietElse;
}

export function describeSeeing(sample: SamplePhoto | null, instrument: InstrumentId): string {
  return sample?.describe[instrument] ?? copy.terms[instrument] ?? "";
}

export function beatFor(critique: Critique, id: string, step: number, said: string | null, memory: string | null): Beat {
  const lead = critique.improve[0]?.region ?? critique.seeing?.subject ?? null;
  if (id === "opening") {
    return {
      id: "opening",
      text: `${critique.opening} ${copy.beats.hope}`,
      mark: "region",
      region: critique.works[0]?.region ?? null,
      suggestions: [{ label: copy.mentor.continue, to: "lead" }],
    };
  }
  if (id === "intent") {
    const aim = said?.trim();
    const reflection = critique.intentReflection
      ? critique.intentReflection
      : aim
        ? `You wanted ${aim}. What gets in the way is this: ${critique.topFix}`
        : critique.topFix;
    return {
      id: "intent",
      text: reflection,
      mark: "region",
      region: lead,
      suggestions: [{ label: copy.mentor.continue, to: "lead" }],
    };
  }
  if (id === "why") {
    const point = critique.improve[0];
    return {
      id: "why",
      text: point ? `${point.observation} ${point.why}` : critique.categoryEvidence.framing,
      mark: "region",
      region: point?.region ?? null,
      suggestions: [
        { label: copy.replies.show, to: "show" },
        { label: copy.replies.again, to: "reshoot" },
      ],
    };
  }
  if (id === "show") {
    return {
      id: "show",
      text: copy.beats.show,
      mark: "dim",
      region: critique.seeing?.subject ?? critique.works[0]?.region ?? null,
      suggestions: [
        { label: copy.replies.again, to: "reshoot" },
        { label: copy.replies.works, to: "working" },
      ],
    };
  }
  if (id === "reshoot") {
    const steps = critique.reshootSteps;
    const current = steps[Math.min(step, Math.max(steps.length - 1, 0))];
    const more = step < steps.length - 1;
    return {
      id: "reshoot",
      text: current ? `${current.title}. ${current.detail}` : critique.topFix,
      mark: step === 0 ? "line" : "crop",
      region: critique.cropSuggestion,
      suggestions: more
        ? [{ label: copy.replies.next, to: "reshoot" }, { label: copy.back, to: "lead" }]
        : [{ label: copy.back, to: "lead" }, { label: copy.replies.works, to: "working" }],
    };
  }
  if (id === "working") {
    const point = critique.works[0];
    return {
      id: "working",
      text: point ? `${point.observation} ${point.why}` : critique.opening,
      mark: "region",
      region: point?.region ?? null,
      suggestions: [
        { label: copy.replies.why, to: "why" },
        { label: copy.replies.again, to: "reshoot" },
      ],
    };
  }
  if (id === "score") {
    const scores = critique.scores;
    return {
      id: "score",
      text: `${critique.overallScore} out of 100. Framing ${scores.framing}, composition ${scores.composition}, light ${scores.lighting}, exposure ${scores.exposure}. ${copy.beats.scoreLead}`,
      mark: "none",
      region: null,
      suggestions: [{ label: copy.back, to: "lead" }],
    };
  }
  if (id === "memory") {
    return {
      id: "memory",
      text: memory || copy.beats.noPattern,
      mark: "none",
      region: null,
      suggestions: [{ label: copy.replies.again, to: "reshoot" }, { label: copy.back, to: "lead" }],
    };
  }
  if (id === "place-ask") {
    return {
      id: "place-ask",
      text: copy.beats.placeAsk,
      mark: "none",
      region: null,
      suggestions: [
        { label: copy.beats.usePlace, to: "place-yes" },
        { label: copy.beats.skipPlace, to: "lead" },
      ],
    };
  }
  if (id === "place-yes") {
    return {
      id: "place-yes",
      text: copy.beats.placeYes,
      mark: "none",
      region: null,
      suggestions: [{ label: copy.mentor.continue, to: "lead" }],
    };
  }
  return {
    id: "lead",
    text: critique.topFix,
    mark: "region",
    region: lead,
    suggestions: [
      { label: copy.replies.why, to: "why" },
      { label: copy.replies.show, to: "show" },
      { label: copy.replies.again, to: "reshoot" },
      { label: copy.replies.works, to: "working" },
    ],
  };
}

export function patternFromHistory(centeredCount: number, total: number): string | null {
  if (total >= 3 && centeredCount >= 3) {
    return `This is the ${ordinal(centeredCount)} time the subject is in the middle. Try moving it to one side.`;
  }
  if (total >= 4) {
    return `You have brought ${total} photos. One habit is worth a small change on the next photo.`;
  }
  return null;
}

function ordinal(n: number): string {
  if (n === 3) return "third";
  if (n === 4) return "fourth";
  if (n === 5) return "fifth";
  return `${n}th`;
}

export function sampleMemory(hasCenterHabit: boolean): string | null {
  if (!hasCenterHabit) return null;
  return SAMPLE_MEMORY;
}
