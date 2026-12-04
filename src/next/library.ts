import type { StoredCritique } from "../storage/history";
import { buildNotes } from "./sitting";

export type LessonTopic = "Light" | "Framing" | "Timing" | "Focus" | "Color";

export interface Lesson {
  id: string;
  topic: LessonTopic;
  title: string;
  why: string;
  body: string[];
  /** One thing to do on the next shoot. Null when the lesson is only to notice. */
  tryNext: string | null;
  /** Lowercase words. A past note that contains one of these is linked. */
  links: string[];
}

export const LESSON_TOPICS: LessonTopic[] = ["Light", "Framing", "Timing", "Focus", "Color"];

export const LESSONS: Lesson[] = [
  {
    id: "side-light",
    topic: "Light",
    title: "Put the light to one side",
    why: "Light from the front hides the round parts.",
    body: [
      "When the light is behind you, the face or the object looks flat. The shadow that shows a nose, a cheek, or a log end is gone.",
      "Stand so the light comes from the left or the right. You should see a bright side and a darker side.",
      "A window works. So does late sun. You do not need a hard flash.",
    ],
    tryNext: "On the next shoot, put the light to one side of the subject.",
    links: ["light", "lamp", "shadow", "sun", "side"],
  },
  {
    id: "open-shade",
    topic: "Light",
    title: "Step out of the hard sun",
    why: "Hard sun on a face makes black holes for eyes.",
    body: [
      "Midday sun from above leaves the eyes dark and the forehead bright. That is a hard light, not a better one.",
      "Move the person into open shade, under a tree or beside a wall. The light is still daylight. It is just softer.",
      "If you have to stay in the sun, turn them until the sun is a little to the side, not straight down.",
    ],
    tryNext: "Next time you are in hard sun, take one frame in the shade next to it.",
    links: ["sun", "shade", "bright", "dark"],
  },
  {
    id: "closer",
    topic: "Framing",
    title: "Step closer when the subject is the point",
    why: "A small subject in a big frame is easy to miss.",
    body: [
      "If you wanted the knight, the dog, or the person, the empty wall or the empty grass is not helping.",
      "Take two steps in. Then look at the edges. Keep the paws, the hands, and the top of the head inside the frame.",
      "If the place is the point, you can stay back. Just be sure that is what you wanted.",
    ],
    tryNext: "Next shoot, take the frame you like, then one from two steps closer.",
    links: ["closer", "small", "empty", "fill", "step"],
  },
  {
    id: "thirds",
    topic: "Framing",
    title: "Leave the middle when the place leads",
    why: "The middle is calm. It is also where everything fights.",
    body: [
      "A subject in the middle can be right. A portrait looking at you often wants that.",
      "When a path, a shore, or a wall leads somewhere, put the subject on a third. Let the empty part be the way in.",
      "Look at the frame before you press. If the subject sits in the middle and the place is the story, shift.",
    ],
    tryNext: "Next shoot, put the subject on the left third or the right third once.",
    links: ["middle", "third", "path", "mountain"],
  },
  {
    id: "the-look",
    topic: "Timing",
    title: "Wait for the look",
    why: "The eyes, or the step, are the picture.",
    body: [
      "A sharp dog that is looking away is a different photo from a sharp dog that finds you.",
      "Hold the camera up and wait. One more second is often the whole picture.",
      "The same is true of a person mid-step. The foot in the air is the moment. The foot on the ground is the pause.",
    ],
    tryNext: "Next time, take one frame, then wait and take the one after the look.",
    links: ["look", "eyes", "wait", "still"],
  },
  {
    id: "the-opening",
    topic: "Timing",
    title: "Wait for someone to enter the light",
    why: "A bright opening with nobody in it is only a place.",
    body: [
      "A tunnel, a doorway, or a gap in the trees already points at the light. That part is done.",
      "If a person is tiny against it, they do not change the photo yet. Wait until they walk into the bright part.",
      "You can also walk closer so they are large enough to matter. Waiting is the other choice.",
    ],
    tryNext: "Next time you find a bright opening, wait for one person to cross it.",
    links: ["wait", "person", "opening", "small"],
  },
  {
    id: "eyes-sharp",
    topic: "Focus",
    title: "The eyes have to be sharp",
    why: "If the eyes are soft, the photo feels soft.",
    body: [
      "Put the focus point on the nearest eye. On a dog, that is the eye closer to you.",
      "A soft background is fine. A soft eye is not, unless you did it on purpose.",
      "If it is dark and the shutter is slow, brace your arms or raise the shutter. A sharp eye needs a still camera.",
    ],
    tryNext: "Next portrait or pet, check the eye on the camera screen before you move on.",
    links: ["eye", "eyes", "sharp", "focus"],
  },
  {
    id: "one-color",
    topic: "Color",
    title: "One bright color will win",
    why: "A red flag or a blue bottle pulls the eye off the subject.",
    body: [
      "The eye goes to the brightest, most saturated thing. It does not care what you meant.",
      "If that color is the subject, let it be big and let the rest stay quiet.",
      "If it is not, step until it leaves the frame, or until it sits beside the subject instead of on top of it.",
    ],
    tryNext: "Next shoot, notice the brightest color and decide if it belongs.",
    links: ["color", "flag", "bottle", "red", "blue", "bright"],
  },
];

function noteBlob(item: StoredCritique): string {
  const sampleId = item.sample && item.id.startsWith("sample-") ? item.id.slice("sample-".length) : undefined;
  const notes = buildNotes(sampleId, item.result);
  const parts = [
    ...notes.map((note) => `${note.headline} ${note.body}`),
    ...item.result.works.map((point) => `${point.observation} ${point.why}`),
    ...item.result.improve.map((point) => `${point.observation} ${point.why}`),
    item.result.topFix,
  ];
  return parts.join(" ").toLowerCase();
}

/** Yours wins over the examples. Null when no past note matches. */
export function lessonLink(lesson: Lesson, history: StoredCritique[]): "yours" | "examples" | null {
  let yours = false;
  let examples = false;
  for (const item of history) {
    const blob = noteBlob(item);
    if (!lesson.links.some((word) => blob.includes(word))) continue;
    if (item.sample) examples = true;
    else yours = true;
  }
  if (yours) return "yours";
  if (examples) return "examples";
  return null;
}
