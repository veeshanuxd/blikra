import React, { createContext, useContext, useMemo, useState } from "react";
import type { GlossaryEntry } from "../../../critique/types";

const BUILTIN: GlossaryEntry[] = [
  { term: "exposure", plain: "How bright or dark the picture is, and whether the important parts still have detail." },
  { term: "frame within a frame", plain: "A border the scene itself makes, like a doorway or an arch around the subject." },
  { term: "focal point", plain: "The place your eye lands first." },
  { term: "hindquarter", plain: "The back leg and hip of an animal." },
  { term: "aperture", plain: "How wide the lens opening is. Wider makes the background softer. Smaller keeps more of the scene sharp." },
  { term: "shutter", plain: "How long light is let in. A short time freezes motion. A long time can blur it." },
  { term: "ISO", plain: "How sensitive the camera is to light. Higher brightens a dim scene and can add grain." },
  { term: "depth of field", plain: "How much of the picture, from near to far, looks sharp." },
  { term: "leading lines", plain: "Lines in the scene, like a path or a railing, that walk the eye toward something." },
  { term: "rule of thirds", plain: "Placing the subject off to one side, on an imaginary grid, so it isn't stuck in the middle." },
  { term: "bokeh", plain: "The soft blur behind a subject when only one distance is in focus." },
  { term: "catchlight", plain: "A small reflection of the light in someone's eye. It makes a face feel awake." },
  { term: "horizon", plain: "The line where ground or water meets the sky." },
  { term: "key light", plain: "The main light on the subject, the one that gives it shape." },
  { term: "rim light", plain: "A bright edge that separates the subject from what's behind it." },
  { term: "white balance", plain: "Whether colors feel too orange or too blue for the light you were standing in." },
  { term: "noise", plain: "Grainy specks that show up when a picture is made in very little light." },
  { term: "composition", plain: "How the pieces are arranged, and where your eye goes first." },
  { term: "framing", plain: "What you included, what you left out, and how the edges cut the scene." },
  { term: "foreground", plain: "Whatever is closest to the camera." },
  { term: "background", plain: "Whatever sits behind the subject." },
  { term: "negative space", plain: "Empty area that gives the subject room to breathe." },
  { term: "golden hour", plain: "The warm, low sunlight just after sunrise or just before sunset." },
  { term: "backlight", plain: "Light coming from behind the subject, toward the camera." },
  { term: "contrast", plain: "How far apart the bright parts and the dark parts are." },
  { term: "highlights", plain: "The brightest parts of the picture." },
  { term: "shadows", plain: "The darkest parts of the picture." },
  { term: "lighting", plain: "The way light falls on the subject: its direction, softness, and color." },
];

interface GlossaryContextValue {
  terms: GlossaryEntry[];
  beginner: boolean;
}

const GlossaryContext = createContext<GlossaryContextValue>({ terms: BUILTIN, beginner: true });

export function GlossaryProvider({
  entries,
  beginner,
  children,
}: {
  entries?: GlossaryEntry[];
  beginner: boolean;
  children: React.ReactNode;
}) {
  const terms = useMemo(() => {
    const merged = new Map<string, GlossaryEntry>();
    for (const entry of BUILTIN) merged.set(entry.term.toLowerCase(), entry);
    for (const entry of entries ?? []) merged.set(entry.term.toLowerCase(), entry);
    return [...merged.values()].sort((a, b) => b.term.length - a.term.length);
  }, [entries]);

  return <GlossaryContext.Provider value={{ terms, beginner }}>{children}</GlossaryContext.Provider>;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function PlainText({ text, className = "" }: { text: string; className?: string }) {
  const { terms, beginner } = useContext(GlossaryContext);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);

  const pattern = useMemo(() => {
    if (terms.length === 0) return null;
    return new RegExp(`\\b(${terms.map((entry) => escapeRegExp(entry.term)).join("|")})\\b`, "gi");
  }, [terms]);

  const found = new Map<string, GlossaryEntry>();
  const parts: Array<{ key: string; text: string; entry?: GlossaryEntry }> = [];
  if (!pattern) {
    parts.push({ key: "all", text });
  } else {
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      if (index > last) parts.push({ key: `t-${last}`, text: text.slice(last, index) });
      const entry = terms.find((item) => item.term.toLowerCase() === match[0].toLowerCase());
      if (entry) found.set(entry.term.toLowerCase(), entry);
      parts.push({ key: `m-${index}`, text: match[0], entry });
      last = index + match[0].length;
    }
    if (last < text.length) parts.push({ key: `t-${last}`, text: text.slice(last) });
  }

  const matches = [...found.values()];

  return (
    <div className={className}>
      <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
        {parts.map((part) =>
          part.entry ? (
            <button
              key={part.key}
              type="button"
              className="underline decoration-dotted underline-offset-2 text-foreground/90"
              onClick={() => setOpen((current) => ({ ...current, [part.entry!.term.toLowerCase()]: !current[part.entry!.term.toLowerCase()] }))}
            >
              {part.text}
            </button>
          ) : (
            <span key={part.key}>{part.text}</span>
          ),
        )}
      </p>
      {Object.entries(open).some(([, value]) => value) && (
        <div className="mt-2 space-y-1">
          {matches
            .filter((entry) => open[entry.term.toLowerCase()])
            .map((entry) => (
              <p key={entry.term} className="text-[11px] leading-relaxed text-foreground/80">
                <span className="uppercase tracking-wider text-[10px] text-muted-foreground">{entry.term}. </span>
                {entry.plain}
              </p>
            ))}
        </div>
      )}
      {beginner && matches.length > 0 && (
        <button type="button" className="mt-2 text-[10px] uppercase tracking-widest text-muted-foreground" onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Hide the plain words" : "What does this mean?"}
        </button>
      )}
      {showAll && (
        <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2">
          {matches.map((entry) => (
            <p key={entry.term} className="text-[11px] leading-relaxed text-muted-foreground">
              <span className="text-foreground">{entry.term}. </span>
              {entry.plain}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
