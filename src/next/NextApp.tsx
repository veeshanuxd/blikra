import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Critique, ExifFacts, ExperienceLevel, GpsFacts, InstrumentId, Region } from "../critique/types";
import { EMPTY_PROFILE } from "../critique/types";
import { prepareImage } from "../app/prepare-image";
import { readPhotoFacts } from "../app/read-exif";
import { useSpeechInput } from "../app/speech";
import { copy, sampleVoice } from "../copy/strings";
import { clearHistory, deleteCritiques, loadHistory, saveCritique, type StoredCritique } from "../storage/history";
import { loadProfile, saveProfile, setExperienceLevel } from "../storage/profile";
import { loadSettings, resolvedA11y, saveSettings, type AppSettings } from "../storage/settings";
import { localDateString } from "../storage/streak";
import { previewCritique } from "../data/preview";
import { exampleDays, sourceFor } from "../data/source";
import { readSessionMode, resolveDataMode, writeSessionMode, type DataMode } from "../data/mode";
import { whatINotice } from "../app/progress";
import { compareWithEarlier } from "./camera";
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
import { FrameMark } from "./FrameMark";
import { latestCard } from "./home";
import { LESSONS, LESSON_TOPICS, lessonLink, type Lesson } from "./library";
import { SAMPLE_AIM } from "./sitting";
import { SittingView } from "./SittingView";
import { Viewfinder } from "./Viewfinder";
import { SeeingLayer } from "./SeeingLayer";
import "./next.css";

const FALLBACK: Palette = {
  bg: "rgb(16, 14, 12)",
  accent: "rgb(232, 206, 170)",
  ink: "rgb(255, 250, 244)",
  wash: "rgba(16, 14, 12, 0.92)",
};

type Phase = "invite" | "intent" | "looking" | "talk";

