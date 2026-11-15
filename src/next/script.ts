import type { Critique, Region } from "../critique/types";

export interface Beat {
  id: string;
  text: string;
  mark: "none" | "region" | "dim" | "crop" | "line";
  region: Region | null;
  suggestions: Array<{ label: string; to: string }>;
}

const leadRegion: Region = { x: 0.02, y: 0.34, width: 0.28, height: 0.42 };
const dogRegion: Region = { x: 0.16, y: 0.28, width: 0.66, height: 0.48 };
const eyeRegion: Region = { x: 0.4, y: 0.34, width: 0.24, height: 0.2 };

export const SAMPLE_CRITIQUE: Critique = {
  promptVersion: "1.1.0",
  detectedGenre: "Portrait",
  genreConfidence: 70,
  scores: { framing: 50, composition: 50, lighting: 50, exposure: 60 },
  categoryEvidence: {
    framing: "The left edge cuts the dog's back leg, and empty grass sits above the head.",
    composition: "The eyes land in the middle, with little else arranging the frame.",
    lighting: "Evening shade is even and flat, with no bright catch in the eyes.",
    exposure: "The coat and grass are readable, without blown highlights.",
  },
  overallScore: 53,
  model: "gemini-3.6-flash",
  opening: "The warm brown coat and the straight look in the eyes hold against the muted grass.",
  intentReflection:
    "You wanted a moment of looking: a subject, the light, the frame. The dog meeting the lens is that moment. The left edge cuts the back leg, and the empty grass above lets the head float.",
  works: [
    {
      title: "The look",
      observation: "The dog looks straight into the lens, tongue relaxed.",
      why: "A direct look is the moment. Everything else is setting.",
      howToImprove: "Keep that look. Change the height, not the timing.",
      region: eyeRegion,
      content: "The dog looks straight into the lens.",
    },
  ],
  improve: [
    {
      title: "The left edge",
      observation: "The back leg is sliced by the left edge.",
      why: "The body feels unfinished, so the look has less weight.",
      howToImprove: "Leave a little grass to the left of the body.",
      region: leadRegion,
      content: "The back leg is sliced by the left edge.",
    },
  ],
  reshoot: [
    {
      title: "Get lower",
      observation: "The camera looks slightly down on the dog.",
      why: "Eye level makes the look feel shared, not observed from above.",
      howToImprove: "Kneel so the lens meets the eyes.",
      region: eyeRegion,
      content: "Kneel so the lens meets the eyes.",
    },
  ],
  reshootSteps: [
    { title: "Get lower", detail: "Kneel or lie in the grass so the lens is level with the eyes, not looking down." },
    { title: "Leave the body in", detail: "Back up a little so the back leg is not cut by the left edge." },
    { title: "A little direction in the light", detail: "Put the brighter sky just behind your shoulder, so a small light appears in the eyes." },
    { title: "Wait for the look", detail: "Press the shutter when the head turns toward you and the mouth is still relaxed." },
  ],
  topFix: "Get the lens down to the eyes, and leave a little room on the left so the body stays whole.",
  genreAdvice: "Treat the dog as a portrait: the eyes are the picture.",
  genreMetrics: [
    { label: "The look", score: 74, advice: "The eyes meet the lens." },
    { label: "The body in frame", score: 42, advice: "The back leg is cut." },
  ],
  horizonTiltDeg: null,
  cropSuggestion: { x: 0.08, y: 0.22, width: 0.84, height: 0.62 },
  scene: { setting: "outdoor", light: "Flat evening shade", timeOfDay: "Dusk", placeNote: null },
  glossary: [],
};

export const SAMPLE_IMAGE = "/demo/vizsla.jpg";

export const SAMPLE_MEMORY =
  "Third time the subject sits in the middle of the frame. The knight, the statue, and now the dog. Want to try putting the eyes off to one side?";

export function openingBeat(): Beat {
  return {
    id: "opening",
    text: `${SAMPLE_CRITIQUE.opening} What were you hoping this one would hold?`,
    mark: "region",
    region: eyeRegion,
    suggestions: [{ label: "Just keep going", to: "lead" }],
  };
}

