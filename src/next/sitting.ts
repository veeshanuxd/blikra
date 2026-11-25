import type { InstrumentId } from "../critique/types";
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
    { kind: "improve", x: 0.2, y: 0.46, headline: "The knight is too small.", body: "The wall takes most of the photo. Step closer so the knight fills the frame.", instrument: null, tool: "crop", pattern: true },
    { kind: "improve", x: 0.51, y: 0.62, headline: "The light on the toy is flat.", body: "Light from the front hides the round shape. Put a lamp to one side.", instrument: "light", tool: null, pattern: false },
  ],
  "02": [
    { kind: "works", x: 0.56, y: 0.22, headline: "Light from the left shows the face.", body: "The right side of the face is in shadow. I can see the nose and the cheek.", instrument: "light", tool: null, pattern: false },
    { kind: "improve", x: 0.12, y: 0.42, headline: "The blue bottle pulls you away.", body: "It is brighter than the statue. Move it out of the photo.", instrument: null, tool: "crop", pattern: true, side: "right" },
    { kind: "improve", x: 0.14, y: 0.08, headline: "The top of the bottle is cut off.", body: "The frame also cuts the base of the statue. Step back so both fit.", instrument: null, tool: null, pattern: false, side: "right" },
  ],
  "03": [
    { kind: "works", x: 0.5, y: 0.46, headline: "The bright opening is the photo.", body: "The brick walls point straight at the daylight. Keep them.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.16, headline: "The dark ceiling takes the top.", body: "It fills the upper half and adds nothing. Tilt down so more of the path shows.", instrument: null, tool: "crop", pattern: false },
    { kind: "improve", x: 0.52, y: 0.5, headline: "The person is very small.", body: "Wait until someone walks into the bright opening.", instrument: null, tool: null, pattern: false },
  ],
  "04": [
    { kind: "works", x: 0.51, y: 0.38, headline: "The dog looks straight at you.", body: "The eyes are sharp and they meet the camera. Keep that.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.14, headline: "Too much empty grass above.", body: "The dog sits low and the paws are near the bottom. Get the camera down to the eyes.", instrument: null, tool: "crop", pattern: true },
    { kind: "improve", x: 0.66, y: 0.84, headline: "The green ball is hard to see.", body: "It sits under the front paw, half in the grass. Move the grass, or leave the ball out.", instrument: null, tool: null, pattern: false, side: "right" },
  ],
  "05": [
    { kind: "works", x: 0.36, y: 0.58, headline: "The path leads to the two people.", body: "Their long shadows fall on the pale path. I would keep both.", instrument: "attention", tool: null, pattern: false, side: "left" },
    { kind: "improve", x: 0.5, y: 0.2, headline: "The mountain takes the top.", body: "The dark slope is bigger than the people. Tilt down so the path and the people lead.", instrument: "thirds", tool: "thirds", pattern: false },
  ],
  "06": [
    { kind: "works", x: 0.48, y: 0.6, headline: "The two people sit still.", body: "They look out over the water. I can see their shape against the lake.", instrument: "eye-line", tool: null, pattern: false, side: "left" },
    { kind: "improve", x: 0.14, y: 0.28, headline: "The red flag covers the lake.", body: "It is large and bright, so you see it first. Step past it.", instrument: null, tool: "crop", pattern: false },
    { kind: "improve", x: 0.78, y: 0.48, headline: "The white sign pulls you away.", body: "It sits right beside them. Shift until the sign is out.", instrument: null, tool: null, pattern: false },
  ],
  "07": [
    { kind: "works", x: 0.5, y: 0.37, headline: "The two people show the size of the lake.", body: "They sit at the end of the boards. The boards point toward them.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.55, headline: "The dock is bigger than the people.", body: "Empty boards fill the lower half. Step closer and get lower.", instrument: "thirds", tool: "thirds", pattern: false },
    { kind: "improve", x: 0.18, y: 0.34, headline: "The busy beach pulls you left.", body: "People and boards on the left fight the couple. Shift so open water is behind them.", instrument: null, tool: null, pattern: false },
  ],
  "08": [
    { kind: "works", x: 0.62, y: 0.45, headline: "Side light shows each cut log.", body: "The round ends are bright and the gaps stay dark. I can tell one log from the next.", instrument: "light", tool: null, pattern: false },
    { kind: "improve", x: 0.9, y: 0.4, headline: "The right edge cuts the pile.", body: "The logs run out of the frame. Step back until the end is inside.", instrument: null, tool: null, pattern: false },
    { kind: "improve", x: 0.14, y: 0.9, headline: "The grey road does not belong.", body: "It sits at the bottom left and pulls you off the wood. Tilt up so it leaves.", instrument: null, tool: null, pattern: false },
  ],
};

export function buildNotes(sampleId?: string): PhotoNote[] {
  const seeds = (sampleId && NOTES[sampleId]) || [];
  return seeds.slice(0, 5).map((seed, index) => ({ ...seed, id: `${sampleId ?? "photo"}-${index}` }));
}

export function noteKindLabel(kind: NoteKind): string {
  return kind === "works" ? copy.guide.worksWell : copy.guide.tryThis;
}