interface ReadyPhoto {
  dataUrl: string;
  base64: string;
  mimeType: string;
  exif: ExifFacts;
  gps: GpsFacts | null;
  capturedAt: string | null;
}
type SheetName = "samples" | "history" | "profile" | "settings" | "place" | "lessons" | null;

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
  const manyRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const depth = useRef(0);
  const [frame, setFrame] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [phase, setPhase] = useState<Phase>("invite");
  const [sheet, setSheet] = useState<SheetName>(null);
  const [demo, setDemo] = useState(false);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [userExif, setUserExif] = useState<ExifFacts | null>(null);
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
  const [aim, setAim] = useState<string | null>(null);
  const [dataMode, setDataMode] = useState<DataMode>(() => resolveDataMode(
    typeof window === "undefined" ? "" : window.location.search,
    readSessionMode(),
  ));
  const [forceEmpty, setForceEmpty] = useState(false);
  const [moreWays, setMoreWays] = useState(false);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [comparedTo, setComparedTo] = useState<{ overallScore: number; topFix: string } | null>(null);
  const [strip, setStrip] = useState<{ url: string; file: File }[] | null>(null);
  const [finder, setFinder] = useState<boolean | null>(null);
  const [picked, setPicked] = useState(0);
  const [systemA11y, setSystemA11y] = useState(() => ({
    contrast: typeof window !== "undefined" && window.matchMedia("(prefers-contrast: more)").matches,
    motion: typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));
  const [menuOpen, setMenuOpen] = useState(false);
  const noteOpen = useRef(false);
  const ready = useRef<ReadyPhoto | null>(null);
  const reshootFrom = useRef<{ overallScore: number; topFix: string } | null>(null);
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
    void seedSamples();
  }, []);

  useEffect(() => {
    void refreshHistory();
  }, [dataMode]);

  useEffect(() => {
    const contrast = window.matchMedia("(prefers-contrast: more)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setSystemA11y({ contrast: contrast.matches, motion: motion.matches });
    contrast.addEventListener("change", apply);
    motion.addEventListener("change", apply);
    return () => {
      contrast.removeEventListener("change", apply);
      motion.removeEventListener("change", apply);
    };
  }, []);

  const access = resolvedA11y(settings, systemA11y);
  useEffect(() => {
    document.documentElement.style.fontSize = access.largeText ? "120%" : "";
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [access.largeText]);

  useEffect(() => {
    const onPop = () => {
      depth.current = Math.max(0, depth.current - 1);
      setSheet((current) => {
        if (current === "place") updateSettings({ ...loadSettings(), placeAsked: true });
        if (current) return null;
        if (noteOpen.current) {
          noteOpen.current = false;
          setNoteClose((count) => count + 1);
          return null;
        }
        setPhase("invite");
        setPhoto(null);
        setCritique(null);
        setAim(null);
        ready.current = null;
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
  const liveText = phase === "looking" ? copy.looking : phase === "invite" && notice ? notice : caption;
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
      setHistory(await sourceFor(dataMode).loadHistory());
    } catch {
      setHistory([]);
    }
  }

  async function seedSamples() {
    const existing = await loadHistory().catch(() => [] as StoredCritique[]);
    const saved = new Map(existing.filter((item) => item.sample).map((item) => [item.id, item]));
    const days = exampleDays();
    for (const [index, item] of SAMPLES.entries()) {
      const id = `sample-${item.id}`;
      const prior = saved.get(id);
      if (prior?.intent && prior.localDate === days[index]) continue;
      await saveCritique({
        id,
        createdAt: prior?.createdAt ?? `${days[index]}T12:00:00.000Z`,
        localDate: prior?.localDate ?? days[index],
        imageDataUrl: item.image,
        exif: item.exif,
        capturedAt: item.capturedAt,
        experienceLevel: "beginner",
        intent: SAMPLE_AIM[item.id] ?? null,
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
    setCritique(item.critique);
    setAim(SAMPLE_AIM[item.id] ?? null);
    setOpenId(null);
    setComparedTo(null);
    setPhase("talk");
  }

  function beginSample(item: SamplePhoto) {
    buzz();
    void seedSamples();
    if (phase === "invite") pushLayer();
    if (sheet) requestBack();
    showSample(item);
  }

  function clearStrip() {
    setStrip((current) => {
      current?.forEach((item) => URL.revokeObjectURL(item.url));
      return null;
    });
    setPicked(0);
  }

  function takeStrip(files: File[]) {
    const list = files.filter((file) => file.type.startsWith("image/"));
    if (list.length === 0) return;
    if (list.length === 1) {
      void beginFile(list[0]);
      return;
    }
    setStrip(list.map((file) => ({ url: URL.createObjectURL(file), file })));
    setPicked(0);
  }

  async function beginFile(file: File) {
    buzz();
    setNotice(null);
    setSaid(null);
    setStep(0);
    setBeatId("opening");
    let prepared = false;
    try {
      const facts = await readPhotoFacts(file);
      const image = await prepareImage(file);
      prepared = true;
      if (phase === "invite") pushLayer();
      ready.current = {
        dataUrl: image.dataUrl,
        base64: image.base64,
        mimeType: image.mimeType,
        exif: facts.exif,
        gps: facts.gps,
        capturedAt: facts.capturedAt,
      };
      setDemo(false);
      setSampleId(null);
      setPhoto(image.dataUrl);
      setUserExif(facts.exif);
      setCritique(null);
      setAim(null);
      setPhase("intent");
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (!prepared) {
        setPhoto(null);
        setCritique(null);
        setPhase("invite");
        setNotice(copy.failed.file);
        return;
      }
      const offline = message.includes("reach") || message.includes("connection") || message.includes("network") || message.includes("fetch");
      setNotice(offline ? copy.failed.network : copy.failed.down);
      setCritique(null);
      setPhase("talk");
    }
  }

  async function lookAtPhoto(intent: string | null) {
    const preparedPhoto = ready.current;
    if (!preparedPhoto) return;
    setAim(intent);
    setSaid(intent);
    setPhase("looking");
    const profile = loadProfile();
    const request = {
      imageBase64: preparedPhoto.base64,
      mimeType: preparedPhoto.mimeType,
      experienceLevel: profile.experienceLevel,
      genreHint: null,
      exif: preparedPhoto.exif,
      gps: sharePlace.current ? preparedPhoto.gps : null,
      capturedAt: preparedPhoto.capturedAt,
      intent,
      profile: { ...EMPTY_PROFILE, ...profile, experienceLevel: profile.experienceLevel },
      imageDataUrl: preparedPhoto.dataUrl,
    };
    try {
      await refreshHistory();
      const level: ExperienceLevel = profile.experienceLevel;
      const source = sourceFor(dataMode);
      let result;
      let usedPreview = source.mode === "mock";
      try {
        result = await source.critiquePhoto(request);
      } catch {
        result = await sourceFor("mock").critiquePhoto(request);
        usedPreview = true;
      }
      if (usedPreview || result.preview) setNotice(copy.demo.line);
      else setNotice(null);
      result = { ...result, preview: usedPreview || result.preview === true };
      const prior = reshootFrom.current;
      reshootFrom.current = null;
      const record: StoredCritique = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        localDate: localDateString(),
        imageDataUrl: preparedPhoto.dataUrl,
        exif: preparedPhoto.exif,
        capturedAt: preparedPhoto.capturedAt,
        experienceLevel: level,
        intent,
        result,
        comparedTo: prior,
        preview: result.preview === true,
      };
      setComparedTo(prior);
      await saveCritique(record);
      await refreshHistory();
      setCritique(result);
      setPhase("talk");
      if (preparedPhoto.gps && !sharePlace.current && !loadSettings().placeAsked) openSheet("place");
    } catch {
      setNotice(copy.demo.line);
      setCritique(previewCritique(
        { mean: 0.4, contrast: 0.12, bright: { x: 0.66, y: 0.34 }, dark: { x: 0.2, y: 0.55 }, empty: { x: 0.5, y: 0.82 }, tilt: null, horizonY: null },
        preparedPhoto.exif,
        intent,
      ));
      setPhase("talk");
    }
  }

  function showLookingState() {
    const item = SAMPLES[0];
    setSampleId(null);
    setDemo(false);
    setCritique(null);
    setPhoto(item.image);
    setUserExif(item.exif);
    setNotice(null);
    setPhase("looking");
    if (phase === "invite") pushLayer();
  }

  function showErrorState() {
    const item = SAMPLES[0];
    setSampleId(null);
    setDemo(false);
    setCritique(null);
    setPhoto(item.image);
    setUserExif(item.exif);
    setNotice(copy.failed.down);
    setPhase("talk");
    if (phase === "invite") pushLayer();
  }

  function rememberLevel(level: ExperienceLevel) {
    const next = { ...setExperienceLevel(level), introSeen: true };
    saveProfile(next);
    setProfileNotes(next);
  }

  function clearNoticed() {
    const next = { ...loadProfile(), keptChoices: [], lovesNote: "", improveNote: "" };
    saveProfile(next);
    setProfileNotes(next);
    updateSettings({ ...loadSettings(), keepCenterHabit: false });
    setSavedNote(copy.profile.cleared);
  }

  function answerPlace(use: boolean) {
    updateSettings({ ...loadSettings(), sharePlace: use, placeAsked: true });
    requestBack();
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
      if (next.to === "notes") return;
      go(next.to);
      return;
    }
    const action = nextAction(critique, instrument);
    if (action.instrument === "notes") return;
    {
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

  function presentStored(item: StoredCritique) {
    const match = SAMPLES.find((samplePhoto) => item.id === `sample-${samplePhoto.id}`);
    if (match) {
      showSample(match);
      return;
    }
    setDemo(false);
    setSampleId(null);
    setPhoto(item.imageDataUrl);
    setUserExif(item.exif);
    setAim(item.intent);
    setNotice(item.preview || item.result.preview ? copy.demo.line : null);
    setOpenId(item.id);
    setComparedTo(item.comparedTo ?? null);
    setCritique(item.result);
    setBeatId("opening");
    setStep(0);
    setPhase("talk");
  }

  function openStored(item: StoredCritique) {
    requestBack();
    presentStored(item);
  }

  function openLatest(item: StoredCritique) {
    if (phase === "invite") pushLayer();
    presentStored(item);
  }

  function tryLesson(lesson: Lesson) {
    setNotice(lesson.tryNext);
    setLessonId(null);
    if (sheet) requestBack();
    setPhase("invite");
    setPhoto(null);
    setCritique(null);
    setDemo(false);
    setSampleId(null);
  }

  const homeCard = phase === "invite" && history.length > 0 ? latestCard(history) : null;

  const primaryLabel = !critique
    ? copy.failed.sample
    : beat && beat.id !== "opening" && beat.id !== "lead"
      ? beat.suggestions[0]?.label ?? copy.actions.notes
      : nextAction(critique, instrument).label;

  const spots = sample?.spots ?? [];

  return (
    <div
      className={`blikra-next relative min-h-[100dvh] w-full${access.contrast ? " is-contrast" : ""}${access.motion ? " is-still" : ""}`}
      style={{ color: palette.ink, ["--bn-ink" as string]: palette.ink, ["--bn-bg" as string]: palette.bg, ["--bn-accent" as string]: palette.accent }}
      ref={frameRef}
    >
      {dataMode === "mock" && <p className="bn-demo">{copy.demo.tag}</p>}
      <header
        className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between px-3"
        style={{ paddingTop: "max(0.4rem, env(safe-area-inset-top))" }}
      >
        <a className="sr-only" href="#photo">{copy.skipLink}</a>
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
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setForceEmpty(false); setMenuOpen(false); openSheet("history"); }}>{copy.landing.photos}</button>
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); setLessonId(null); openSheet("lessons"); }}>{copy.lessons.menu}</button>
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" aria-pressed={dataMode === "mock"} onClick={() => {
                    const next = dataMode === "mock" ? "live" : "mock";
                    writeSessionMode(next);
                    setDataMode(next);
                    setMenuOpen(false);
                  }}>{copy.demo.switch}</button>
                  {dataMode === "mock" && (
                    <>
                      <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setForceEmpty(true); setMenuOpen(false); openSheet("history"); }}>{copy.demo.empty}</button>
                      <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); showLookingState(); }}>{copy.demo.looking}</button>
                      <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); showErrorState(); }}>{copy.demo.error}</button>
                    </>
                  )}
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); openSheet("profile"); }}>{copy.profile.open}</button>
                  <button type="button" role="menuitem" className="bn-btn bn-btn-tonal w-full" onClick={() => { setMenuOpen(false); openSheet("settings"); }}>{copy.landing.settings}</button>
                </div>
              )}
            </div>
      </header>

      <main id="photo" tabIndex={-1} className="absolute inset-0 outline-none">
      <div className="sr-only" aria-live="polite" aria-atomic="true">{liveText}</div>

      {phase === "invite" && (
        <div className="bn-invite relative z-10 flex h-[100dvh] max-h-[100dvh] flex-col justify-end overflow-hidden px-5" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
          <FrameMark className="bn-mark bn-mark-home" />
          <div className="bn-home-scroll">
          <h1 className="bn-serif max-w-[18rem] text-[2.35rem] leading-[1.15]">{copy.landing.title}</h1>
          <p className="mt-3 max-w-[22rem] text-base leading-relaxed">{copy.landing.promise}</p>
          {notice && <p className="mt-4 max-w-[20rem] text-base leading-relaxed">{notice}</p>}
          {homeCard && (
            <button type="button" className="bn-latest mt-5" onClick={() => openLatest(homeCard.item)}>
              <span className="bn-latest-row">
                {homeCard.item.imageDataUrl && <img src={homeCard.item.imageDataUrl} alt="" />}
                <span className="bn-latest-copy">
                  {homeCard.example && <span className="bn-kicker">{copy.landing.example}</span>}
                  <span className="bn-latest-line">{homeCard.line}</span>
                  {homeCard.streak && <span className="bn-latest-streak">{homeCard.streak}</span>}
                </span>
              </span>
              {homeCard.caption && <span className="bn-latest-exif">{homeCard.caption}</span>}
              <span className="sr-only">{copy.landing.latest}</span>
            </button>
          )}
          </div>
          <div className="mt-5 flex flex-col gap-2">
            {moreWays && (
              <div className="mb-2 flex flex-col gap-2">
                <button type="button" className="bn-btn bn-btn-tonal" onClick={() => manyRef.current?.click()}>{copy.landing.few}</button>
                <button
                  type="button"
                  className="bn-btn bn-btn-tonal"
                  onClick={() => {
                    const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<PermissionState> }).requestPermission;
                    if (typeof ask === "function") {
                      void ask().then((result) => setFinder(result === "granted")).catch(() => setFinder(false));
                      return;
                    }
                    setFinder(typeof DeviceOrientationEvent !== "undefined");
                  }}
                >
                  {copy.landing.finder}
                </button>
                <button type="button" className="bn-btn bn-btn-tonal" onClick={() => cameraRef.current?.click()}>{copy.landing.take}</button>
              </div>
            )}
            <button type="button" className="bn-quiet self-start" aria-expanded={moreWays} onClick={() => setMoreWays((open) => !open)}>
              {moreWays ? copy.landing.fewerWays : copy.landing.moreWays}
            </button>
            <button type="button" className="bn-btn bn-btn-tonal" id="try-sample" onClick={() => openSheet("samples")}>{copy.landing.sample}</button>
            <button type="button" className="bn-btn bn-btn-primary" onClick={() => fileRef.current?.click()}>{copy.landing.choose}</button>
          </div>
        </div>
      )}

      {photo && phase !== "invite" && (
        <SittingView
          photo={photo}
          alt={sample?.alt ?? copy.landing.yourPhoto}
          critique={critique}
          voice={voice}
          looking={phase === "looking"}
          failed={failed}
          notice={notice}
          sampleId={sample?.id}
          exif={sample?.exif ?? userExif}
          noteClose={noteClose}
          onNoteActive={(open) => {
            noteOpen.current = open;
          }}
          pushLayer={pushLayer}
          requestBack={requestBack}
          onRetry={() => openSheet("samples")}
          onTryAgain={() => fileRef.current?.click()}
          aim={aim}
          compareLine={compareWithEarlier(sample?.exif ?? userExif ?? { aperture: null, shutter: null, iso: null, focalLength: null, camera: null, lens: null }, history, openId ?? (sample ? `sample-${sample.id}` : null))}
          comparedTo={comparedTo}
          onOpenLessons={() => { setLessonId(null); openSheet("lessons"); }}
          onReshoot={critique ? () => {
            reshootFrom.current = { overallScore: critique.overallScore, topFix: critique.topFix };
            fileRef.current?.click();
          } : undefined}
          intentAsk={phase === "intent"}
          onIntent={(intent) => void lookAtPhoto(intent)}
        />
      )}

      <input ref={manyRef} type="file" accept="image/*" multiple className="sr-only" aria-label={copy.landing.few} onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = "";
        takeStrip(files);
      }} />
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

      {finder !== null && (
        <Viewfinder levelAllowed={finder} onClose={() => setFinder(null)} onCapture={(file) => { setFinder(null); void beginFile(file); }} />
      )}

      {strip && (
        <div className="absolute inset-0 z-40 flex items-end" style={{ background: "rgba(0,0,0,0.45)" }}>
          <div className="bn-sheet relative z-10 w-full" role="dialog" aria-labelledby="pick-title">
            <div className="bn-handle" aria-hidden="true" />
            <h2 id="pick-title" className="bn-serif text-[1.6rem] leading-tight">{copy.pick.title}</h2>
            <p className="mt-2 text-base leading-relaxed">{copy.pick.help}</p>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
              {strip.map((item, index) => (
                <button
                  key={item.url}
                  type="button"
                  className="bn-chip shrink-0 p-1"
                  aria-pressed={index === picked}
                  onClick={() => setPicked(index)}
                >
                  <img src={item.url} alt="" className="h-24 w-20 rounded-lg object-cover" />
                </button>
              ))}
            </div>
            <button type="button" className="bn-quiet" onClick={clearStrip}>{copy.pick.cancel}</button>
            <button
              type="button"
              className="bn-btn bn-btn-primary mt-2"
              onClick={() => {
                const file = strip[picked]?.file;
                clearStrip();
                if (file) void beginFile(file);
              }}
            >
              {copy.pick.use}
            </button>
          </div>
        </div>
      )}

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
            className={`bn-sheet relative z-10 w-full${sheet === "lessons" ? " is-pin" : ""}`}
          >
            <div className="bn-handle" aria-hidden="true" />
            <FrameMark className="bn-mark bn-mark-corner" />
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="sheet-title" className="bn-serif text-[1.6rem] leading-tight">
                {sheet === "samples" && copy.sample.pickerTitle}
                {sheet === "history" && copy.history.title}
                {sheet === "profile" && copy.profile.title}
                {sheet === "settings" && copy.settings.title}
                {sheet === "place" && copy.placeAsk.title}
                {sheet === "lessons" && copy.lessons.title}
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

            {sheet === "history" && (forceEmpty || history.length === 0) && (
              <div className="bn-empty">
                <FrameMark className="bn-mark" />
                <p className="text-base leading-relaxed">{copy.history.empty}</p>
                <button type="button" className="bn-btn bn-btn-primary mt-4" onClick={() => { requestBack(); fileRef.current?.click(); }}>{copy.landing.choose}</button>
              </div>
            )}

            {sheet === "history" && !forceEmpty && history.length > 0 && (
              <>
                {whatINotice(history).map((block) => (
                  <div key={block.source} className="mb-4 flex flex-col gap-2">
                    <p className="text-base">{copy.history.notice}</p>
                    <p className="text-base">{block.source === "yours" ? copy.history.fromYours : copy.history.fromExamples}</p>
                    {block.lines.map((line) => (
                      <p key={line} className="text-base leading-relaxed">{line}</p>
                    ))}
                  </div>
                ))}
                {history.some((item) => item.preview) && (
                  <>
                    <p className="mb-2 text-base">{copy.demo.preview}</p>
                    <ul className="mb-4 grid grid-cols-2 gap-2">
                      {history.filter((item) => item.preview).map((item) => (
                        <li key={item.id}>
                          <button type="button" className="bn-btn bn-btn-tonal flex h-auto w-full flex-col items-stretch gap-2 p-2 text-left" onClick={() => openStored(item)}>
                            {item.imageDataUrl && <img src={item.imageDataUrl} alt="" className="aspect-[3/4] w-full rounded-lg object-cover" />}
                            <span className="px-1 text-base">{item.localDate}</span>
                            <span className="px-1 text-sm">{copy.demo.preview}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {history.some((item) => !item.sample && !item.preview) && (
                  <>
                    <p className="mb-2 text-base">{copy.history.yours}</p>
                    <ul className="mb-4 grid grid-cols-2 gap-2">
                      {history.filter((item) => !item.sample && !item.preview).map((item) => (
                        <li key={item.id}>
                          <button type="button" className="bn-btn bn-btn-tonal flex h-auto w-full flex-col items-stretch gap-2 p-2 text-left" onClick={() => openStored(item)}>
                            {item.imageDataUrl && <img src={item.imageDataUrl} alt="" className="aspect-[3/4] w-full rounded-lg object-cover" />}
                            <span className="px-1 text-base">{item.localDate}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {history.some((item) => item.sample) && (
                  <>
                    <p className="mb-2 text-base">{copy.history.examples}</p>
                    <ul className="grid grid-cols-2 gap-2">
                      {history.filter((item) => item.sample).map((item) => (
                        <li key={item.id}>
                          <button type="button" className="bn-btn bn-btn-tonal flex h-auto w-full flex-col items-stretch gap-2 p-2 text-left" onClick={() => openStored(item)}>
                            {item.imageDataUrl && <img src={item.imageDataUrl} alt="" className="aspect-[3/4] w-full rounded-lg object-cover" />}
                            <span className="px-1 text-base">{item.sampleLabel || item.localDate}</span>
                            <span className="px-1 text-sm">{copy.sample.badge}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}

            {sheet === "profile" && (
              <div className="flex flex-col gap-3">
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-base">{copy.profile.lovesAsk}</legend>
                  <div className="bn-chips">
                    {copy.profile.loveChips.map((label) => (
                      <button
                        key={label}
                        type="button"
                        className="bn-chip"
                        aria-pressed={profileNotes.loves.includes(label)}
                        onClick={() => {
                          const loves = profileNotes.loves.includes(label)
                            ? profileNotes.loves.filter((item) => item !== label)
                            : [...profileNotes.loves, label];
                          const next = { ...profileNotes, loves };
                          saveProfile(next);
                          setProfileNotes(next);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="text-base" htmlFor="loves-note">{copy.profile.note}</label>
                  <input
                    id="loves-note"
                    className="bn-field"
                    maxLength={240}
                    defaultValue={profileNotes.lovesNote}
                    key={profileNotes.lovesNote}
                    onBlur={(event) => {
                      const next = { ...loadProfile(), lovesNote: event.target.value };
                      saveProfile(next);
                      setProfileNotes(next);
                    }}
                  />
                </fieldset>
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-base">{copy.profile.practiceAsk}</legend>
                  <div className="bn-chips">
                    {copy.profile.practiceChips.map((label) => (
                      <button
                        key={label}
                        type="button"
                        className="bn-chip"
                        aria-pressed={profileNotes.improve.includes(label)}
                        onClick={() => {
                          const improve = profileNotes.improve.includes(label)
                            ? profileNotes.improve.filter((item) => item !== label)
                            : [...profileNotes.improve, label];
                          const next = { ...profileNotes, improve };
                          saveProfile(next);
                          setProfileNotes(next);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="text-base" htmlFor="practice-note">{copy.profile.note}</label>
                  <input
                    id="practice-note"
                    className="bn-field"
                    maxLength={240}
                    defaultValue={profileNotes.improveNote}
                    key={profileNotes.improveNote}
                    onBlur={(event) => {
                      const next = { ...loadProfile(), improveNote: event.target.value };
                      saveProfile(next);
                      setProfileNotes(next);
                    }}
                  />
                </fieldset>
                {settings.keepCenterHabit && history.length > 0 && <p className="text-base leading-relaxed">{copy.beats.habit}</p>}
                {profileNotes.keptChoices.length > 0 && (
                  <>
                    <p className="text-base leading-relaxed">{copy.profile.keptLead}</p>
                    <ul className="flex flex-col gap-2">
                      {profileNotes.keptChoices.map((choice) => (
                        <li key={choice} className="text-base leading-relaxed">{choice}</li>
                      ))}
                    </ul>
                  </>
                )}
                {(history.length === 0 || !settings.keepCenterHabit) && profileNotes.keptChoices.length === 0 && (
                  <div className="bn-empty">
                    <FrameMark className="bn-mark" />
                    <p className="text-base leading-relaxed">{copy.profile.none}</p>
                  </div>
                )}
                <button type="button" className="bn-btn bn-btn-tonal" onClick={clearNoticed}>{copy.profile.clear}</button>
                {savedNote && <p className="text-base">{savedNote}</p>}
              </div>
            )}

            {sheet === "settings" && !confirmDelete && (
              <div className="flex flex-col gap-4">
                <label className="flex min-h-12 items-start gap-3 text-base leading-relaxed">
                  <input type="checkbox" className="mt-1 h-6 w-6" checked={access.largeText} onChange={() => updateSettings({ ...settings, largeText: !access.largeText })} />
                  <span>
                    <span className="block">{copy.settings.large}</span>
                    <span className="block">{copy.settings.largeHelp}</span>
                  </span>
                </label>
                <label className="flex min-h-12 items-start gap-3 text-base leading-relaxed">
                  <input type="checkbox" className="mt-1 h-6 w-6" checked={access.contrast} onChange={() => updateSettings({ ...settings, higherContrast: !access.contrast })} />
                  <span>
                    <span className="block">{copy.settings.contrast}</span>
                    <span className="block">{copy.settings.contrastHelp}</span>
                  </span>
                </label>
                <label className="flex min-h-12 items-start gap-3 text-base leading-relaxed">
                  <input type="checkbox" className="mt-1 h-6 w-6" checked={access.motion} onChange={() => updateSettings({ ...settings, reduceMotion: !access.motion })} />
                  <span>
                    <span className="block">{copy.settings.motion}</span>
                    <span className="block">{copy.settings.motionHelp}</span>
                  </span>
                </label>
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
                        onChange={() => rememberLevel(level)}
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

            {sheet === "lessons" && (() => {
              const openLesson = LESSONS.find((lesson) => lesson.id === lessonId) ?? null;
              return (
                <>
                  <div className="bn-sheet-scroll">
                    {openLesson ? (
                      <div className="flex flex-col gap-3">
                        <button type="button" className="bn-quiet self-start" onClick={() => setLessonId(null)}>{copy.lessons.all}</button>
                        <p className="bn-kicker">{openLesson.topic}</p>
                        <h3 className="bn-serif text-[1.6rem] leading-tight">{openLesson.title}</h3>
                        <p className="text-base leading-relaxed">{openLesson.why}</p>
                        {openLesson.body.map((paragraph) => (
                          <p key={paragraph} className="text-base leading-relaxed">{paragraph}</p>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        {LESSON_TOPICS.map((topic) => (
                          <section key={topic}>
                            <h3 className="bn-kicker mb-2">{topic}</h3>
                            <ul className="flex flex-col gap-2">
                              {LESSONS.filter((lesson) => lesson.topic === topic).map((lesson) => {
                                const link = lessonLink(lesson, history);
                                return (
                                  <li key={lesson.id}>
                                    <button type="button" className="bn-lesson-card" onClick={() => setLessonId(lesson.id)}>
                                      <span className="bn-lesson-title">{lesson.title}</span>
                                      <span className="bn-lesson-why">{lesson.why}</span>
                                      {link === "yours" && <span className="bn-kicker">{copy.lessons.fromYours}</span>}
                                      {link === "examples" && <span className="bn-kicker">{copy.lessons.fromExamples}</span>}
                                      {lesson.tryNext && <span className="bn-lesson-try">{copy.lessons.tryNext}</span>}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </section>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="bn-sheet-bar">
                    <button
                      type="button"
                      className="bn-btn bn-btn-primary"
                      onClick={() => (openLesson?.tryNext ? tryLesson(openLesson) : requestBack())}
                    >
                      {openLesson?.tryNext ? copy.lessons.tryNext : copy.lessons.done}
                    </button>
                  </div>
                </>
              );
            })()}

            {sheet === "place" && (
              <div className="flex flex-col gap-3">
                <p className="text-base leading-relaxed">{copy.placeAsk.body}</p>
                <button type="button" className="bn-btn bn-btn-primary" onClick={() => answerPlace(true)}>{copy.placeAsk.use}</button>
                <button type="button" className="bn-btn bn-btn-tonal" onClick={() => answerPlace(false)}>{copy.placeAsk.skip}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
