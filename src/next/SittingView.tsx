import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Critique, Region } from "../critique/types";
import { copy, notesPrompt, notesSeen, type SampleVoice } from "../copy/strings";
import { loadProfile, saveProfile } from "../storage/profile";
import { leaderLine, placeDots } from "./dots";
import { photoShift } from "./frame";
import { SeeingLayer } from "./SeeingLayer";
import { buildNotes, noteKindLabel, type PhotoNote } from "./sitting";

type Panel =
  | { mode: "note" | "tool"; index: number }
  | { mode: "list" }
  | { mode: "shoot" }
  | { mode: "ask"; x: number; y: number; text: string }
  | null;

function fitBox(container: HTMLElement, image: HTMLImageElement) {
  const cw = container.clientWidth || 1;
  const ch = container.clientHeight || 1;
  const scale = Math.min(cw / (image.naturalWidth || 1), ch / (image.naturalHeight || 1));
  const width = (image.naturalWidth || 1) * scale;
  const height = (image.naturalHeight || 1) * scale;
  return { left: (cw - width) / 2, top: (ch - height) / 2, width, height };
}

export function SittingView({
  photo,
  alt,
  critique,
  voice,
  looking,
  failed,
  notice,
  sampleId,
  noteClose,
  onNoteActive,
  pushLayer,
  requestBack,
  onRetry,
  onTryAgain,
}: {
  photo: string;
  alt: string;
  critique: Critique | null;
  voice?: SampleVoice;
  looking: boolean;
  failed: boolean;
  notice: string | null;
  sampleId?: string;
  noteClose: number;
  onNoteActive: (open: boolean) => void;
  pushLayer: () => void;
  requestBack: () => void;
  onRetry: () => void;
  onTryAgain: () => void;
}) {
  const notes = useMemo(() => (critique && !looking ? buildNotes(sampleId) : []), [critique, looking, sampleId]);
  const [panel, setPanel] = useState<Panel>(null);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [shift, setShift] = useState(0);
  const [crop, setCrop] = useState<Region>({ x: 0.08, y: 0.12, width: 0.84, height: 0.76 });
  const [comparing, setComparing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [moreBelow, setMoreBelow] = useState(false);
  const [fit, setFit] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const layer = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setPanel(null);
    setSeen(new Set());
    setAsking(false);
    setShift(0);
    setSaved(false);
    layer.current = false;
    if (critique?.cropSuggestion) setCrop(critique.cropSuggestion);
    setKept(new Set(loadProfile().keptChoices));
  }, [critique]);

  useEffect(() => {
    if (!noteClose) return;
    setPanel(null);
    setAsking(false);
    layer.current = false;
    const back = returnFocus.current;
    window.setTimeout(() => back?.focus({ preventScroll: true, focusVisible: false } as FocusOptions), 0);
  }, [noteClose]);

  useEffect(() => {
    if (panel) closeRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }, [panel]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || panel?.mode !== "shoot") {
      setMoreBelow(false);
      return;
    }
    const measure = () => setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 12);
    measure();
    const frame = requestAnimationFrame(measure);
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [panel, voice, saved]);

  useEffect(() => {
    const image = new Image();
    const place = () => {
      if (stageRef.current && image.naturalWidth) setFit(fitBox(stageRef.current, image));
    };
    image.onload = place;
    image.src = photo;
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [photo]);

  useEffect(() => {
    const place = () => {
      const stage = stageRef.current;
      const sheet = sheetRef.current;
      if (!panel || !stage || !sheet || fit.height === 0) {
        setShift(0);
        return;
      }
      const stageBox = stage.getBoundingClientRect();
      const sheetTop = sheet.getBoundingClientRect().top - stageBox.top;
      const anchor =
        panel.mode === "note" || panel.mode === "tool"
          ? notes[panel.index]
            ? fit.top + notes[panel.index].y * fit.height
            : null
          : panel.mode === "ask"
            ? fit.top + panel.y * fit.height
            : null;
      setShift(photoShift({
        photoTop: fit.top,
        photoHeight: fit.height,
        bandTop: 72,
        bandBottom: sheetTop - 28,
        anchorY: anchor,
      }));
    };
    place();
    const frame = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
    };
  }, [panel, notes, fit]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && layer.current) {
        event.preventDefault();
        requestBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function openLayer() {
    if (layer.current) return;
    layer.current = true;
    onNoteActive(true);
    pushLayer();
  }

  function closePanel() {
    if (layer.current) requestBack();
  }

  function openNote(index: number, from?: HTMLElement | null) {
    returnFocus.current = from ?? (document.getElementById(`note-dot-${index}`) as HTMLElement | null);
    openLayer();
    setPanel({ mode: "note", index });
    setSeen((current) => new Set(current).add(index));
    setAsking(false);
  }

  function keepNote(note: PhotoNote) {
    const profile = loadProfile();
    const next = profile.keptChoices.includes(note.headline) ? profile.keptChoices : [...profile.keptChoices, note.headline];
    saveProfile({ ...profile, keptChoices: next });
    setKept((current) => new Set(current).add(note.id));
  }

  function onPhotoClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!asking || fit.width === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    let best = 0;
    let bestDist = Infinity;
    notes.forEach((note, index) => {
      const dist = Math.hypot(note.x - x, note.y - y);
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    });
    if (notes.length && bestDist < 0.16) {
      openNote(best);
      return;
    }
    openLayer();
    setPanel({ mode: "ask", x, y, text: copy.guide.sampleOnly });
    setAsking(false);
  }

  const active = panel && (panel.mode === "note" || panel.mode === "tool") ? notes[panel.index] : null;
  const seenCount = seen.size;
  const spots = useMemo(
    () => (fit.width > 0 ? placeDots(notes.map((note) => ({ x: note.x, y: note.y, side: note.side })), fit.width, fit.height) : []),
    [notes, fit.width, fit.height],
  );

  return (
    <div className="bn-photo">
      <div ref={stageRef} className="bn-stage-full">
        {fit.width > 0 && (
          <div
            className="bn-photo-layer"
            style={{ left: fit.left, top: fit.top, width: fit.width, height: fit.height, transform: `translateY(${shift}px)` }}
            onClick={onPhotoClick}
          >
            <img src={photo} alt={alt} className={looking ? "bn-looking h-full w-full object-fill" : "h-full w-full object-fill"} />
            {critique && active?.instrument && panel?.mode === "note" && (
              <SeeingLayer critique={critique} instrument={active.instrument} crop={crop} comparing={false} reveal={1} />
            )}
            {critique && panel?.mode === "tool" && active?.tool && !comparing && (
              <SeeingLayer critique={critique} instrument={active.tool === "crop" ? "crop" : active.tool} crop={crop} comparing={false} reveal={1} />
            )}
            {fit.width > 0 && (
              <svg className="bn-leaders" viewBox={`0 0 ${fit.width} ${fit.height}`} aria-hidden="true">
                {notes.map((note, index) => {
                  const spot = spots[index];
                  if (!spot) return null;
                  const line = leaderLine(spot, note, fit.width, fit.height);
                  if (!line) return null;
                  return (
                    <g key={note.id}>
                      <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke="rgba(18,16,14,0.55)" strokeWidth="3" strokeLinecap="round" />
                      <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke="rgba(255,250,244,0.92)" strokeWidth="1.25" strokeLinecap="round" />
                    </g>
                  );
                })}
              </svg>
            )}
            {notes.map((note, index) => (
              <button
                key={note.id}
                id={`note-dot-${index}`}
                type="button"
                className={`bn-note-dot${note.kind === "improve" ? " is-improve" : ""}${kept.has(note.id) ? " is-kept" : ""}${seen.has(index) ? " is-seen" : ""}${index === 0 && !seen.has(0) ? " is-start" : ""}`}
                style={{ left: `${(spots[index]?.x ?? note.x) * 100}%`, top: `${(spots[index]?.y ?? note.y) * 100}%` }}
                onClick={(event) => {
                  event.stopPropagation();
                  openNote(index, event.currentTarget);
                }}
              >
                <span className="bn-note-face">{index + 1}</span>
                {index === 0 && !seen.has(0) && <span className="bn-start">{copy.guide.startHere}</span>}
                <span className="sr-only">{`. Note ${index + 1} of ${notes.length}, ${noteKindLabel(note.kind)}${seen.has(index) ? ", seen" : ""}: ${note.headline}`}</span>
              </button>
            ))}
            {panel?.mode === "ask" && (
              <span className="bn-note-dot is-ask" style={{ left: `${panel.x * 100}%`, top: `${panel.y * 100}%` }} aria-hidden="true">
                <span className="bn-note-face">?</span>
              </span>
            )}
          </div>
        )}
      </div>

      {!panel && (
        <div className="bn-photo-bar">
          <p className="text-base leading-snug">
            {failed ? (notice || copy.failed.title) : looking ? copy.looking : seenCount === 0 ? notesPrompt(notes.length) : notesSeen(seenCount, notes.length)}
          </p>
          {!looking && (
          <div className="mt-2 flex gap-2">
            {failed ? (
              <>
                <button type="button" className="bn-btn bn-btn-primary" style={{ flex: 1, width: "auto" }} onClick={onTryAgain}>{copy.failed.retry}</button>
                <button type="button" className="bn-btn bn-btn-tonal" style={{ flex: 1, width: "auto" }} onClick={onRetry}>{copy.failed.sample}</button>
              </>
            ) : (
              <>
                <button type="button" className="bn-btn bn-btn-tonal" aria-pressed={asking} onClick={() => setAsking((value) => !value)}>{copy.guide.ask}</button>
                <button type="button" className="bn-btn bn-btn-tonal" onClick={() => { openLayer(); setPanel({ mode: "list" }); }}>{copy.guide.list}</button>
              </>
            )}
          </div>
          )}
        </div>
      )}

      {panel && (
        <div ref={sheetRef} className="bn-note-sheet" role="dialog" aria-modal="true" aria-labelledby="note-title" onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const root = event.currentTarget;
          const items = [...root.querySelectorAll<HTMLElement>("button, summary, input")].filter((item) => !item.hasAttribute("disabled"));
          if (items.length === 0) return;
          const first = items[0];
          const last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}>
          <div className="bn-handle" aria-hidden="true" />
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 id="note-title" className="text-base">
              {panel.mode === "list" && copy.guide.listTitle}
              {panel.mode === "shoot" && copy.guide.nextTime}
              {panel.mode === "ask" && copy.guide.askTitle}
              {panel.mode === "tool" && copy.guide.try}
              {panel.mode === "note" && active && noteKindLabel(active.kind)}
            </h2>
            <button ref={closeRef} type="button" className="bn-btn bn-btn-tonal" onClick={closePanel}>{copy.close}</button>
          </div>
          <div className="bn-scroll-wrap">
          <div ref={scrollRef} className="bn-note-scroll">
            {panel.mode === "list" && (
              <ul className="flex flex-col gap-2">
                {notes.map((note, index) => (
                  <li key={note.id}>
                    <button type="button" className="bn-btn bn-btn-tonal h-auto w-full py-3 text-left" onClick={() => openNote(index)}>
                      {index + 1}. {noteKindLabel(note.kind)}. {note.headline}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {panel.mode === "ask" && <p className="text-base leading-relaxed">{panel.text}</p>}
            {panel.mode === "shoot" && (
              <>
                <ol className="flex flex-col gap-3">
                  {(voice?.steps ?? []).map((item, index) => (
                    <li key={item.title} className="text-base leading-relaxed">
                      <span className="block">{index + 1}. {item.title}</span>
                      <span className="mt-1 block">{item.detail}</span>
                    </li>
                  ))}
                </ol>
                {voice?.camera && (
                  <details className="mt-4">
                    <summary className="bn-btn bn-btn-tonal">{copy.camera}</summary>
                    <p className="mt-2 text-base leading-relaxed">{voice.camera}</p>
                  </details>
                )}
                {saved && <p className="mt-3 text-base">{copy.guide.saved}</p>}
              </>
            )}
            {panel.mode === "tool" && active && (
              <div className="flex flex-col items-center gap-3">
                <p className="self-stretch text-base leading-relaxed">{active.headline}</p>
                {active.tool === "crop" && (
                  <>
                    <button type="button" className={comparing ? "bn-btn bn-btn-primary w-full" : "bn-btn bn-btn-tonal w-full"} aria-pressed={comparing} onClick={() => setComparing((value) => !value)}>
                      {comparing ? copy.tools.compareOn : copy.tools.compare}
                    </button>
                    <CropPad crop={crop} setCrop={setCrop} />
                    <button type="button" className="bn-text" onClick={() => critique?.cropSuggestion && setCrop(critique.cropSuggestion)}>{copy.tools.reset}</button>
                  </>
                )}
                {active.tool && active.tool !== "crop" && <p className="self-stretch text-base leading-relaxed">{active.body}</p>}
              </div>
            )}
            {panel.mode === "note" && active && (
              <>
                <p className="bn-serif text-[1.45rem] leading-snug">{kept.has(active.id) ? copy.guide.kept : active.headline}</p>
                {!kept.has(active.id) && <p className="mt-3 text-base leading-relaxed">{active.body}</p>}
                {active.kind === "improve" && !kept.has(active.id) && (
                  <div className="mt-4">
                    <p className="text-base">{copy.guide.want}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" className="bn-btn bn-btn-tonal" onClick={() => undefined}>{copy.guide.no}</button>
                      <button type="button" className="bn-btn bn-btn-tonal" onClick={() => keepNote(active)}>{copy.guide.yes}</button>
                    </div>
                  </div>
                )}
                {active.pattern && !kept.has(active.id) && (
                  <p className="bn-callout mt-3 text-base leading-relaxed"><span className="block">{copy.guide.pattern}</span>{copy.beats.habit}</p>
                )}
                {active.tool && !kept.has(active.id) && (
                  <button type="button" className="bn-btn bn-btn-primary mt-4 w-full" onClick={() => setPanel({ mode: "tool", index: panel.index })}>{copy.guide.try}</button>
                )}
              </>
            )}
          </div>
          {panel.mode === "shoot" && moreBelow && <div className="bn-scroll-fade" aria-hidden="true" />}
          </div>
          {panel.mode === "note" && (
            <div className="mt-2 flex gap-2">
              <button type="button" className="bn-btn bn-btn-tonal" disabled={panel.index === 0} aria-disabled={panel.index === 0} onClick={() => openNote(panel.index - 1)}>{copy.guide.previous}</button>
              <button
                type="button"
                className="bn-btn bn-btn-primary"
                style={{ flex: 1, width: "auto" }}
                onClick={() => (panel.index === notes.length - 1 ? setPanel({ mode: "shoot" }) : openNote(panel.index + 1))}
              >
                {panel.index === notes.length - 1 ? copy.guide.nextTime : copy.guide.nextNote}
              </button>
            </div>
          )}
          {panel.mode === "tool" && (
            <button type="button" className="bn-btn bn-btn-primary mt-2 w-full" onClick={() => setPanel({ mode: "note", index: panel.index })}>{copy.guide.done}</button>
          )}
          {panel.mode === "shoot" && (
            <div className="bn-shoot-bar mt-2 flex gap-2">
              <button type="button" className="bn-btn bn-btn-tonal" onClick={() => setPanel({ mode: "note", index: Math.max(0, notes.length - 1) })}>{copy.guide.previous}</button>
              <button
                type="button"
                className="bn-btn bn-btn-primary"
                style={{ flex: 1, width: "auto" }}
                onClick={() => {
                  const lines = (voice?.steps ?? []).map((item, index) => `${index + 1}. ${item.title}. ${item.detail}`);
                  localStorage.setItem("blikra.saved_notes", JSON.stringify({ at: new Date().toISOString(), lines }));
                  setSaved(true);
                }}
              >
                {copy.guide.save}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CropPad({ crop, setCrop }: { crop: Region; setCrop: React.Dispatch<React.SetStateAction<Region>> }) {
  const maxX = Math.max(0, 1 - crop.width);
  const maxY = Math.max(0, 1 - crop.height);
  const moves = [
    ["is-up", copy.tools.up, 0, -0.04, crop.y <= 0.001],
    ["is-left", copy.tools.left, -0.04, 0, crop.x <= 0.001],
    ["is-right", copy.tools.right, 0.04, 0, crop.x >= maxX - 0.001],
    ["is-down", copy.tools.down, 0, 0.04, crop.y >= maxY - 0.001],
  ] as const;
  return (
    <div className="bn-pad" role="group" aria-label={copy.tools.moveFrame}>
      {moves.map(([place, label, dx, dy, ended]) => (
        <button
          key={label}
          type="button"
          className={place}
          aria-label={ended ? `${label}. ${copy.tools.endOfFrame}` : label}
          disabled={ended}
          onClick={() => setCrop((current) => ({
            ...current,
            x: Math.min(Math.max(0, 1 - current.width), Math.max(0, current.x + dx)),
            y: Math.min(Math.max(0, 1 - current.height), Math.max(0, current.y + dy)),
          }))}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            {place === "is-up" && <path d="M11 5 L6 12 H16 Z" fill="currentColor" />}
            {place === "is-right" && <path d="M17 11 L10 6 V16 Z" fill="currentColor" />}
            {place === "is-left" && <path d="M5 11 L12 6 V16 Z" fill="currentColor" />}
            {place === "is-down" && <path d="M11 17 L6 10 H16 Z" fill="currentColor" />}
          </svg>
        </button>
      ))}
    </div>
  );
}
