import type { Critique, ExifFacts } from "../critique/types";
import data from "./samples.json";

export interface Spot {
  label: string;
  x: number;
  y: number;
  note: string;
}

export interface SamplePhoto {
  id: string;
  image: string;
  label: string;
  alt: string;
  centered: boolean;
  exif: ExifFacts;
  capturedAt: string | null;
  describe: Record<string, string>;
  spots: Spot[];
  critique: Critique;
}

export const SAMPLES: SamplePhoto[] = data.samples as unknown as SamplePhoto[];

export const VIZSLA = SAMPLES.find((item) => item.id === "04") ?? SAMPLES[0];

export function sampleById(id: string): SamplePhoto | undefined {
  return SAMPLES.find((item) => item.id === id);
}
