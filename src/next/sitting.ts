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
    { kind: "works", x: 0.51, y: 0.41, headline: "The painted face is sharp.", body: "The face and the red feathers are clear. That detail is what makes the toy worth a closer look.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.2, y: 0.46, headline: "The knight is too small here.", body: "Most of the photo is empty wall, so the toy looks lost. A tighter frame would give it more weight.", instrument: null, tool: "crop", pattern: true },
    { kind: "improve", x: 0.51, y: 0.62, headline: "The light on the toy is flat.", body: "Light from the front hides the round shape. Light from one side would show that the toy has depth.", instrument: "light", tool: null, pattern: false },
  ],
  "02": [
    { kind: "works", x: 0.56, y: 0.22, headline: "Light from the left shows the face.", body: "The soft light leaves the right side in shadow. That is what gives the statue its shape.", instrument: "light", tool: null, pattern: false },
    { kind: "improve", x: 0.12, y: 0.42, headline: "The bottle pulls you away.", body: "The bright blue fights the calm statue. Move the bottle out so the statue can stand alone.", instrument: null, tool: "crop", pattern: true, side: "right" },
    { kind: "improve", x: 0.14, y: 0.08, headline: "The top of the bottle is cut off.", body: "The frame slices the bottle and the base of the statue. Step back so both objects sit fully inside.", instrument: null, tool: null, pattern: false, side: "right" },
  ],
  "03": [
    { kind: "works", x: 0.5, y: 0.46, headline: "The bright opening is the picture.", body: "The brick walls lead the eye straight to the daylight. That frame is already doing the work.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.16, headline: "The dark ceiling takes the top.", body: "It fills the upper half and does not add much. Tilt down so more of the path shows.", instrument: null, tool: "crop", pattern: false },
    { kind: "improve", x: 0.52, y: 0.5, headline: "The person is very small.", body: "A figure closer to the light would make a clearer moment. Wait until someone reaches the opening.", instrument: null, tool: null, pattern: false },
  ],
  "04": [
    { kind: "works", x: 0.51, y: 0.38, headline: "The dog's eyes hold the photo.", body: "The look is sharp and straight at the camera. That direct look is the moment.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.14, headline: "Too much empty grass above.", body: "The dog sits low and the paws are near the bottom. Get the camera down so the eyes sit higher in the frame.", instrument: null, tool: "crop", pattern: true },
    { kind: "improve", x: 0.78, y: 0.74, headline: "The ball is hard to see.", body: "A small green ball sits by the front paw, partly in the grass. Clear a little grass if you want it to read.", instrument: null, tool: null, pattern: false },
  ],
  "05": [
    { kind: "works", x: 0.36, y: 0.58, headline: "The path leads to the two people.", body: "Their long shadows fall on the pale path. That contrast is the strong part of the photo.", instrument: "attention", tool: null, pattern: false, side: "left" },
    { kind: "improve", x: 0.5, y: 0.2, headline: "The mountain takes the top.", body: "The dark slope fills more of the photo than the people. Tilt down so the path and the people lead.", instrument: "thirds", tool: "thirds", pattern: false },
  ],
  "06": [
    { kind: "works", x: 0.48, y: 0.6, headline: "The two people are the quiet moment.", body: "They sit still and look out over the water. Their outline is clear against the lake.", instrument: "eye-line", tool: null, pattern: false, side: "left" },
    { kind: "improve", x: 0.14, y: 0.28, headline: "The red flag covers the lake.", body: "It is large and bright, so the eye hits it first. Step past the flag so the people can hold the photo.", instrument: null, tool: "crop", pattern: false },
    { kind: "improve", x: 0.78, y: 0.48, headline: "The sign pulls the eye.", body: "The white board beside them breaks the quiet. Shift until the sign leaves the frame.", instrument: null, tool: null, pattern: false },
  ],
  "07": [
    { kind: "works", x: 0.5, y: 0.37, headline: "The two people give the lake a scale.", body: "They sit at the end of the boards, small but clear. The lines of the wood lead toward them.", instrument: "attention", tool: null, pattern: false },
    { kind: "improve", x: 0.5, y: 0.55, headline: "The dock is bigger than the people.", body: "The empty boards fill the lower half. Step closer and get lower so the people fill more of the photo.", instrument: "thirds", tool: "thirds", pattern: false },
    { kind: "improve", x: 0.18, y: 0.34, headline: "The busy beach pulls the eye.", body: "People and boards on the left compete with the couple. Shift so open water sits behind them.", instrument: null, tool: null, pattern: false },
  ],
  "08": [
    { kind: "works", x: 0.62, y: 0.45, headline: "Side light shows each cut log.", body: "The round ends are bright and the gaps stay dark. That contrast is what makes the pile read.", instrument: "light", tool: null, pattern: false },
    { kind: "improve", x: 0.9, y: 0.4, headline: "The right edge cuts the pile.", body: "The logs end outside the frame, so the pile feels unfinished. Step back until the end is inside.", instrument: null, tool: null, pattern: false },
    { kind: "improve", x: 0.14, y: 0.9, headline: "The road does not belong.", body: "A grey strip at the bottom left pulls away from the wood. Tilt up a little so the road leaves.", instrument: null, tool: null, pattern: false },
  ],
};

export function buildNotes(sampleId?: string): PhotoNote[] {
  const seeds = (sampleId && NOTES[sampleId]) || [];
  return seeds.slice(0, 5).map((seed, index) => ({ ...seed, id: `${sampleId ?? "photo"}-${index}` }));
}

export function noteKindLabel(kind: NoteKind): string {
  return kind === "works" ? copy.guide.worksWell : copy.guide.tryThis;
}
