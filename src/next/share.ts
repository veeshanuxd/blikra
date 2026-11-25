import { copy, goingFor } from "../copy/strings";

export interface ShareNote {
  kind: "works" | "improve";
  headline: string;
  body: string;
}

export interface ShareStep {
  title: string;
  detail: string;
}

export function notesShareText(aim: string | null, notes: ShareNote[], steps: ShareStep[] = []): string {
  const lines: string[] = [];
  if (aim) lines.push(goingFor(aim), "");
  notes.forEach((note, index) => {
    const tag = note.kind === "works" ? copy.guide.worksTag : copy.guide.fixTag;
    lines.push(`${index + 1}. ${note.headline} (${tag})`, note.body, "");
  });
  if (steps.length) {
    lines.push(copy.guide.nextTime);
    steps.forEach((step, index) => lines.push(`${index + 1}. ${step.title}. ${step.detail}`));
  }
  return lines.join("\n").trim();
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export async function shareText(text: string): Promise<"shared" | "saved" | "cancel"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: copy.guide.listTitle, text });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancel";
    }
  }
  download(new Blob([text], { type: "text/plain" }), "blikra-notes.txt");
  return "saved";
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("photo"));
    image.src = src;
  });
}

/** A plain card: the photo, then the notes. No mark, no size choices. */
export async function renderNoteCard(photo: string, aim: string | null, notes: ShareNote[]): Promise<Blob> {
  const image = await loadImage(photo);
  const width = 900;
  const photoHeight = Math.round(width * (image.naturalHeight / Math.max(1, image.naturalWidth)));
  const lineHeight = 28;
  const textLines = notesShareText(aim, notes).split("\n");
  const height = photoHeight + 36 + textLines.length * lineHeight + 28;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.fillStyle = "#1a1410";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, photoHeight);
  context.fillStyle = "#fffaf4";
  context.font = "22px Outfit, sans-serif";
  textLines.forEach((line, index) => {
    context.fillText(line, 28, photoHeight + 40 + index * lineHeight, width - 56);
  });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("card");
  return blob;
}

export async function shareCard(photo: string, aim: string | null, notes: ShareNote[]): Promise<"shared" | "saved" | "cancel"> {
  const blob = await renderNoteCard(photo, aim, notes);
  const file = new File([blob], "blikra-notes.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title: copy.guide.listTitle, text: notesShareText(aim, notes) });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancel";
    }
  }
  download(blob, "blikra-notes.png");
  return "saved";
}
