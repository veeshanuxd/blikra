import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Critique, ExperienceLevel } from "../critique/types";
import { EMPTY_PROFILE } from "../critique/types";
import { requestCritique } from "../app/api";
import { prepareImage } from "../app/prepare-image";
import { readPhotoFacts } from "../app/read-exif";
import { useSpeechInput } from "../app/speech";
import { loadHistory, type StoredCritique } from "../storage/history";
import { loadProfile } from "../storage/profile";
import { paletteFromImage, type Palette } from "./palette";
import { SAMPLE_CRITIQUE, SAMPLE_IMAGE, SAMPLE_MEMORY, beatFor, instrumentCaption, instrumentsFor, nextAction, noteForTap, patternFromHistory, type Beat } from "./script";
import { SeeingLayer } from "./SeeingLayer";
import type { InstrumentId, Region } from "../critique/types";
import "./next.css";

const FALLBACK: Palette = {
  bg: "rgb(16, 14, 12)",
  accent: "rgb(222, 186, 142)",
  ink: "rgba(255, 250, 244, 0.94)",
  wash: "rgba(16, 14, 12, 0.78)",
};

function useStream(text: string): string {
  const [shown, setShown] = useState("");
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(text);
      return;
    }
    setShown("");
    let index = 0;
    const timer = window.setInterval(() => {
      index += 2;
      setShown(text.slice(0, index));
      if (index >= text.length) window.clearInterval(timer);
    }, 16);
    return () => window.clearInterval(timer);
  }, [text]);
  return shown;
}

function interpret(text: string): string | null {
  const value = text.toLowerCase();
  if (/\bwhy\b/.test(value)) return "why";
  if (/show/.test(value)) return "show";
  if (/reshoot|again|lower/.test(value)) return "reshoot";
  if (/work/.test(value)) return "working";
  if (/score|number|mark/.test(value)) return "score";
  if (/remember|before|pattern|other (picture|photo|frame)/.test(value)) return "memory";
  return null;
}

