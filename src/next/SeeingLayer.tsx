import React from "react";
import type { Critique, InstrumentId, Region } from "../critique/types";
import { instrumentsFor } from "./script";

export function SeeingLayer({
  critique,
  instrument,
  crop,
  comparing,
  reveal,
  ring = null,
}: {
  critique: Critique;
  instrument: InstrumentId;
  crop: Region;
  comparing: boolean;
  reveal: number;
  ring?: Region | null;
}) {
  if (comparing || reveal < 0) return null;
  const seeing = critique.seeing;
  const subject = seeing?.subject ?? { x: 0.15, y: 0.2, width: 0.7, height: 0.6 };
  const attention = seeing?.attention ?? [];
  const path = attention.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x * 100} ${point.y * 100}`).join(" ");
  const eye = critique.works[0]?.region;
  const eyeY = eye ? (eye.y + eye.height / 2) * 100 : 42;
  const light = seeing?.light.degrees ?? 20;
  const radians = ((light - 90) * Math.PI) / 180;
  const targetX = (subject.x + subject.width / 2) * 100;
  const targetY = (subject.y + subject.height / 2) * 100;
  const reach = 36;
  const lx = Math.min(96, Math.max(4, targetX + Math.cos(radians) * reach));
  const ly = Math.min(96, Math.max(4, targetY + Math.sin(radians) * reach));
  const horizonY = (seeing?.horizonY ?? 0.5) * 100;

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {!ring && instrument === "separation" && (
        <>
          <defs>
            <mask id="bn-subject">
              <rect width="100" height="100" fill="white" />
              <rect x={subject.x * 100} y={subject.y * 100} width={subject.width * 100} height={subject.height * 100} rx="4" fill="black" />
            </mask>
          </defs>
          <rect width="100" height="100" fill="rgba(0,0,0,0.5)" mask="url(#bn-subject)" />
        </>
      )}
      {!ring && instrument === "attention" && path && (
        <>
          <path className="bn-draw" d={path} fill="none" stroke="rgba(255,250,244,0.85)" strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
          {attention.map((point) => (
            <circle key={`${point.x}-${point.y}`} cx={point.x * 100} cy={point.y * 100} r={1.1 + point.weight} fill="rgba(255,250,244,0.9)" />
          ))}
        </>
      )}
      {(instrument === "eye-line" || instrument === "gaze") && (
        <line className="bn-draw" x1="6" y1={eyeY} x2="94" y2={eyeY} stroke="rgba(255,250,244,0.9)" strokeWidth="0.45" vectorEffect="non-scaling-stroke" />
      )}
      {!ring && instrument === "thirds" && (
        <g stroke="rgba(255,250,244,0.45)" strokeWidth="0.3" vectorEffect="non-scaling-stroke">
          <line x1="33.3" y1="0" x2="33.3" y2="100" />
          <line x1="66.6" y1="0" x2="66.6" y2="100" />
          <line x1="0" y1="33.3" x2="100" y2="33.3" />
          <line x1="0" y1="66.6" x2="100" y2="66.6" />
        </g>
      )}
      {!ring && instrument === "horizon" && (
        <line className="bn-draw" x1="0" y1={horizonY + (critique.horizonTiltDeg ?? 0)} x2="100" y2={horizonY - (critique.horizonTiltDeg ?? 0)} stroke="rgba(255,250,244,0.9)" strokeWidth="0.45" vectorEffect="non-scaling-stroke" />
      )}
      {!ring && instrument === "light" && (
        <g stroke="rgba(255,250,244,0.9)" fill="none" strokeWidth="0.6" vectorEffect="non-scaling-stroke">
          <line className="bn-draw" x1={lx} y1={ly} x2={targetX} y2={targetY} />
          <circle cx={lx} cy={ly} r="1.6" fill="rgba(255,250,244,0.9)" />
        </g>
      )}
      {ring && (
        <ellipse
          className="bn-draw"
          cx={(ring.x + ring.width / 2) * 100}
          cy={(ring.y + ring.height / 2) * 100}
          rx={Math.max((ring.width / 2) * 100, 4)}
          ry={Math.max((ring.height / 2) * 100, 4)}
          fill="none"
          stroke="rgba(255,250,244,0.92)"
          strokeWidth="0.6"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {!ring && instrument === "crop" && (
        <rect
          x={crop.x * 100}
          y={crop.y * 100}
          width={crop.width * 100}
          height={crop.height * 100}
          fill="none"
          stroke="rgba(255,250,244,0.92)"
          strokeWidth="0.55"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export function defaultInstrument(critique: Critique): InstrumentId {
  return instrumentsFor(critique)[0] ?? "attention";
}
