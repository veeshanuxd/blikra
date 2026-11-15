import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Critique, InstrumentId, Region } from "../critique/types";
import { copy, type SampleVoice } from "../copy/strings";
import type { Spot } from "./samples";
import { SeeingLayer } from "./SeeingLayer";
import { buildSitting } from "./sitting";
import { instrumentsFor } from "./script";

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
  centered,
  looking,
  failed,
  notice,
  spots,
  sampleId,
  onRetry,
  onNew,
  onHistory,
}: {
  photo: string;
  alt: string;
  critique: Critique | null;
  voice?: SampleVoice;
  centered: boolean;
  looking: boolean;
  failed: boolean;
  notice: string | null;
  spots: Spot[];
  sampleId?: string;
  onRetry: () => void;
  onNew: () => void;
  onHistory: () => void;
}) {
  const steps = useMemo(() => (critique ? buildSitting(critique, voice, sampleId) : []), [critique, voice, sampleId]);
  const [index, setIndex] = useState(0);
  const [compact, setCompact] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [purpose, setPurpose] = useState(false);
  const [full, setFull] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [crop, setCrop] = useState<Region>({ x: 0.08, y: 0.12, width: 0.84, height: 0.76 });
  const [saved, setSaved] = useState(false);
  const [tapNote, setTapNote] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fullRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [fit, setFit] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [fullFit, setFullFit] = useState({ left: 0, top: 0, width: 0, height: 0 });

  const ended = critique != null && index >= steps.length;
  const step = ended ? null : steps[index] ?? null;

  useEffect(() => {
    setIndex(0);
    setCompact(false);
    setWhyOpen(false);
    setAskOpen(false);
    setPurpose(false);
    setSaved(false);
    setTapNote(null);
    if (critique?.cropSuggestion) setCrop(critique.cropSuggestion);
  }, [critique]);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions & { focusVisible?: boolean });
  }, [index, critique]);

  useEffect(() => {
    const image = new Image();
    imageRef.current = image;
    const place = () => {
      if (stageRef.current && image.naturalWidth) setFit(fitBox(stageRef.current, image));
      if (fullRef.current && image.naturalWidth) setFullFit(fitBox(fullRef.current, image));
    };
    image.onload = place;
    image.src = photo;
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [photo, compact, full]);

  function go(next: number) {
    setWhyOpen(false);
    setAskOpen(false);
    setTapNote(null);
    setComparing(false);
    setIndex(next);
    const scroller = document.getElementById("advice");
    if (scroller) scroller.scrollTop = 0;
    setCompact(false);
  }

  function saveNotes() {
    const lines = (voice?.steps ?? critique?.reshootSteps ?? []).map((item, i) => `${i + 1}. ${item.title}. ${item.detail}`);
    localStorage.setItem("blikra.saved_notes", JSON.stringify({ at: new Date().toISOString(), lines }));
    setSaved(true);
    go(steps.length);
  }

  const marks = showAll && critique ? instrumentsFor(critique) : step?.instrument ? [step.instrument] : [];

  return (
    <div className="bn-sitting">
      <div className={`bn-stage${compact ? " is-compact" : ""}${step?.kind === "try" ? " is-try" : ""}`}>
        <div ref={stageRef} className="relative h-full w-full">
          {fit.width > 0 && (
            <button
              type="button"
              className="absolute"
              style={{ left: fit.left, top: fit.top, width: fit.width, height: fit.height }}
              aria-label={copy.guide.openPhoto}
              onClick={() => setFull(true)}
            >
              <img src={photo} alt={alt} className="h-full w-full object-fill" />
              {looking && (
                <>
                  <div className="bn-focus" aria-hidden="true" />
                  <div className="bn-scan" aria-hidden="true" />
                </>
              )}
              {critique && step && (step.instrument || step.ring) && !comparing && (
                <SeeingLayer
                  critique={critique}
                  instrument={step.instrument ?? "attention"}
                  crop={crop}
                  comparing={false}
                  reveal={1}
                  ring={step.ring}
                />
              )}
            </button>
          )}
        </div>
      </div>

      <div
        id="advice"
        className="bn-advice"
        onScroll={(event) => {
          const next = event.currentTarget.scrollTop > 28;
          if (next !== compact) setCompact(next);
        }}
      >
        {looking && <h2 className="bn-serif text-[1.7rem] leading-snug">{copy.looking}</h2>}
        {failed && (
          <>
            <h2 className="bn-serif text-[1.7rem] leading-snug">{copy.failed.title}</h2>
            {notice && <p className="mt-2 text-base leading-relaxed">{notice}</p>}
          </>
        )}
        {step && (
          <>
            <p className="text-base">{`Step ${index + 1} of ${steps.length}`}</p>
            <div className="mt-2 flex gap-2" aria-hidden="true">
              {steps.map((item, dot) => (
                <span key={item.kind + dot} className={dot === index ? "bn-dot is-on" : "bn-dot"} />
              ))}
            </div>
            <h2 ref={headingRef} tabIndex={-1} className="bn-serif mt-3 text-[1.7rem] leading-snug outline-none">
              {step.label}
            </h2>
            <p className="mt-2 text-base leading-relaxed">{tapNote ?? step.headline}</p>
            {!tapNote && <p className="mt-2 text-base leading-relaxed">{step.body}</p>}
            {whyOpen && step.why && <p className="mt-3 text-base leading-relaxed">{step.why}</p>}
            {purpose && step.kind === "improve" && <p className="mt-3 text-base leading-relaxed">{copy.trust.eyeLineNoted}</p>}
            {centered && step.kind === "improve" && (
              <p className="bn-callout mt-3 text-base leading-relaxed">{copy.beats.habit}</p>
            )}
            {step.kind === "try" && step.instrument === "crop" && (
              <div className="mt-4 flex flex-col gap-3">
                <button
                  type="button"
                  className={comparing ? "bn-btn bn-btn-primary w-full" : "bn-btn bn-btn-tonal w-full"}
                  aria-pressed={comparing}
                  onClick={() => setComparing((value) => !value)}
                >
                  {comparing ? copy.tools.compareOn : copy.tools.compare}
                </button>
                <div className="flex flex-col items-center gap-1">
                  <div className="bn-pad" role="group" aria-label="Move the frame">
                    {(
                      [
                        ["is-up", copy.tools.up, 0, -0.04, crop.y <= 0.001],
                        ["is-left", copy.tools.left, -0.04, 0, crop.x <= 0.001],
                        ["is-right", copy.tools.right, 0.04, 0, crop.x >= Math.max(0, 1 - crop.width) - 0.001],
                        ["is-down", copy.tools.down, 0, 0.04, crop.y >= Math.max(0, 1 - crop.height) - 0.001],
                      ] as const
                    ).map(([place, label, dx, dy, ended]) => (
                      <button
                        key={label}
                        type="button"
                        className={`bn-icon ${place}`}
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
                  <button type="button" className="bn-text" onClick={() => critique?.cropSuggestion && setCrop(critique.cropSuggestion)}>{copy.tools.reset}</button>
                </div>
              </div>
            )}
            {step.kind === "next" && (
              <ol className="mt-3 flex flex-col gap-3">
                {(voice?.steps ?? critique?.reshootSteps ?? []).map((item, itemIndex) => (
                  <li key={item.title} className="text-base leading-relaxed">
                    <span className="block">{itemIndex + 1}. {item.title}</span>
                    <span className="mt-1 block">{item.detail}</span>
                  </li>
                ))}
              </ol>
            )}
            {step.kind === "next" && voice?.camera && (
              <details className="mt-4">
                <summary className="bn-btn bn-btn-tonal">{copy.camera}</summary>
                <p className="mt-2 text-base leading-relaxed">{voice.camera}</p>
              </details>
            )}
            {askOpen && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {spots.map((spot) => (
                  <button key={spot.label} type="button" className="bn-btn bn-btn-tonal shrink-0" onClick={() => setTapNote(spot.note)}>{spot.label}</button>
                ))}
              </div>
            )}
            {step.secondaries.length > 0 && (
              <div className="mt-4 flex gap-2 overflow-x-auto">
                {step.secondaries.includes("why") && (
                  <button type="button" className="bn-text" aria-expanded={whyOpen} onClick={() => setWhyOpen((value) => !value)}>{copy.replies.why}</button>
                )}
                {step.secondaries.includes("ask") && spots.length > 0 && (
                  <button type="button" className="bn-text" aria-expanded={askOpen} onClick={() => setAskOpen((value) => !value)}>{copy.tools.ask}</button>
                )}
                {step.secondaries.includes("purpose") && (
                  <button type="button" className="bn-text" aria-pressed={purpose} onClick={() => setPurpose(true)}>{copy.tools.purpose}</button>
                )}
              </div>
            )}
          </>
        )}
        {ended && (
          <>
            <h2 ref={headingRef} tabIndex={-1} className="bn-serif text-[1.7rem] leading-snug outline-none">{copy.guide.endTitle}</h2>
            <p className="mt-3 text-base leading-relaxed">{saved ? copy.guide.saved : ""} {voice?.line ?? critique?.topFix}</p>
          </>
        )}
        <div className="sr-only" aria-live="polite">
          {step ? `Step ${index + 1} of ${steps.length}. ${step.label}. ${step.headline}` : ended ? copy.guide.endTitle : ""}
        </div>
      </div>

      <div className="bn-dock-bar">
        {failed && <button type="button" className="bn-btn bn-btn-primary w-full" onClick={onRetry}>{copy.failed.sample}</button>}
        {step && (
          <div className="flex gap-2">
            <button type="button" className="bn-btn bn-btn-tonal" onClick={() => (index === 0 ? onNew() : go(index - 1))}>{copy.back}</button>
            <button
              type="button"
              className="bn-btn bn-btn-primary"
              style={{ flex: 1, width: "auto" }}
              onClick={() => (step.kind === "next" ? saveNotes() : go(index + 1))}
            >
              {step.kind === "next" ? copy.guide.save : copy.guide.nextBtn}
            </button>
          </div>
        )}
        {ended && (
          <div className="flex flex-col gap-2">
            <button type="button" className="bn-btn bn-btn-tonal w-full" onClick={onHistory}>{copy.guide.past}</button>
            <button type="button" className="bn-btn bn-btn-primary w-full" onClick={onNew}>{copy.more.newPhoto}</button>
          </div>
        )}
      </div>

      {full && (
        <div className="bn-full" role="dialog" aria-modal="true" aria-label={alt}>
          <div ref={fullRef} className="relative min-h-0 flex-1">
            {fullFit.width > 0 && (
              <div className="absolute" style={{ left: fullFit.left, top: fullFit.top, width: fullFit.width, height: fullFit.height }}>
                <img src={photo} alt="" className="h-full w-full object-fill" />
                {critique && showAll && marks.map((item) => (
                  <SeeingLayer key={item} critique={critique} instrument={item as InstrumentId} crop={crop} comparing={false} reveal={1} />
                ))}
                {critique && !showAll && step && (
                  <SeeingLayer critique={critique} instrument={step.instrument ?? "attention"} crop={crop} comparing={false} reveal={1} ring={step.ring} />
                )}
              </div>
            )}
          </div>
          <div className="flex gap-2 p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
            <button type="button" className="bn-btn bn-btn-tonal" aria-pressed={showAll} onClick={() => setShowAll((value) => !value)}>{showAll ? copy.guide.hideMarks : copy.guide.showAll}</button>
            <button type="button" className="bn-btn bn-btn-primary" style={{ flex: 1, width: "auto" }} onClick={() => setFull(false)}>{copy.close}</button>
          </div>
        </div>
      )}
    </div>
  );
}