function Mark({ beat }: { beat: Beat }) {
  const region = beat.region;
  if (beat.mark === "none" || !region) return null;
  const cx = (region.x + region.width / 2) * 100;
  const cy = (region.y + region.height / 2) * 100;
  const rx = (region.width / 2) * 100;
  const ry = (region.height / 2) * 100;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {beat.mark === "dim" && (
        <defs>
          <mask id="bn-dim">
            <rect width="100" height="100" fill="white" />
            <ellipse cx={cx} cy={cy} rx={rx + 2} ry={ry + 2} fill="black" />
          </mask>
        </defs>
      )}
      {beat.mark === "dim" && <rect width="100" height="100" fill="rgba(0,0,0,0.55)" mask="url(#bn-dim)" />}
      {beat.mark === "region" && (
        <ellipse
          className="bn-draw"
          cx={cx}
          cy={cy}
          rx={Math.max(rx, 4)}
          ry={Math.max(ry, 4)}
          fill="none"
          stroke="rgba(255,250,244,0.92)"
          strokeWidth="0.6"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {beat.mark === "crop" && (
        <rect
          className="bn-draw"
          x={region.x * 100}
          y={region.y * 100}
          width={region.width * 100}
          height={region.height * 100}
          fill="none"
          stroke="rgba(255,250,244,0.8)"
          strokeWidth="0.5"
          strokeDasharray="1.2 0.8"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {beat.mark === "line" && (
        <line
          className="bn-draw"
          x1="8"
          y1={cy}
          x2="92"
          y2={cy}
          stroke="rgba(255,250,244,0.85)"
          strokeWidth="0.45"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export function NextApp() {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [phase, setPhase] = useState<"invite" | "looking" | "talk">("invite");
  const [demo, setDemo] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [critique, setCritique] = useState<Critique | null>(null);
  const [beatId, setBeatId] = useState("opening");
  const [step, setStep] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [palette, setPalette] = useState<Palette>(FALLBACK);
  const [memory, setMemory] = useState<string | null>(null);
  const [readAloud, setReadAloud] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [instrument, setInstrument] = useState<InstrumentId>("attention");
  const [reveal, setReveal] = useState(0);
  const [comparing, setComparing] = useState(false);
  const [whatIf, setWhatIf] = useState<"tighter" | "lift" | null>(null);
  const [crop, setCrop] = useState<Region>({ x: 0.08, y: 0.22, width: 0.84, height: 0.62 });
  const [tapNote, setTapNote] = useState<string | null>(null);
  const [disagreed, setDisagreed] = useState(false);
  const [fieldOpen, setFieldOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [keepCenterHabit, setKeepCenterHabit] = useState(true);
  const sharePlace = useRef(false);
  const hasGps = useRef(false);

  const speech = useSpeechInput((transcript) => {
    setDraft((current) => (current ? `${current.trim()} ${transcript}` : transcript));
  });

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,460;9..144,560&family=Outfit:wght@300;400&display=swap";
    document.head.appendChild(link);
    return () => link.remove();
  }, []);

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

  const beat: Beat | null = useMemo(() => {
    if (!critique || phase !== "talk") return null;
    return beatFor(critique, beatId, step, said, memory);
  }, [critique, phase, beatId, step, said, memory]);

  const spoken = useStream(phase === "looking" ? "Sitting with this." : "");
  const liveCaption = critique ? instrumentCaption(critique, instrument, disagreed) : null;
  const caption = tapNote ?? liveCaption?.text ?? beat?.text ?? "";
  const streamed = useStream(phase === "talk" ? caption : "");

  useEffect(() => {
    if (!critique || phase !== "talk") return;
    const list = instrumentsFor(critique);
    setInstrument(list[0] ?? "attention");
    setCrop(critique.cropSuggestion ?? { x: 0.08, y: 0.18, width: 0.84, height: 0.68 });
    setReveal(0);
    setTapNote(null);
    const deeper = window.setTimeout(() => {
      setReveal(1);
      if (list[1]) setInstrument(list[1]);
    }, 1600);
    const action = window.setTimeout(() => setReveal(2), 2800);
    return () => {
      window.clearTimeout(deeper);
      window.clearTimeout(action);
    };
  }, [critique, phase]);

  useEffect(() => {
    if (!readAloud || phase !== "talk" || !caption) return;
    window.speechSynthesis?.cancel();
    const utterance = new SpeechSynthesisUtterance(caption);
    utterance.rate = 0.96;
    window.speechSynthesis?.speak(utterance);
    return () => window.speechSynthesis?.cancel();
  }, [readAloud, caption, phase]);

  function go(to: string) {
    setStep((current) => {
      if (beatId === "reshoot" && to === "reshoot") return current + 1;
      if (to === "reshoot") return 0;
      return current;
    });
    setBeatId(to);
  }

  function beginSample() {
    setDemo(true);
    setNotice(null);
    setPhoto(SAMPLE_IMAGE);
    setCritique(null);
    setSaid(null);
    setStep(0);
    setBeatId("opening");
    setMemory(SAMPLE_MEMORY);
    setPhase("looking");
    window.setTimeout(() => {
      setCritique(SAMPLE_CRITIQUE);
      setPhase("talk");
    }, 2200);
  }

  async function beginFile(file: File) {
    setDemo(false);
    setNotice(null);
    setSaid(null);
    setStep(0);
    setBeatId("opening");
    const preview = URL.createObjectURL(file);
    setPhoto(preview);
    setCritique(null);
    setPhase("looking");
    const profile = loadProfile();
    let history: StoredCritique[] = [];
    try {
      history = await loadHistory();
    } catch {
      history = [];
    }
    const centered = history.filter((item) => {
      const region = item.result.improve[0]?.region;
      if (!region) return false;
      const mid = region.x + region.width / 2;
      return mid > 0.32 && mid < 0.68;
    }).length;
    setMemory(patternFromHistory(centered, history.length));
    try {
      const facts = await readPhotoFacts(file);
      hasGps.current = Boolean(facts.gps);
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
          intent: said,
          profile: { ...EMPTY_PROFILE, ...profile, experienceLevel: level },
        },
        undefined,
      );
      setCritique(result);
      setPhase("talk");
      if (facts.gps) setBeatId("place-ask");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The critique service didn't answer.";
      setNotice(message);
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

  const failed = phase === "talk" && !critique;

  return (
    <div
      className="blikra-next relative min-h-[100dvh] w-full overflow-hidden"
      style={{ background: palette.bg, color: palette.ink, ["--bn-ink" as string]: palette.ink, ["--bn-bg" as string]: palette.bg }}
      ref={frameRef}
    >
      {photo && frame.width > 0 && (
        <div className="absolute" style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}>
          <img
            src={photo}
            alt=""
            className="h-full w-full object-fill transition-transform duration-500"
            style={{
              transform: comparing ? "none" : whatIf === "tighter" ? "scale(1.22)" : undefined,
            }}
          />
          {whatIf === "lift" && !comparing && critique?.works[0]?.region && (
            <div
              className="pointer-events-none absolute"
              style={{
                left: `${critique.works[0].region.x * 100}%`,
                top: `${critique.works[0].region.y * 100}%`,
                width: `${critique.works[0].region.width * 100}%`,
                height: `${critique.works[0].region.height * 100}%`,
                background: "radial-gradient(circle, rgba(255,214,160,0.45), transparent 70%)",
                mixBlendMode: "soft-light",
              }}
            />
          )}
          {phase === "looking" && (
            <>
              <div className="bn-focus" />
              <div className="bn-scan" />
            </>
          )}
          {critique && phase === "talk" && (
            <div
              className="absolute inset-0 z-10"
              onPointerDown={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                const x = (event.clientX - rect.left) / rect.width;
                const y = (event.clientY - rect.top) / rect.height;
                const start = { x, y, t: Date.now(), moved: false };
                const move = (ev: PointerEvent) => {
                  const nx = (ev.clientX - rect.left) / rect.width;
                  const ny = (ev.clientY - rect.top) / rect.height;
                  if (Math.hypot(nx - start.x, ny - start.y) > 0.02) start.moved = true;
                  if (instrument === "crop" && start.moved) {
                    setCrop((current) => ({
                      ...current,
                      x: Math.min(0.6, Math.max(0, current.x + (nx - start.x))),
                      y: Math.min(0.6, Math.max(0, current.y + (ny - start.y))),
                    }));
                    start.x = nx;
                    start.y = ny;
                  } else if (!start.moved && Date.now() - start.t > 260) {
                    setComparing(true);
                  }
                };
                const up = () => {
                  if (!start.moved && Date.now() - start.t < 260 && critique) {
                    setTapNote(noteForTap(critique, start.x, start.y));
                  }
                  setComparing(false);
                  window.removeEventListener("pointermove", move);
                  window.removeEventListener("pointerup", up);
                };
                window.addEventListener("pointermove", move);
                window.addEventListener("pointerup", up);
              }}
            >
              <SeeingLayer critique={critique} instrument={instrument} crop={crop} comparing={comparing} reveal={reveal} />
            </div>
          )}
        </div>
      )}

      <header
        className="absolute left-0 right-0 top-0 z-20 flex items-center justify-between px-5"
        style={{ paddingTop: "max(0.9rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center gap-3">
          {demo && (
            <span className="text-[10px] uppercase tracking-[0.28em]" style={{ color: palette.accent }}>
              Sample
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            className="text-[10px] uppercase tracking-[0.22em] opacity-70"
            onClick={() => setReadAloud((value) => !value)}
            aria-pressed={readAloud}
          >
            {readAloud ? "Voice on" : "Read aloud"}
          </button>
          <button
            type="button"
            className="text-[10px] uppercase tracking-[0.22em] opacity-70"
            onClick={() => setProfileOpen(true)}
          >
            You
          </button>
          <a href="/" className="text-[10px] uppercase tracking-[0.22em] opacity-70">
            Classic
          </a>
        </div>
      </header>

      {phase === "invite" && (
        <div className="relative z-10 flex min-h-[100dvh] flex-col justify-end px-6" style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom))" }}>
          <p className="bn-serif max-w-[16rem] text-[2.05rem] leading-[1.15]">Show me something you shot.</p>
          <div className="mt-10 flex flex-col gap-3">
            <button
              type="button"
              className="h-12 w-full text-left text-sm tracking-wide"
              style={{ color: palette.bg, background: palette.ink }}
              onClick={() => fileRef.current?.click()}
            >
              <span className="px-4">Choose a photo</span>
            </button>
            <div className="flex items-center justify-between px-1 text-[12px] opacity-75">
              <button type="button" onClick={() => cameraRef.current?.click()}>
                Use the camera
              </button>
              <button type="button" id="try-sample" onClick={beginSample}>
                Try a sample
              </button>
            </div>
          </div>
        </div>
      )}

      {phase !== "invite" && !fieldOpen && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 px-5 pt-24"
          style={{
            paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
            background: `linear-gradient(to top, ${palette.bg} 18%, ${palette.wash} 58%, transparent)`,
          }}
        >
          {demo && phase === "talk" && (
            <p className="mb-3 max-w-[18rem] text-[11px] leading-relaxed opacity-70">
              Sample · recorded critique of this frame.
            </p>
          )}
          <p className="bn-serif max-w-[20rem] text-[1.35rem] leading-[1.35]" aria-live="polite">
            {failed ? "I can't reach the mentor just now." : phase === "looking" ? spoken : streamed}
            {!failed && phase === "talk" && streamed.length < caption.length ? "▍" : ""}
          </p>
          {liveCaption && phase === "talk" && !failed && !tapNote && (
            <p className="mt-2 text-[11px] uppercase tracking-[0.16em] opacity-70">{liveCaption.trust}</p>
          )}
          {failed && (
            <p className="mt-2 max-w-[18rem] text-[12px] leading-relaxed opacity-70">{notice}</p>
          )}
          {phase === "talk" && !failed && critique && (
            <>
              <div className="mt-4 flex flex-wrap gap-x-3 gap-y-2 text-[11px] uppercase tracking-[0.16em]">
                {instrumentsFor(critique).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="underline underline-offset-4"
                    style={{ color: item === instrument ? palette.ink : palette.accent, opacity: item === instrument ? 1 : 0.75 }}
                    onClick={() => {
                      setInstrument(item);
                      setTapNote(null);
                      setReveal(2);
                    }}
                  >
                    {item === "eye-line" ? "Eyes" : item === "attention" ? "Eye path" : item}
                  </button>
                ))}
              </div>
              {reveal >= 2 && (
                <button
                  type="button"
                  className="mt-4 text-left text-[15px]"
                  style={{ color: palette.accent }}
                  onClick={() => {
                    const action = nextAction(instrument);
                    if (action.instrument === "field") setFieldOpen(true);
                    else setInstrument(action.instrument);
                    setTapNote(null);
                  }}
                >
                  {nextAction(instrument).label}
                </button>
              )}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[12px] opacity-80">
                <span>Hold the picture to compare</span>
                <button type="button" onClick={() => setWhatIf((value) => (value === "tighter" ? null : "tighter"))}>
                  {whatIf === "tighter" ? "Tighter on" : "Tighter crop"}
                </button>
                <button type="button" onClick={() => setWhatIf((value) => (value === "lift" ? null : "lift"))}>
                  {whatIf === "lift" ? "Lift on" : "Lift the eyes"}
                </button>
                <button type="button" onClick={() => setDisagreed(true)}>I meant that</button>
                <button type="button" onClick={() => setFieldOpen(true)}>Field card</button>
                <button type="button" onClick={() => setProfileOpen(true)}>How Blikra sees you</button>
              </div>
            </>
          )}
          {failed && (
            <button type="button" className="mt-4 text-[13px] underline underline-offset-4" style={{ color: palette.accent }} onClick={beginSample}>
              Try with a sample
            </button>
          )}
          {phase === "talk" && !failed && (
            <form
              className="mt-4 flex items-center gap-3 border-t border-white/15 pt-3"
              onSubmit={(event) => {
                event.preventDefault();
                onDraftSubmit();
              }}
            >
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Or say it in a line"
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-white/35"
                style={{ color: palette.ink }}
                aria-label="Reply to the mentor"
              />
              {speech.supported && (
                <button type="button" className="text-[11px] uppercase tracking-[0.16em] opacity-80" onClick={speech.toggle} aria-pressed={speech.listening}>
                  {speech.listening ? "Listening" : "Mic"}
                </button>
              )}
              <button type="submit" className="text-[11px] uppercase tracking-[0.16em]" style={{ color: palette.accent }}>
                Send
              </button>
            </form>
          )}
        </div>
      )}

      {fieldOpen && critique && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end px-6" style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))", paddingTop: "max(1.2rem, env(safe-area-inset-top))", background: palette.bg }}>
          <p className="text-[11px] uppercase tracking-[0.22em]" style={{ color: palette.accent }}>Field card · {critique.scene.timeOfDay ?? "Next time"}</p>
          <ol className="bn-serif mt-6 space-y-4 text-[1.55rem] leading-[1.2]">
            {critique.reshootSteps.map((item, index) => (
              <li key={item.title}>{index + 1}. {item.title}</li>
            ))}
          </ol>
          <p className="mt-6 max-w-[16rem] text-sm opacity-75">{critique.scene.light}. {critique.topFix}</p>
          <button type="button" className="mt-8 text-left text-sm" style={{ color: palette.accent }} onClick={() => setFieldOpen(false)}>
            Back to the picture
          </button>
        </div>
      )}
      {profileOpen && (
        <div className="absolute inset-x-0 bottom-0 z-30 px-6 pt-8" style={{ paddingBottom: "max(1.4rem, env(safe-area-inset-bottom))", background: palette.bg }}>
          <p className="text-[11px] uppercase tracking-[0.22em]" style={{ color: palette.accent }}>How Blikra sees you</p>
          <p className="bn-serif mt-4 text-[1.45rem] leading-snug">The direct look is your strength.</p>
          <label className="mt-5 flex items-start gap-3 text-sm leading-relaxed">
            <input type="checkbox" checked={keepCenterHabit} onChange={(event) => setKeepCenterHabit(event.target.checked)} />
            <span>{keepCenterHabit ? "You keep the subject near the middle. Uncheck if that isn't you." : "I won't treat a centred subject as a habit."}</span>
          </label>
          {memory && keepCenterHabit && <p className="mt-4 text-sm opacity-80">{memory}</p>}
          <button type="button" className="mt-6 text-sm" style={{ color: palette.accent }} onClick={() => setProfileOpen(false)}>
            Close
          </button>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void beginFile(file);
      }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void beginFile(file);
      }} />
    </div>
  );
}