export function leadBeat(critique: Critique): Beat {
  const point = critique.improve[0];
  return {
    id: "lead",
    text: critique.topFix,
    mark: "region",
    region: point?.region ?? null,
    suggestions: [
      { label: "Why?", to: "why" },
      { label: "Show me", to: "show" },
      { label: "How would I reshoot it?", to: "reshoot" },
      { label: "What's working?", to: "working" },
    ],
  };
}

export function beatFor(critique: Critique, id: string, step: number, said: string | null, memory: string | null): Beat {
  if (id === "opening") {
    return {
      id: "opening",
      text: `${critique.opening} What were you hoping this one would hold?`,
      mark: "region",
      region: critique.works[0]?.region ?? null,
      suggestions: [{ label: "Just keep going", to: "lead" }],
    };
  }
  if (id === "intent") {
    const aim = said?.trim() || "that feeling";
    const reflection = critique.intentReflection
      ? critique.intentReflection
      : `You wanted ${aim}. What helps is already in the picture. What gets in the way is this: ${critique.topFix}`;
    return {
      id: "intent",
      text: reflection,
      mark: "region",
      region: critique.improve[0]?.region ?? null,
      suggestions: [{ label: "Go on", to: "lead" }],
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
        { label: "Show me", to: "show" },
        { label: "How would I reshoot it?", to: "reshoot" },
      ],
    };
  }
  if (id === "show") {
    return {
      id: "show",
      text: "The rest can fall quiet. This is the part the picture is actually about.",
      mark: "dim",
      region: critique.works[0]?.region ? dogRegion : critique.improve[0]?.region ?? dogRegion,
      suggestions: [
        { label: "How would I reshoot it?", to: "reshoot" },
        { label: "What's working?", to: "working" },
      ],
    };
  }
  if (id === "reshoot") {
    const steps = critique.reshootSteps;
    const current = steps[Math.min(step, steps.length - 1)];
    const more = step < steps.length - 1;
    return {
      id: "reshoot",
      text: current ? `${current.title}. ${current.detail}` : critique.topFix,
      mark: step === 0 ? "line" : "crop",
      region: critique.cropSuggestion,
      suggestions: more
        ? [{ label: "Next step", to: "reshoot" }, { label: "Back to the picture", to: "lead" }]
        : [{ label: "Back to the picture", to: "lead" }, { label: "What's working?", to: "working" }],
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
        { label: "Why the rest struggles", to: "why" },
        { label: "How would I reshoot it?", to: "reshoot" },
      ],
    };
  }
  if (id === "score") {
    const s = critique.scores;
    return {
      id: "score",
      text: `${critique.overallScore} out of 100. Framing ${s.framing}, composition ${s.composition}, light ${s.lighting}, exposure ${s.exposure}. The number is the least interesting part.`,
      mark: "none",
      region: null,
      suggestions: [{ label: "Back to the picture", to: "lead" }],
    };
  }
  if (id === "memory") {
    return {
      id: "memory",
      text: memory || "I don't have enough of your pictures yet to see a pattern.",
      mark: "none",
      region: null,
      suggestions: [{ label: "Try it on this one", to: "reshoot" }, { label: "Back to the picture", to: "lead" }],
    };
  }
  if (id === "place-ask") {
    return {
      id: "place-ask",
      text: "This frame remembers where it was made. Want me to factor that in, only for the light? I won't show the place.",
      mark: "none",
      region: null,
      suggestions: [
        { label: "Yes, just the light", to: "place-yes" },
        { label: "Leave the place out", to: "lead" },
      ],
    };
  }
  if (id === "place-yes") {
    return {
      id: "place-yes",
      text: "All right. I'll use the place only to talk about the light, and I won't name it. On this sitting I'll stay with what I can see.",
      mark: "none",
      region: null,
      suggestions: [{ label: "Go on", to: "lead" }],
    };
  }
  return leadBeat(critique);
}

export function patternFromHistory(centeredCount: number, total: number): string | null {
  if (total >= 3 && centeredCount >= 3) {
    return `This is the ${ordinal(centeredCount)} time the subject sits near the middle. Want to try setting the eyes off to one side?`;
  }
  if (total >= 4) {
    return `You've brought me ${total} pictures. The habit I keep seeing is worth one experiment on the next frame.`;
  }
  return null;
}

function ordinal(n: number): string {
  if (n === 3) return "third";
  if (n === 4) return "fourth";
  if (n === 5) return "fifth";
  return `${n}th`;
}
