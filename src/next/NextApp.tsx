import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Critique, ExperienceLevel, InstrumentId, Region } from "../critique/types";
import { EMPTY_PROFILE } from "../critique/types";
import { requestCritique } from "../app/api";
import { prepareImage } from "../app/prepare-image";
import { readPhotoFacts } from "../app/read-exif";
import { useSpeechInput } from "../app/speech";
import { copy, sampleVoice } from "../copy/strings";
import { SplashScreen } from "../app/components/blikra/SplashScreen";
import { clearHistory, deleteCritiques, loadHistory, saveCritique, type StoredCritique } from "../storage/history";
import { loadProfile, saveProfile, setExperienceLevel } from "../storage/profile";
import { loadSettings, saveSettings, type AppSettings } from "../storage/settings";
import { localDateString } from "../storage/streak";
import { paletteFromImage, type Palette } from "./palette";
import { SAMPLES, sampleById, type SamplePhoto } from "./samples";
import {
  beatFor,
  describeSeeing,
  instrumentCaption,
  instrumentsFor,
  nextAction,
  noteForTap,
  patternFromHistory,
  sampleMemory,
  type Beat,
} from "./script";
import { SittingView } from "./SittingView";
import { SeeingLayer } from "./SeeingLayer";
import "./next.css";

const FALLBACK: Palette = {
  bg: "rgb(16, 14, 12)",
  accent: "rgb(232, 206, 170)",
  ink: "rgb(255, 250, 244)",
  wash: "rgba(16, 14, 12, 0.92)",
};

type Phase = "splash" | "invite" | "looking" | "talk";
type SheetName = "samples" | "history" | "profile" | "settings" | "notes" | null;

function buzz() {
  navigator.vibrate?.(12);
}

function splitSentence(text: string): { headline: string; body: string } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return { headline: "", body: "" };
  const parts = clean.split(/(?<=[.!?])\s/);
  const first = parts[0] ?? clean;
  const words = first.split(" ");
  if (words.length <= 10) return { headline: first, body: parts.slice(1).join(" ") };
  return {
    headline: words.slice(0, 10).join(" "),
    body: [words.slice(10).join(" "), ...parts.slice(1)].filter(Boolean).join(" "),
  };
}

function interpret(text: string): string | null {
  const value = text.toLowerCase();
  if (/\bwhy\b/.test(value)) return "why";
  if (/show/.test(value)) return "show";
  if (/again|reshoot|lower|next time/.test(value)) return "reshoot";
  if (/work/.test(value)) return "working";
  if (/score|number/.test(value)) return "score";
  if (/before|habit|other photo/.test(value)) return "memory";
  return null;
}

