import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Critique, ExifFacts, Region } from "../critique/types";
import { composeIntent } from "../app/api";
import { copy, goingFor, notesSeen, photoSummary, type SampleVoice } from "../copy/strings";
import { loadProfile, saveProfile } from "../storage/profile";
import { loadSettings } from "../storage/settings";
import { cameraAriaLabel, cameraCaption, cameraExplain } from "./camera";
import { leaderLine, placeDots } from "./dots";
import { photoShift } from "./frame";
import { horizonLine } from "./guides";
import { FrameMark } from "./FrameMark";
import { SeeingLayer } from "./SeeingLayer";
import { lessonFrom, reshootCompare } from "./lesson";
import { notesShareText, shareCard, shareText } from "./share";
import { buildNotes, noteKindLabel, type PhotoNote } from "./sitting";

type Panel =
  | { mode: "note" | "tool"; index: number }
  | { mode: "list" }
  | { mode: "shoot" }
  | { mode: "ask"; x: number; y: number; text: string }
  | { mode: "camera" }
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
  exif,
  noteClose,
  onNoteActive,
  pushLayer,
  requestBack,
  onRetry,
  onTryAgain,
  aim,
  intentAsk,
  onIntent,
  compareLine,
  comparedTo,
  onReshoot,
  onOpenLessons,
}: {
  photo: string;
  alt: string;
  critique: Critique | null;
  voice?: SampleVoice;
  looking: boolean;
  failed: boolean;
  notice: string | null;
  sampleId?: string;
  exif?: ExifFacts | null;
  noteClose: number;
  onNoteActive: (open: boolean) => void;
  pushLayer: () => void;
  requestBack: () => void;
  onRetry: () => void;
  onTryAgain: () => void;
  aim?: string | null;
  intentAsk?: boolean;
  onIntent?: (intent: string | null) => void;
  compareLine?: string | null;
  comparedTo?: { overallScore: number; topFix: string } | null;
  onReshoot?: () => void;
  onOpenLessons?: () => void;
}) {
  const notes = useMemo(() => (critique && !looking ? buildNotes(sampleId, critique) : []), [critique, looking, sampleId]);
  useEffect(() => { setGuide("off"); }, [photo]);
  const [panel, setPanel] = useState<Panel>(null);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [shift, setShift] = useState(0);
  const [crop, setCrop] = useState<Region>({ x: 0.08, y: 0.12, width: 0.84, height: 0.76 });
  const [saved, setSaved] = useState(false);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [guide, setGuide] = useState<"off" | "thirds" | "horizon">("off");
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [chips, setChips] = useState<string[]>([]);
  const [intentNote, setIntentNote] = useState("");
  const [moreBelow, setMoreBelow] = useState(false);
  const [fit, setFit] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [coverTop, setCoverTop] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const bindSheet = (node: HTMLElement | null) => {
    sheetRef.current = node;
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const layer = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setPanel(null);
    setSeen(new Set());
    setAsking(false);
    setShift(0);
    setSaved(false);
    setScoreOpen(false);
    setLessonOpen(false);
    setShareOpen(false);
    setShareNote(null);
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
    if (panel) sheetRef.current?.focus({ preventScroll: true });
  }, [panel]);

  useEffect(() => {
    if (!intentAsk) return;
    setChips([]);
    setIntentNote("");
    sheetRef.current?.focus({ preventScroll: true });
  }, [intentAsk]);

  useEffect(() => {
    if (panel?.mode !== "shoot") return;
    const nextSteps = voice?.steps?.length ? voice.steps : critique?.reshootSteps ?? [];
    const lines = nextSteps.map((item, index) => `${index + 1}. ${item.title}. ${item.detail}`);
    localStorage.setItem("blikra.saved_notes", JSON.stringify({ at: new Date().toISOString(), lines }));
    setSaved(true);
  }, [panel?.mode, critique, voice]);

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
      if (!stage || fit.height === 0) {
        setShift(0);
        return;
      }
      const stageBox = stage.getBoundingClientRect();
      const cover = sheet ?? stage.parentElement?.querySelector(".bn-photo-bar");
      const coverTop = cover ? cover.getBoundingClientRect().top - stageBox.top : stage.clientHeight;
      setCoverTop(coverTop);
      const reserve = cameraCaption(exif) ? 52 : 0;
      if (!panel || !sheet) {
        if (sheet) {
          setShift(photoShift({
            photoTop: fit.top,
            photoHeight: fit.height,
            bandTop: 72,
            bandBottom: coverTop - Math.max(28, reserve + 8),
            anchorY: null,
          }));
          return;
        }
        if (!cover) {
          setShift(0);
          return;
        }
        setShift(photoShift({
          photoTop: fit.top,
          photoHeight: fit.height,
          bandTop: 72,
          bandBottom: coverTop - Math.max(8, reserve),
          anchorY: null,
          align: "top",
        }));
        return;
      }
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
        bandBottom: coverTop - Math.max(28, reserve + 8),
        anchorY: anchor,
      }));
    };
    place();
    const frame = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    const observed = sheetRef.current;
    const observer = new ResizeObserver(place);
    if (observed) observer.observe(observed);
    const bar = stageRef.current?.parentElement?.querySelector(".bn-photo-bar");
    if (bar) observer.observe(bar);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      observer.disconnect();
    };
  }, [panel, notes, fit, exif, intentAsk]);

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

  function undoNote(note: PhotoNote) {
    const profile = loadProfile();
    saveProfile({ ...profile, keptChoices: profile.keptChoices.filter((item) => item !== note.headline) });
    setKept((current) => {
      const next = new Set(current);
      next.delete(note.id);
      return next;
    });
  }

  function stepNote(direction: 1 | -1) {
    if (panel?.mode !== "note") return;
    const next = panel.index + direction;
    if (next < 0) return;
    if (next >= notes.length) setPanel({ mode: "shoot" });
    else openNote(next);
  }

  function onSheetPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, summary, label")) return;
    if (panel?.mode === "shoot" && target.closest(".bn-note-scroll")) return;
    swipe.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onSheetPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!swipe.current) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.hypot(dx, dy) < 48) return;
    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy > 0) closePanel();
      return;
    }
    if (dx < 0) stepNote(1);
    else stepNote(-1);
  }

  function onPhotoClick(event: React.MouseEvent<HTMLDivElement>) {
    if (panel && !asking) {
      closePanel();
      return;
    }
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
  const caption = cameraCaption(exif);
  const captionTop = caption
    ? Math.min(fit.top + shift + fit.height + 4, (coverTop ?? fit.top + fit.height + 4) - 52)
    : 0;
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
            {guide !== "off" && (
              <svg className="bn-guide-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {guide === "thirds" ? (
                  <g>
                    <line x1="33.333" y1="0" x2="33.333" y2="100" vectorEffect="non-scaling-stroke" />
                    <line x1="66.667" y1="0" x2="66.667" y2="100" vectorEffect="non-scaling-stroke" />
                    <line x1="0" y1="33.333" x2="100" y2="33.333" vectorEffect="non-scaling-stroke" />
                    <line x1="0" y1="66.667" x2="100" y2="66.667" vectorEffect="non-scaling-stroke" />
                  </g>
                ) : (
                  <line x1="0" y1={horizonLine(critique?.horizonTiltDeg, critique?.seeing?.horizonY).y1} x2="100" y2={horizonLine(critique?.horizonTiltDeg, critique?.seeing?.horizonY).y2} vectorEffect="non-scaling-stroke" />
                )}
              </svg>
            )}
            {critique && active?.instrument && panel?.mode === "note" && (
              <SeeingLayer critique={critique} instrument={active.instrument} crop={crop} comparing={false} reveal={1} />
            )}
            {panel?.mode === "tool" && critique?.seeing?.lines && critique.seeing.lines.length > 0 && (
              <svg className="bn-leaders" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {critique.seeing.lines.map((line) => (
                  <line key={`${line.x1}-${line.y1}-${line.x2}`} x1={line.x1 * 100} y1={line.y1 * 100} x2={line.x2 * 100} y2={line.y2 * 100} stroke="rgba(255,250,244,0.9)" strokeWidth="0.6" />
                ))}
              </svg>
            )}
            {critique && panel?.mode === "tool" && active?.tool && (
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
                className={`bn-note-dot${note.kind === "improve" ? " is-improve" : ""}${kept.has(note.id) ? " is-kept" : ""}${seen.has(index) ? " is-seen" : ""}`}
                style={{ left: `${(spots[index]?.x ?? note.x) * 100}%`, top: `${(spots[index]?.y ?? note.y) * 100}%` }}
                onClick={(event) => {
                  event.stopPropagation();
                  openNote(index, event.currentTarget);
                }}
              >
                <span className="bn-note-face">{index + 1}</span>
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
        {caption && fit.width > 0 && (
          <button
            type="button"
            className="bn-exif"
            style={{ left: fit.left, top: captionTop, width: fit.width }}
            aria-label={cameraAriaLabel(caption)}
            onClick={(event) => {
              event.stopPropagation();
              openLayer();
              setPanel({ mode: "camera" });
            }}
          >
            {caption}
          </button>
        )}
      </div>

      {intentAsk && (
        <form
          ref={bindSheet}
          className="bn-note-sheet is-list"
          tabIndex={-1}
          role="dialog"
          aria-labelledby="intent-title"
          onSubmit={(event) => {
            event.preventDefault();
            onIntent?.(composeIntent(chips, intentNote));
          }}
        >
          <div className="bn-handle" aria-hidden="true" />
          <h2 id="intent-title" className="bn-serif bn-note-title">{copy.intent.title}</h2>
          <p className="mt-2 text-base leading-relaxed">{copy.intent.help}</p>
          <div className="bn-chips">
            {[copy.intent.mood, copy.intent.moment, copy.intent.portrait, copy.intent.place, copy.intent.testing].map((label) => (
              <button
                key={label}
                type="button"
                className="bn-chip"
                aria-pressed={chips.includes(label)}
                onClick={() => setChips((current) => (current.includes(label) ? current.filter((item) => item !== label) : [...current, label]))}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-base" htmlFor="intent-note">{copy.intent.note}</label>
          <input
            id="intent-note"
            className="bn-field"
            maxLength={160}
            value={intentNote}
            onChange={(event) => setIntentNote(event.target.value)}
          />
          <button type="button" className="bn-quiet mt-2" onClick={() => onIntent?.(null)}>{copy.intent.skip}</button>
          <button type="submit" className="bn-btn bn-btn-primary mt-2">{copy.intent.look}</button>
        </form>
      )}

      {!panel && !intentAsk && (
        <div className="bn-photo-bar">
          {!looking && !failed && critique && (
            <div className="bn-guides mb-2" role="group" aria-label={copy.guides.label}>
              {(["off", "thirds", "horizon"] as const).map((mode) => (
                <button key={mode} type="button" aria-pressed={guide === mode} onClick={() => setGuide(mode)}>
                  {copy.guides[mode]}
                </button>
              ))}
              {guide === "horizon" && horizonLine(critique.horizonTiltDeg, critique.seeing?.horizonY).label && (
                <span className="bn-guide-label">{horizonLine(critique.horizonTiltDeg, critique.seeing?.horizonY).label}</span>
              )}
            </div>
          )}
          <p className="text-base leading-snug">
            {failed
              ? (notice || copy.failed.title)
              : looking
                ? copy.looking
                : seenCount === 0
                  ? photoSummary({ sample: Boolean(sampleId), preview: Boolean(critique?.preview), genre: critique?.detectedGenre, count: notes.length })
                  : notesSeen(seenCount, notes.length)}
          </p>
          {!sampleId && aim ? <p className="text-base leading-snug">{goingFor(aim)}</p> : null}
          {!looking && (
          <div className="mt-2 flex flex-col gap-2">
            {failed ? (
              <>
                <button type="button" className="bn-btn bn-btn-primary" onClick={onTryAgain}>{copy.failed.retry}</button>
                <button type="button" className="bn-btn bn-btn-tonal" onClick={onRetry}>{copy.failed.sample}</button>
              </>
            ) : notes.length > 0 ? (
              <>
                <button type="button" className="bn-btn bn-btn-tonal" onClick={() => { openLayer(); setPanel({ mode: "list" }); }}>{copy.guide.list}</button>
                <button type="button" className="bn-btn bn-btn-primary" onClick={() => openNote(0)}>{copy.guide.startWith}</button>
              </>
            ) : null}
          </div>
          )}
        </div>
      )}

      {panel && (
        <div
          ref={bindSheet}
          className={`bn-note-sheet${panel.mode === "list" ? " is-list" : ""}${panel.mode === "shoot" ? " is-shoot" : ""}`}
          tabIndex={-1}
          role="dialog"
          aria-labelledby="note-title"
          onPointerDown={onSheetPointerDown}
          onPointerUp={onSheetPointerUp}
        >
          <div className="bn-handle" aria-hidden="true" />
          <FrameMark className="bn-mark bn-mark-corner" />
          {critique?.preview && <p className="bn-kicker">{copy.demo.preview}</p>}
          {panel.mode === "note" && active && (
            <>
              <p className="bn-kicker">{noteKindLabel(active.kind)} · {panel.index + 1} of {notes.length}</p>
              <h2 id="note-title" className="bn-serif bn-note-title">{active.headline}</h2>
              <p className="bn-note-body text-base leading-relaxed">{active.body}</p>
              {active.kind === "improve" && (
                <div className="mt-1 flex flex-col items-start">
                  {active.tool && (
                    <button type="button" className="bn-quiet" onClick={() => setPanel({ mode: "tool", index: panel.index })}>{copy.guide.showMe}</button>
                  )}
                  {kept.has(active.id) ? (
                    <button type="button" className="bn-quiet" onClick={() => undoNote(active)}>{copy.guide.marked} · {copy.guide.undo}</button>
                  ) : (
                    <button type="button" className="bn-quiet" onClick={() => keepNote(active)}>{copy.guide.onPurpose}</button>
                  )}
                </div>
              )}
              <button
                type="button"
                className="bn-btn bn-btn-primary mt-auto"
                onClick={() => (panel.index === notes.length - 1 ? setPanel({ mode: "shoot" }) : openNote(panel.index + 1))}
              >
                {panel.index === notes.length - 1 ? copy.guide.nextTime : copy.guide.nextNote}
              </button>
            </>
          )}
          {panel.mode === "tool" && active && (
            <>
              <p className="bn-kicker">{copy.guide.showMe} · {panel.index + 1} of {notes.length}</p>
              <h2 id="note-title" className="bn-serif bn-note-title">{active.headline}</h2>
              <div className="mt-2 flex flex-col items-center gap-2">
                {active.tool === "crop" && (
                  <>
                    <CropPad crop={crop} setCrop={setCrop} />
                    <button type="button" className="bn-quiet" onClick={() => critique?.cropSuggestion && setCrop(critique.cropSuggestion)}>{copy.tools.reset}</button>
                  </>
                )}
                {active.tool && active.tool !== "crop" && <p className="self-stretch text-base leading-relaxed">{active.body}</p>}
              </div>
              <button type="button" className="bn-btn bn-btn-primary mt-auto" onClick={() => setPanel({ mode: "note", index: panel.index })}>{copy.guide.done}</button>
            </>
          )}
          {panel.mode === "shoot" && (
            <>
              <h2 id="note-title" className="bn-serif bn-note-title">{copy.guide.nextFrame}</h2>
              <div className="bn-seg" role="group" aria-label={copy.guide.nextFrame}>
                {lessonFrom(critique) && (
                  <button type="button" aria-pressed={lessonOpen} onClick={() => setLessonOpen((open) => !open)}>
                    {lessonOpen ? copy.score.lessonHide : copy.score.lesson}
                  </button>
                )}
                <button type="button" aria-pressed={scoreOpen} onClick={() => setScoreOpen((open) => !open)}>
                  {scoreOpen ? copy.score.hide : copy.score.see}
                </button>
              </div>
              <div className="bn-scroll-wrap">
                <div ref={scrollRef} className="bn-note-scroll">
                  {lessonOpen && lessonFrom(critique) && (
                    <div className="mb-3">
                      <p className="text-base leading-relaxed">{lessonFrom(critique)?.lesson}</p>
                      <p className="mt-2 text-base leading-relaxed">{copy.score.drill}: {lessonFrom(critique)?.drill}</p>
                      {onOpenLessons && (
                        <button type="button" className="bn-quiet mt-2" onClick={onOpenLessons}>{copy.lessons.menu}</button>
                      )}
                    </div>
                  )}
                  {scoreOpen && critique && (
                    <div className="bn-score">
                      <p className="text-base">{copy.score.overall} {critique.overallScore}</p>
                      {([
                        [copy.score.framing, critique.scores.framing],
                        [copy.score.composition, critique.scores.composition],
                        [copy.score.light, critique.scores.lighting],
                        [copy.score.exposure, critique.scores.exposure],
                      ] as const).map(([label, value]) => (
                        <div key={label} className="bn-score-row">
                          <span>{label}</span>
                          <span className="bn-score-track" aria-hidden="true">
                            <span className="bn-score-fill" style={{ display: "block", width: `${Math.max(0, Math.min(100, value))}%` }} />
                          </span>
                          <span>{value}</span>
                        </div>
                      ))}
                      <p className="text-base">{copy.beats.scoreLead}</p>
                      {critique.preview && <p className="text-base">{copy.demo.score}</p>}
                    </div>
                  )}
                  {notes.some((note) => note.pattern) && loadSettings().keepCenterHabit && (
                    <p className="mb-3 text-base leading-relaxed">{copy.beats.habit}</p>
                  )}
                  <ol className="flex flex-col gap-3">
                    {(voice?.steps?.length ? voice.steps : critique?.reshootSteps ?? []).map((item, index) => (
                      <li key={item.title} className="text-base leading-relaxed">
                        <span className="block">{index + 1}. {item.title}</span>
                        <span className="mt-1 block">{item.detail}</span>
                      </li>
                    ))}
                  </ol>
                  {comparedTo && critique && (
                    <p className="mt-3 text-base leading-relaxed">{reshootCompare(comparedTo.overallScore, critique.overallScore, comparedTo.topFix)}</p>
                  )}
                </div>
                {moreBelow && <div className="bn-scroll-fade" aria-hidden="true" />}
              </div>
              <div className="bn-shoot-bar">
                <div className="mb-2 flex flex-col items-start gap-2">
                  <button type="button" className="bn-quiet" aria-expanded={shareOpen} onClick={() => setShareOpen((open) => !open)}>{copy.guide.shareMenu}</button>
                  {shareOpen && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="bn-btn bn-btn-tonal"
                        onClick={() => {
                          const text = notesShareText(aim ?? null, notes, voice?.steps?.length ? voice.steps : critique?.reshootSteps ?? []);
                          void shareText(text).then((result) => {
                            if (result === "cancel") return;
                            setShareNote(result === "shared" ? copy.guide.shared : copy.guide.savedFile);
                          });
                        }}
                      >
                        {copy.guide.share}
                      </button>
                      <button
                        type="button"
                        className="bn-btn bn-btn-tonal"
                        onClick={() => {
                          void shareCard(photo, aim ?? null, notes)
                            .then((result) => {
                              if (result === "cancel") return;
                              setShareNote(result === "shared" ? copy.guide.shared : copy.guide.savedFile);
                            })
                            .catch(() => setShareNote(copy.guide.savedFile));
                        }}
                      >
                        {copy.guide.shareCard}
                      </button>
                    </div>
                  )}
                  {shareNote && <p className="text-base">{shareNote}</p>}
                  {saved && <p className="text-base">{copy.guide.saved}</p>}
                </div>
                <button type="button" className="bn-btn bn-btn-primary" onClick={() => onReshoot?.()}>
                  {copy.score.again}
                </button>
              </div>
            </>
          )}
          {panel.mode === "list" && (
            <>
              <h2 id="note-title" className="sr-only">{copy.guide.listTitle}</h2>
              {sampleId && <p className="mb-2 text-base leading-snug">{copy.sample.note}</p>}
              {!sampleId && aim ? <p className="mb-2 text-base leading-snug">{goingFor(aim)}</p> : null}
              <ul className="bn-note-cards">
                {notes.map((note, index) => (
                  <li key={note.id}>
                    <button type="button" className="bn-note-card" onClick={() => openNote(index)}>
                      <span className={`bn-note-badge${note.kind === "improve" ? " is-improve" : ""}`}>
                        <span className="sr-only">Note </span>
                        {index + 1}
                      </span>
                      <span className="bn-note-card-copy">
                        <span className="bn-note-card-title">{note.headline}</span>
                        <span className="bn-note-tag">{note.kind === "works" ? copy.guide.worksTag : copy.guide.fixTag}</span>
                      </span>
                      <svg className="bn-chevron" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M7 4 L13 10 L7 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
              {notes.length > 0 && (
                <div className="bn-list-bar">
                  <button type="button" className="bn-btn bn-btn-primary" onClick={() => openNote(0)}>
                    {copy.guide.startWith}
                  </button>
                </div>
              )}
            </>
          )}
          {panel.mode === "camera" && exif && (
            <>
              <h2 id="note-title" className="bn-serif bn-note-title">{copy.camera}</h2>
              <ul className="mt-3 flex flex-col gap-3">
                {cameraExplain(exif, sampleId).map((line) => (
                  <li key={line} className="text-base leading-relaxed">{line}</li>
                ))}
              </ul>
              {compareLine && <p className="mt-3 text-base leading-relaxed">{compareLine}</p>}
              <button type="button" className="bn-btn bn-btn-primary mt-auto" onClick={closePanel}>{copy.guide.done}</button>
            </>
          )}
          {panel.mode === "ask" && (
            <>
              <h2 id="note-title" className="bn-serif bn-note-title">{copy.guide.askTitle}</h2>
              <p className="mt-2 text-base leading-relaxed">{panel.text}</p>
            </>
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
