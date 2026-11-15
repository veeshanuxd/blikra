import React from "react";

function polar(cx: number, cy: number, radius: number, degrees: number): [number, number] {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)];
}

const CX = 100;
const CY = 100;
const OUTER = 72;
const INNER = 30;
const TWIST = 18;

const innerPoints = Array.from({ length: 6 }, (_, index) => polar(CX, CY, INNER, index * 60 + TWIST));
const opening = `${innerPoints.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`).join(" ")} Z`;
const bladeEdges = innerPoints.map(([x1, y1], index) => {
  const [x2, y2] = polar(CX, CY, OUTER, index * 60);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`;
});

export function SplashScreen() {
  return (
    <div className="relative flex h-[100dvh] min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-black text-white">
      <div className="flex flex-col items-center">
        <svg
          viewBox="0 0 200 200"
          className="h-[148px] w-[148px]"
          aria-hidden="true"
          style={{ filter: "drop-shadow(0 0 10px rgba(214, 204, 255, 0.9)) drop-shadow(0 0 28px rgba(150, 120, 255, 0.55))" }}
        >
          <defs>
            <filter id="blikra-aperture-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g
            fill="none"
            stroke="white"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            filter="url(#blikra-aperture-glow)"
          >
            <circle cx={CX} cy={CY} r={OUTER} />
            <path d={opening} />
            {bladeEdges.map((path) => (
              <path key={path} d={path} />
            ))}
          </g>
        </svg>
        <p
          className="mt-8 font-medium uppercase text-white"
          style={{
            fontSize: "1.65rem",
            letterSpacing: "0.46em",
            paddingLeft: "0.46em",
            lineHeight: 1,
          }}
        >
          Blikra
        </p>
      </div>
      <div className="absolute bottom-16 flex space-x-1.5">
        {[0, 1, 2].map((dot) => (
          <div
            key={dot}
            className="h-2 w-2 animate-pulse rounded-full bg-white/40"
            style={{ animationDelay: `${dot * 200}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