export function NextApp() {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const depth = useRef(0);
  const [frame, setFrame] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [phase, setPhase] = useState<Phase>("splash");
  const [sheet, setSheet] = useState<SheetName>(null);
  const [demo, setDemo] = useState(false);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [critique, setCritique] = useState<Critique | null>(null);
  const [beatId, setBeatId] = useState("opening");
  const [step, setStep] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [palette, setPalette] = useState<Palette>(FALLBACK);
  const [history, setHistory] = useState<StoredCritique[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [profileNotes, setProfileNotes] = useState(() => loadProfile());
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [instrument, setInstrument] = useState<InstrumentId>("attention");
  const [reveal, setReveal] = useState(0);
  const [comparing, setComparing] = useState(false);
  const [holding, setHolding] = useState(false);
  const [whatIf, setWhatIf] = useState<"tighter" | "lift" | null>(null);
  const [crop, setCrop] = useState<Region>({ x: 0.08, y: 0.18, width: 0.84, height: 0.68 });
  const [tapNote, setTapNote] = useState<string | null>(null);
  const [askMode, setAskMode] = useState(false);
  const [disagreed, setDisagreed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const noteOpen = useRef(false);
  const [noteClose, setNoteClose] = useState(0);
  const sharePlace = useRef(settings.sharePlace);

  const speech = useSpeechInput((transcript) => {
    setDraft((current) => (current ? `${current.trim()} ${transcript}` : transcript));
  });

  const sample = sampleId ? sampleById(sampleId) ?? null : null;
  const showCompare = comparing || holding;

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,460;9..144,560&family=Outfit:wght@400;500&display=swap";
    document.head.appendChild(link);
    return () => link.remove();
  }, []);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setPhase("invite"), reduce ? 200 : 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onPop = () => {
      depth.current = Math.max(0, depth.current - 1);
      setSheet((current) => {
        if (current) return null;
        if (noteOpen.current) {
          noteOpen.current = false;
          setNoteClose((count) => count + 1);
          return null;
        }
        setPhase("invite");
        setPhoto(null);
        setCritique(null);
        setDemo(false);
        setSampleId(null);
        return null;
      });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function pushLayer() {
    window.history.pushState({ blikra: depth.current + 1 }, "");
    depth.current += 1;
  }

  function requestBack() {
    if (depth.current > 0) window.history.back();
  }

  function openSheet(name: Exclude<SheetName, null>) {
    buzz();
    if (name === "samples") void seedSamples();
    if (name === "history" || name === "profile") void refreshHistory();
    setConfirmDelete(false);
    setSavedNote(null);
    pushLayer();
    setSheet(name);
  }

  useEffect(() => {
    if (!sheet || !dialogRef.current) return;
    const close = dialogRef.current.querySelector<HTMLElement>("[data-close='true']");
    close?.focus();
  }, [sheet]);

  useEffect(() => {
    if (!photo) return;
    let cancel = false;
    paletteFromImage(photo).then((next) => {
      if (!cancel) setPalette(next);
    });
    return () => {
      cancel = true;
    };
  }, [photo]);

  useEffect(() => {
    if (!photo) return;
    const image = new Image();
    let dead = false;
    const natural = { w: 1, h: 1 };
    const place = () => {
      const el = frameRef.current;
      if (!el || dead) return;
      const cw = el.clientWidth || window.innerWidth;
      const ch = el.clientHeight || window.innerHeight;
      const scale = Math.min(cw / natural.w, ch / natural.h);
      const width = natural.w * scale;
      const height = natural.h * scale;
      setFrame({ left: (cw - width) / 2, top: (ch - height) / 2, width, height });
    };
    image.onload = () => {
      natural.w = image.naturalWidth || 1;
      natural.h = image.naturalHeight || 1;
      place();
    };
    image.src = photo;
    window.addEventListener("resize", place);
    return () => {
      dead = true;
      window.removeEventListener("resize", place);
    };
  }, [photo]);

  const memory = useMemo(() => {
    if (demo && sample?.centered && settings.keepCenterHabit) return sampleMemory(true);
    const real = history.filter((item) => !item.sample);
    const centered = real.filter((item) => {
      const region = item.result.improve[0]?.region;
      if (!region) return false;
      const mid = region.x + region.width / 2;
      return mid > 0.32 && mid < 0.68;
    }).length;
    return patternFromHistory(centered, real.length);
  }, [demo, sample, settings.keepCenterHabit, history]);

  const beat: Beat | null = useMemo(() => {
    if (!critique || phase !== "talk") return null;
    return beatFor(critique, beatId, step, said, memory);
  }, [critique, phase, beatId, step, said, memory]);

  const voice = sample ? sampleVoice[sample.id] : undefined;
  const liveCaption = critique ? instrumentCaption(critique, instrument, disagreed) : null;
  const beatText = beat && beat.id !== "opening" && beat.id !== "lead" ? beat.text : null;
  const voiceView = voice?.views[instrument];
  const split = tapNote
    ? splitSentence(tapNote)
    : beatText
      ? splitSentence(beatText)
      : voiceView
        ? voiceView
        : voice
          ? { headline: voice.headline, body: voice.body }
          : splitSentence(liveCaption?.text ?? "");
  const failed = phase === "talk" && !critique;
  const headline = failed ? copy.failed.title : phase === "looking" ? copy.looking : split.headline;
  const body = failed ? (notice ?? "") : phase === "looking" ? "" : split.body;
  const caption = [headline, body].filter(Boolean).join(" ");
  const liveText = phase === "looking" ? copy.looking : caption;
  const seeingText = describeSeeing(sample, instrument);
  const firstInstrument = critique ? instrumentsFor(critique)[0] : null;
  const showHabit = Boolean(
    settings.keepCenterHabit &&
    sample?.centered &&
    critique &&
    instrument === firstInstrument &&
    (beatId === "opening" || beatId === "lead") &&
    !tapNote &&
    !beatText,
  );

  useEffect(() => {
    if (!critique || phase !== "talk") return;
    const list = instrumentsFor(critique);
    setInstrument(list[0] ?? "attention");
    setCrop(critique.cropSuggestion ?? { x: 0.08, y: 0.18, width: 0.84, height: 0.68 });
    setReveal(0);
    setTapNote(null);
    setAskMode(false);
    setComparing(false);
    setWhatIf(null);
    setDisagreed(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setReveal(2);
      return;
    }
    const deeper = window.setTimeout(() => setReveal(1), 900);
    const action = window.setTimeout(() => setReveal(2), 1600);
    return () => {
      window.clearTimeout(deeper);
      window.clearTimeout(action);
    };
  }, [critique, phase]);

  useEffect(() => {
    if (!settings.readAloud || phase !== "talk" || !caption) return;
    window.speechSynthesis?.cancel();
    const utterance = new SpeechSynthesisUtterance(caption);
    utterance.rate = 0.96;
    window.speechSynthesis?.speak(utterance);
    return () => window.speechSynthesis?.cancel();
  }, [settings.readAloud, caption, phase]);

  async function refreshHistory() {
    try {
      setHistory(await loadHistory());
    } catch {
      setHistory([]);
    }
  }

  async function seedSamples() {
    const existing = await loadHistory().catch(() => [] as StoredCritique[]);
    const have = new Set(existing.filter((item) => item.sample).map((item) => item.id));
    const days = ["2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];
    for (const [index, item] of SAMPLES.entries()) {
      const id = `sample-${item.id}`;
      if (have.has(id)) continue;
      await saveCritique({
        id,
        createdAt: `${days[index]}T12:00:00.000Z`,
        localDate: days[index],
        imageDataUrl: item.image,
        exif: item.exif,
        capturedAt: item.capturedAt,
        experienceLevel: "beginner",
        intent: null,
        result: item.critique,
        sample: true,
        sampleLabel: item.label,
      });
    }
    await refreshHistory();
  }

  function go(to: string) {
    buzz();
    setTapNote(null);
    setStep((current) => {
      if (beatId === "reshoot" && to === "reshoot") return current + 1;
      if (to === "reshoot") return 0;
      return current;
    });
    setBeatId(to);
  }

  function showSample(item: SamplePhoto) {
    setDemo(true);
    setSampleId(item.id);
    setNotice(null);
    setSaid(null);
    setStep(0);
    setBeatId("opening");
    setPhoto(item.image);
    setCritique(null);
    setPhase("looking");
    window.setTimeout(() => {
      setCritique(item.critique);
      setPhase("talk");
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 1800);
  }

  function beginSample(item: SamplePhoto) {
    buzz();
    void seedSamples();
    if (phase === "invite") pushLayer();
    if (sheet) requestBack();
    showSample(item);
  }

  async function beginFile(file: File) {
    buzz();
    if (phase === "invite") pushLayer();
    setDemo(false);
    setSampleId(null);
    setNotice(null);
    setSaid(null);
    setStep(0);
    setBeatId("opening");
    setPhoto(URL.createObjectURL(file));
    setCritique(null);
    setPhase("looking");
    const profile = loadProfile();
    await refreshHistory();
    try {
      const facts = await readPhotoFacts(file);
      const image = await prepareImage(file);
      setPhoto(image.dataUrl);
      const level: ExperienceLevel = profile.experienceLevel;
      const result = await requestCritique(
        {
          imageBase64: image.base64,
          mimeType: image.mimeType,
          experienceLevel: level,
          genreHint: null,
          exif: facts.exif,
          gps: sharePlace.current ? facts.gps : null,
          capturedAt: facts.capturedAt,
          intent: null,
          profile: { ...EMPTY_PROFILE, ...profile, experienceLevel: level },
        },
        undefined,
      );
      const record: StoredCritique = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        localDate: localDateString(),
        imageDataUrl: image.dataUrl,
        exif: facts.exif,
        capturedAt: facts.capturedAt,
        experienceLevel: level,
        intent: null,
        result,
      };
      await saveCritique(record);
      await refreshHistory();
      setCritique(result);
      setPhase("talk");
      if (facts.gps && !sharePlace.current) setBeatId("place-ask");
    } catch {
      setNotice(copy.failed.title);
      setPhase("talk");
      setCritique(null);
    }
  }

  function onDraftSubmit() {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    const route = interpret(text);
    if (route) {
      go(route);
      return;
    }
    setSaid(text);
    setBeatId("intent");
  }

  function onPrimary() {
    if (!critique) return;
    buzz();
    if (beat && beat.id !== "opening" && beat.id !== "lead" && beat.suggestions[0]) {
      const next = beat.suggestions[0];
      if (next.to === "notes") openSheet("notes");
      else go(next.to);
      return;
    }
    const action = nextAction(critique, instrument);
    if (action.instrument === "notes") openSheet("notes");
    else {
      setInstrument(action.instrument);
      setTapNote(null);
      setReveal(2);
    }
  }

  function updateSettings(next: AppSettings) {
    setSettings(next);
    saveSettings(next);
    sharePlace.current = next.sharePlace;
  }

  async function clearSamples() {
    const ids = history.filter((item) => item.sample).map((item) => item.id);
    await deleteCritiques(ids);
    await refreshHistory();
    setSavedNote(copy.sample.cleared);
  }

  async function deleteAll() {
    await clearHistory();
    localStorage.removeItem("blikra.profile");
    localStorage.removeItem("blikra.settings");
    localStorage.removeItem("blikra.gemini_api_key");
    setHistory([]);
    setProfileNotes(loadProfile());
    const fresh = loadSettings();
    setSettings(fresh);
    sharePlace.current = fresh.sharePlace;
    setConfirmDelete(false);
    setPhoto(null);
    setCritique(null);
    setDemo(false);
    setSampleId(null);
    setPhase("invite");
    requestBack();
  }

  function openStored(item: StoredCritique) {
    const match = SAMPLES.find((samplePhoto) => item.id === `sample-${samplePhoto.id}`);
    requestBack();
    if (match) {
      showSample(match);
      return;
    }
    setDemo(false);
    setSampleId(null);
    setPhoto(item.imageDataUrl);
    setCritique(item.result);
    setBeatId("opening");
    setStep(0);
    setPhase("talk");
  }

  const primaryLabel = !critique
    ? copy.failed.sample
    : beat && beat.id !== "opening" && beat.id !== "lead"
      ? beat.suggestions[0]?.label ?? copy.actions.notes
      : nextAction(critique, instrument).label;

  const spots = sample?.spots ?? [];

  return (
    <div
      className="blikra-next relative min-h-[100dvh] w-full"
      style={{ color: palette.ink, ["--bn-ink" as string]: palette.ink, ["--bn-bg" as string]: palette.bg, ["--bn-accent" as string]: palette.accent }}
      ref={frameRef}
    >
      <header
        className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between px-3"
        style={{ paddingTop: "max(0.4rem, env(safe-area-inset-top))" }}
      >
        <a className="sr-only" href="#photo">{copy.skipLink}</a>
        {phase !== "splash" && (
          <>
            {phase === "invite" ? (
              <span className="inline-block h-12 w-12" />
            ) : (
              <button
                type="button"
                className="bn-icon"
                aria-label={copy.more.newPhoto}
                onClick={() => {
                  buzz();
                  setMenuOpen(false);
                  if (depth.current > 0) requestBack();
                  else {
                    setPhase("invite");
                    setPhoto(null);
                    setCritique(null);
                    setDemo(false);
                    setSampleId(null);
                  }
                }}
              >
                <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                  <path d="M13 4 L6 11 L13 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                className="bn-icon"
                aria-label={copy.more.label}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  buzz();
                  setMenuOpen((open) => !open);
                }}
              >
                <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                  <circle cx="5" cy="11" r="1.4" fill="currentColor" />
                  <circle cx="11" cy="11" r="1.4" fill="currentColor" />
                  <circle cx="17" cy="11" r="1.4" fill="currentColor" />
                </svg>
              </button>
              {menuOpen && (
                <div className="bn-menu" role="menu" aria-label={copy.more.label}>
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); openSheet("history"); }}>{copy.landing.photos}</button>
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); openSheet("profile"); }}>{copy.profile.open}</button>
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); openSheet("settings"); }}>{copy.landing.settings}</button>
                </div>
              )}
            </div>
          </>
        )}
      </header>

      <main id="photo" tabIndex={-1} className="absolute inset-0 outline-none">
      <div className="sr-only" aria-live="polite" aria-atomic="true">{phase === "splash" ? copy.splash.status : liveText}</div>

      {phase === "splash" && (
        <div className="relative z-30">
          <SplashScreen />
          <button type="button" className="bn-btn bn-btn-tonal absolute left-4 right-4" style={{ bottom: "max(1.5rem, env(safe-area-inset-bottom))" }} onClick={() => setPhase("invite")}>
            {copy.splash.skip}
          </button>
        </div>
      )}

      {phase === "invite" && (
        <div className="relative z-10 flex min-h-[100dvh] flex-col justify-end px-5" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
          <h1 className="bn-serif max-w-[16rem] text-[2.35rem] leading-[1.15]">{copy.landing.title}</h1>
          <div className="mt-8 flex flex-col gap-2">
            <button type="button" className="bn-btn bn-btn-primary" onClick={() => fileRef.current?.click()}>{copy.landing.choose}</button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="bn-btn bn-btn-tonal" onClick={() => cameraRef.current?.click()}>{copy.landing.take}</button>
              <button type="button" className="bn-btn bn-btn-tonal" id="try-sample" onClick={() => openSheet("samples")}>{copy.landing.sample}</button>
            </div>
          </div>
        </div>
      )}

      {photo && phase !== "splash" && phase !== "invite" && (
        <SittingView
          photo={photo}
          alt={sample?.alt ?? copy.landing.yourPhoto}
          critique={critique}
          voice={voice}
          looking={phase === "looking"}
          failed={failed}
          notice={notice}
          sampleId={sample?.id}
          noteClose={noteClose}
          onNoteActive={(open) => {
            noteOpen.current = open;
          }}
          pushLayer={pushLayer}
          requestBack={requestBack}
          onRetry={() => openSheet("samples")}
        />
      )}

      <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label={copy.landing.choose} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void beginFile(file);
      }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" aria-label={copy.landing.take} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void beginFile(file);
      }} />
      </main>

      {sheet && (
        <div className="absolute inset-0 z-40 flex items-end" style={{ background: "rgba(0,0,0,0.45)" }} onKeyDown={(event) => {
          if (event.key === "Escape") requestBack();
          if (event.key !== "Tab" || !dialogRef.current) return;
          const items = [...dialogRef.current.querySelectorAll<HTMLElement>("button, input, textarea, a")].filter((item) => !item.hasAttribute("disabled"));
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
          <button type="button" className="absolute inset-0" aria-label={copy.close} tabIndex={-1} onClick={requestBack} />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            className="bn-sheet relative z-10 w-full"
          >
            <div className="bn-handle" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="sheet-title" className="bn-serif text-[1.6rem] leading-tight">
                {sheet === "samples" && copy.sample.pickerTitle}
                {sheet === "history" && copy.history.title}
                {sheet === "profile" && copy.profile.title}
                {sheet === "settings" && copy.settings.title}
                {sheet === "notes" && copy.notes.title}
              </h2>
              <button type="button" className="bn-btn bn-btn-tonal" data-close="true" onClick={requestBack}>{copy.close}</button>
            </div>

            {sheet === "samples" && (
              <>
                <p className="mb-4 text-base leading-relaxed">{copy.sample.pickerHelp}</p>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLES.map((item) => (
                    <button key={item.id} type="button" className="bn-btn bn-btn-tonal flex h-auto flex-col items-stretch gap-2 p-2 text-left" onClick={() => beginSample(item)}>
                      <img src={item.image} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                      <span className="px-1 text-base">{item.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {sheet === "history" && (
              <>
                {history.length === 0 && <p className="text-base leading-relaxed">{copy.history.empty}</p>}
                <ul className="flex flex-col gap-2">
                  {history.map((item) => (
                    <li key={item.id}>
                      <button type="button" className="bn-btn bn-btn-tonal flex h-auto w-full items-center gap-3 p-2 text-left" onClick={() => openStored(item)}>
                        {item.imageDataUrl && <img src={item.imageDataUrl} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
                        <span>
                          <span className="block text-base">{item.sampleLabel || item.localDate}</span>
                          {item.sample && <span className="block text-base" style={{ color: palette.accent }}>{copy.sample.badge}</span>}
                          <span className="block text-base leading-snug">{sampleVoice[item.id.replace(/^sample-/, "")]?.line ?? splitSentence(item.result.topFix).headline}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {history.some((item) => item.sample) && (
                  <button type="button" className="bn-btn bn-btn-tonal mt-4" onClick={() => void clearSamples()}>{copy.sample.clear}</button>
                )}
                {savedNote && <p className="mt-3 text-base">{savedNote}</p>}
              </>
            )}

            {sheet === "profile" && (
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveProfile(profileNotes);
                  setSavedNote(copy.profile.saved);
                }}
              >
                <p className="text-base leading-relaxed">{copy.profile.strength}</p>
                {profileNotes.keptChoices.length > 0 && (
                  <p className="text-base leading-relaxed">{profileNotes.keptChoices.join(" ")}</p>
                )}
                {history.some((item) => item.sample && item.id === "sample-01") && settings.keepCenterHabit && (
                  <p className="text-base leading-relaxed">{copy.beats.habit}</p>
                )}
                {!history.some((item) => item.sample) && history.filter((item) => !item.sample).length < 3 && (
                  <p className="text-base leading-relaxed">{copy.profile.empty}</p>
                )}
                <label className="flex min-h-12 items-start gap-3 text-base leading-relaxed">
                  <input
                    type="checkbox"
                    className="mt-1 h-6 w-6"
                    checked={settings.keepCenterHabit}
                    onChange={(event) => updateSettings({ ...settings, keepCenterHabit: event.target.checked })}
                  />
                  <span>
                    <span className="block">{copy.profile.habitLabel}</span>
                    <span className="block">{settings.keepCenterHabit ? copy.profile.habitOn : copy.profile.habitOff}</span>
                  </span>
                </label>
                <label className="block text-base">
                  {copy.profile.loves}
                  <textarea className="mt-1 min-h-24 w-full rounded-xl bg-white/5 p-3 text-base" style={{ color: palette.ink }} value={profileNotes.lovesNote} onChange={(event) => setProfileNotes({ ...profileNotes, lovesNote: event.target.value })} />
                </label>
                <label className="block text-base">
                  {copy.profile.practice}
                  <textarea className="mt-1 min-h-24 w-full rounded-xl bg-white/5 p-3 text-base" style={{ color: palette.ink }} value={profileNotes.improveNote} onChange={(event) => setProfileNotes({ ...profileNotes, improveNote: event.target.value })} />
                </label>
                <button type="submit" className="bn-btn bn-btn-primary">{copy.profile.save}</button>
                {savedNote && <p className="text-base">{savedNote}</p>}
              </form>
            )}

            {sheet === "settings" && !confirmDelete && (
              <div className="flex flex-col gap-4">
                <label className="flex min-h-12 items-start gap-3 text-base leading-relaxed">
                  <input type="checkbox" className="mt-1 h-6 w-6" checked={settings.readAloud} onChange={(event) => updateSettings({ ...settings, readAloud: event.target.checked })} />
                  <span>
                    <span className="block">{copy.settings.read}</span>
                    <span className="block">{copy.settings.readHelp}</span>
                  </span>
                </label>
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-base">{copy.settings.level}</legend>
                  <p className="text-base leading-relaxed">{copy.settings.levelHelp}</p>
                  {([
                    ["beginner", copy.settings.simple],
                    ["intermediate", copy.settings.detail],
                    ["advanced", copy.settings.full],
                  ] as const).map(([level, label]) => (
                    <label key={level} className="bn-choice">
                      <input
                        type="radio"
                        name="word-level"
                        value={level}
                        checked={profileNotes.experienceLevel === level}
                        onChange={() => setProfileNotes(setExperienceLevel(level))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <label className="flex min-h-12 items-start gap-3 text-base leading-relaxed">
                  <input type="checkbox" className="mt-1 h-6 w-6" checked={settings.sharePlace} onChange={(event) => updateSettings({ ...settings, sharePlace: event.target.checked })} />
                  <span>
                    <span className="block">{copy.settings.place}</span>
                    <span className="block">{copy.settings.placeHelp}</span>
                  </span>
                </label>
                {history.some((item) => item.sample) && (
                  <button type="button" className="bn-btn bn-btn-tonal" onClick={() => void clearSamples()}>{copy.settings.samples}</button>
                )}
                <p className="text-base leading-relaxed">{copy.settings.deleteHelp}</p>
                <button type="button" className="bn-btn bn-btn-danger-text" onClick={() => setConfirmDelete(true)}>{copy.settings.delete}</button>
                {savedNote && <p className="text-base">{savedNote}</p>}
              </div>
            )}

            {sheet === "settings" && confirmDelete && (
              <div className="flex flex-col gap-3">
                <p className="text-base leading-relaxed">{copy.settings.deleteHelp}</p>
                <button type="button" className="bn-btn bn-btn-danger" onClick={() => void deleteAll()}>{copy.settings.deleteConfirm}</button>
                <button type="button" className="bn-btn bn-btn-tonal" onClick={() => setConfirmDelete(false)}>{copy.cancel}</button>
              </div>
            )}

            {sheet === "notes" && critique && (
              <>
                <p className="mb-4 text-base leading-relaxed">{copy.notes.help}</p>
                <ol className="flex flex-col gap-4">
                  {(voice?.steps ?? critique.reshootSteps).map((item, index) => (
                    <li key={item.title} className="text-base leading-relaxed">
                      <span className="bn-serif block text-[1.25rem]">{index + 1}. {item.title}</span>
                      <span className="mt-1 block">{item.detail}</span>
                    </li>
                  ))}
                </ol>
                {voice?.camera && (
                  <details className="mt-5">
                    <summary className="bn-btn bn-btn-tonal cursor-pointer">{copy.camera}</summary>
                    <p className="mt-3 text-base leading-relaxed">{voice.camera}</p>
                  </details>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
