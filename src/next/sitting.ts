import type { Critique, InstrumentId, Region } from "../critique/types";
import { copy } from "../copy/strings";

export type NoteKind = "works" | "improve";
export type NoteTool = "crop" | "thirds" | "horizon" | "light" | null;

export interface PhotoNote {
  id: string;
  kind: NoteKind;
  x: number;
  y: number;
  headline: string;
  body: string;
  instrument: InstrumentId | null;
  tool: NoteTool;
  pattern: boolean;
  /** Which way the number steps off the subject when the automatic side would cover it. */
  side?: "left" | "right" | "up" | "down";
}

const NOTES: Record<string, Omit<PhotoNote, "id">[]> = {
  "01": [
    { kind: "works", x: 0.51, y: 0.41, headline: "The painted face is sharp.", body: "I can see the eyes and the red feathers. That is the part to keep.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.2, y: 0.46, headline: "The knight is too small.", body: "The wall takes most of the photo. If the quiet wall is the mood you wanted, leave it. If you wanted the knight, step closer.", instrument: null, tool: "crop", pattern: true },
    { kind: "improve", x: 0.51, y: 0.62, headline: "The light on the toy is flat.", body: "Light from the front hides the round shape. Put a lamp to one side.", instrument: "light", tool: null, pattern: false },
  ],
  "02": [
    { kind: "works", x: 0.56, y: 0.22, headline: "Light from the left shows the face.", body: "The right side of the face is in shadow. I can see the nose and the cheek.", instrument: "light", tool: null, pattern: false },
    { kind: "improve", x: 0.12, y: 0.42, headline: "The blue bottle pulls you away.", body: "It is brighter than the statue. If the place is the point, let the bottle stay and move so the statue still leads.", instrument: null, tool: "crop", pattern: true, side: "right" },
    { kind: "improve", x: 0.14, y: 0.08, headline: "The top of the bottle is cut off.", body: "The frame also cuts the base of the statue. Step back so both fit.", instrument: null, tool: null, pattern: false, side: "right" },
  ],
  "03": [
    { kind: "works", x: 0.5, y: 0.46, headline: "The bright opening is the photo.", body: "The brick walls point straight at the daylight. Keep them.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.16, headline: "The dark ceiling takes the top.", body: "It fills the upper half. If that dark is the mood, keep it. If you wanted the opening, tilt down.", instrument: null, tool: "crop", pattern: false },
    { kind: "improve", x: 0.52, y: 0.5, headline: "The person is very small.", body: "Wait until someone walks into the bright opening.", instrument: null, tool: null, pattern: false },
  ],
  "04": [
    { kind: "works", x: 0.51, y: 0.38, headline: "The dog looks straight at you.", body: "The eyes are sharp and they meet the camera. Keep that.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.14, headline: "Too much empty grass above.", body: "The dog sits low. If you wanted the place, the grass can stay. If you wanted the dog, get the camera down to the eyes.", instrument: null, tool: "crop", pattern: true },
    { kind: "improve", x: 0.66, y: 0.84, headline: "The green ball is hard to see.", body: "It sits under the front paw, half in the grass. Move the grass, or leave the ball out.", instrument: null, tool: null, pattern: false, side: "right" },
  ],
  "05": [
    { kind: "works", x: 0.36, y: 0.58, headline: "The path leads to the two people.", body: "Their long shadows fall on the pale path. I would keep both.", instrument: "attention", tool: null, pattern: false, side: "left" },
    { kind: "improve", x: 0.5, y: 0.2, headline: "The mountain takes the top.", body: "The dark slope is bigger than the people. If the place is the point, keep the mountain. If you wanted the people, tilt down.", instrument: "thirds", tool: "thirds", pattern: false },
  ],
  "06": [
    { kind: "works", x: 0.48, y: 0.6, headline: "The two people sit still.", body: "They look out over the water. I can see their shape against the lake.", instrument: "eye-line", tool: null, pattern: false, side: "left" },
    { kind: "improve", x: 0.14, y: 0.28, headline: "The red flag covers the lake.", body: "It is large and bright. If the flag is the moment, step until it sits beside them. If not, step past it.", instrument: null, tool: "crop", pattern: false },
    { kind: "improve", x: 0.78, y: 0.48, headline: "The white sign pulls you away.", body: "It sits right beside them. Shift until the sign is out.", instrument: null, tool: null, pattern: false },
  ],
  "07": [
    { kind: "works", x: 0.5, y: 0.37, headline: "The two people show the size of the lake.", body: "They sit at the end of the boards. The boards point toward them.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.55, headline: "The dock is bigger than the people.", body: "Empty boards fill the lower half. If the dock is the place, keep the boards. If you wanted the two people, step closer.", instrument: "thirds", tool: "thirds", pattern: false },
    { kind: "improve", x: 0.18, y: 0.34, headline: "The busy beach pulls you left.", body: "People and boards on the left fight the couple. Shift so open water is behind them.", instrument: null, tool: null, pattern: false },
  ],
  "08": [
    { kind: "works", x: 0.62, y: 0.45, headline: "Side light shows each cut log.", body: "The round ends are bright and the gaps stay dark. I can tell one log from the next.", instrument: "light", tool: null, pattern: false },
    { kind: "improve", x: 0.9, y: 0.4, headline: "The right edge cuts the pile.", body: "The logs run out of the frame. Step back until the end is inside.", instrument: null, tool: null, pattern: false },
    { kind: "improve", x: 0.14, y: 0.9, headline: "The grey road does not belong.", body: "It sits at the bottom left. If you wanted the quiet of the wood, tilt up so the road leaves.", instrument: null, tool: null, pattern: false },
  ],
};

export const SAMPLE_AIM: Record<string, string> = {
  "01": "A mood",
  "02": "A place",
  "03": "A mood",
  "04": "A place",
  "05": "A place",
  "06": "A moment",
  "07": "A place",
  "08": "A mood",
};

function center(region: Region | null): { x: number; y: number } | null {
  if (!region) return null;
  return { x: region.x + region.width / 2, y: region.y + region.height / 2 };
}

function sentence(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 72) return clean.endsWith(".") ? clean : `${clean}.`;
  const cut = clean.slice(0, 72);
  const space = cut.lastIndexOf(" ");
  const short = (space > 40 ? cut.slice(0, space) : cut).replace(/[.,;:]$/, "");
  return `${short}.`;
}

function notesFromCritique(critique: Critique): Omit<PhotoNote, "id">[] {
  const notes: Omit<PhotoNote, "id">[] = [];
  const work = critique.works[0];
  if (work) {
    const spot = center(work.region) ?? { x: 0.5, y: 0.4 };
    notes.push({
      kind: "works",
      x: spot.x,
      y: spot.y,
      headline: sentence(work.observation),
      body: work.why,
      instrument: null,
      tool: null,
      pattern: false,
    });
  }
  critique.improve.slice(0, 2).forEach((point, index) => {
    const spot = center(point.region) ?? { x: 0.5, y: index === 0 ? 0.22 : 0.72 };
    const body = index === 0 && critique.intentReflection
      ? `${point.why} ${critique.intentReflection}`
      : point.why;
    const tool = index === 0 && critique.cropSuggestion ? "crop" : index === 1 && critique.horizonTiltDeg != null ? "horizon" : index === 1 ? "light" : "thirds";
    notes.push({
      kind: "improve",
      x: spot.x,
      y: spot.y,
      headline: sentence(point.observation),
      body,
      instrument: tool === "crop" ? null : tool,
      tool,
      pattern: false,
    });
  });
  return notes;
}

export function buildNotes(sampleId?: string, critique?: Critique | null): PhotoNote[] {
  const curated = sampleId ? NOTES[sampleId] : undefined;
  const seeds = curated && curated.length > 0 ? curated : critique ? notesFromCritique(critique) : [];
  return seeds.slice(0, 5).map((seed, index) => ({ ...seed, id: `${sampleId ?? "photo"}-${index}` }));
}

export function noteKindLabel(kind: NoteKind): string {
  return kind === "works" ? copy.guide.worksWell : copy.guide.tryThis;
}
