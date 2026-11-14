import React from "react";
import { Card } from "../ui/card";
import type { SceneContext } from "../../../critique/types";

export function CritiqueLead({
  opening,
  intentReflection,
  scene,
}: {
  opening: string;
  intentReflection: string | null;
  scene: SceneContext;
}) {
  const setting = scene.setting === "indoor" ? "Indoor" : scene.setting === "outdoor" ? "Outdoor" : "Setting unclear";
  const sceneLine = [setting, scene.light, scene.timeOfDay].filter(Boolean).join(" · ");

  return (
    <div className="space-y-3">
      {intentReflection && (
        <Card className="p-4 border border-white/5 bg-muted/10 shadow-none rounded-none space-y-2">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">What you were hoping for</p>
          <p className="text-sm leading-relaxed text-foreground">{intentReflection}</p>
        </Card>
      )}
      {opening && <p className="text-sm leading-relaxed text-foreground">{opening}</p>}
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">{sceneLine}</p>
      {scene.placeNote && <p className="text-xs text-muted-foreground leading-relaxed">{scene.placeNote}</p>}
    </div>
  );
}
