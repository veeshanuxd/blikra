import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCritique, resolveModel } from "../src/critique/engine";
import { PROMPT_VERSION, emptyExif, isExperienceLevel, type Critique, type CritiqueRequest, type ExperienceLevel, type ExifFacts } from "../src/critique/types";
import { scoreSpread } from "../src/critique/consistency";
import { readPhotoFactsFromBuffer } from "../src/app/read-exif";
import { prepareImageBuffer } from "../src/image/prepare-node";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_LEVEL: ExperienceLevel = "advanced";

interface ExpectedCase {
  file: string;
  subject?: string;
  intent: string | null;
  founder_score: number | null;
  notes: string;
  experienceLevel?: ExperienceLevel | null;
}

interface CliOptions {
  runs: number;
  level: ExperienceLevel | null;
  intent: string | null;
  photos: string[];
  dryRun: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    runs: Number(process.env.CALIBRATE_RUNS || 1),
    level: isExperienceLevel(process.env.CALIBRATE_LEVEL) ? process.env.CALIBRATE_LEVEL : null,
    intent: process.env.CALIBRATE_INTENT ?? null,
    photos: [],
    dryRun: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--runs") {
      options.runs = Number(next);
      index += 1;
    } else if (arg === "--level") {
      if (!isExperienceLevel(next)) throw new Error("--level must be beginner, intermediate, or advanced.");
      options.level = next;
      index += 1;
    } else if (arg === "--intent") {
      options.intent = next ?? "";
      index += 1;
    } else if (arg === "--photo") {
      if (!next) throw new Error("--photo needs a filename.");
      options.photos.push(next);
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!Number.isInteger(options.runs) || options.runs < 1 || options.runs > 10) {
    throw new Error("--runs must be a whole number from 1 to 10.");
  }
  return options;
}

function helpText(): string {
  return [
    "Score the calibration photographs with the same engine as /api/critique.",
    "",
    "  GEMINI_API_KEY=... npm run calibrate",
    "  GEMINI_API_KEY=... npm run calibrate -- --runs 3 --level beginner",
    "  GEMINI_API_KEY=... npm run calibrate -- --intent \"the light caught my eye\" --photo 04-vizsla-in-grass.jpg",
    "",
    "Options",
    "  --runs N        Repeat each photo N times (1-10) to see how stable the scores are. Default 1.",
    "  --level LEVEL   beginner, intermediate, or advanced. Default advanced. Tone only; scores use the same rubric.",
    "  --intent TEXT   Override the intent stored in calibration/expected.json for this run.",
    "  --photo FILE    Run one file from calibration/photos. Repeat the flag to choose several.",
    "  --dry-run       Read EXIF and write the plan. Does not call Gemini and does not need a key.",
    "",
    "Writes calibration/results/latest.json and calibration/results/latest.md,",
    "and a timestamped copy under calibration/results/runs/.",
  ].join("\n");
}

async function imageForModel(bytes: Uint8Array): Promise<string> {
  return (await prepareImageBuffer(bytes)).base64;
}

function buildRequest(input: {
  imageBase64: string;
  exif: ExifFacts;
  capturedAt: string | null;
  intent: string | null;
  level: ExperienceLevel;
}): CritiqueRequest {
  return {
    imageBase64: input.imageBase64,
    mimeType: "image/jpeg",
    experienceLevel: input.level,
    genreHint: null,
    exif: input.exif,
    gps: null,
    capturedAt: input.capturedAt,
    intent: input.intent,
    profile: {
      experienceLevel: input.level,
      loves: [],
      lovesNote: "",
      improve: [],
      improveNote: "",
      introSeen: true,
      keptChoices: [],
    },
  };
}

function critiqueBrief(critique: Critique) {
  return {
    promptVersion: critique.promptVersion,
    detectedGenre: critique.detectedGenre,
    genreConfidence: critique.genreConfidence,
    scores: critique.scores,
    overallScore: critique.overallScore,
    opening: critique.opening,
    categoryEvidence: critique.categoryEvidence,
    intentReflection: critique.intentReflection,
    topFix: critique.topFix,
    scene: critique.scene,
    reshootSteps: critique.reshootSteps,
    works: critique.works.map(({ title, observation, why, howToImprove }) => ({ title, observation, why, howToImprove })),
    improve: critique.improve.map(({ title, observation, why, howToImprove }) => ({ title, observation, why, howToImprove })),
  };
}

function markdown(report: {
  ranAt: string;
  model: string;
  level: ExperienceLevel;
  runs: number;
  intentOverride: string | null;
  dryRun: boolean;
  cases: Array<{
    file: string;
    subject?: string;
    intent: string | null;
    founder_score: number | null;
    notes: string;
    exif: ExifFacts;
    capturedAt: string | null;
    gpsPresent: boolean;
    error?: string;
    runs: ReturnType<typeof critiqueBrief>[];
  }>;
}): string {
  const lines: string[] = [];
  lines.push("# Blikra calibration");
  lines.push("");
  lines.push(`Run at ${report.ranAt}. Prompt ${PROMPT_VERSION}. Model ${report.model}.`);
  lines.push(`Level ${report.level} (this changes wording, not the score bands). ${report.runs} run${report.runs === 1 ? "" : "s"} per photo.`);
  if (report.intentOverride) lines.push(`Intent override: ${report.intentOverride}`);
  if (report.dryRun) lines.push("Dry run: photographs and camera data only. No critique was requested.");
  lines.push("");

  for (const item of report.cases) {
    lines.push(`## ${item.file}`);
    lines.push("");
    if (item.subject) lines.push(item.subject);
    lines.push("");
    lines.push(`Intent: ${item.intent || "(none)"}`);
    lines.push(`Founder score: ${item.founder_score ?? "(not set)"}`);
    if (item.notes) lines.push(`Notes: ${item.notes}`);
    const exif = [item.exif.camera, item.exif.lens, item.exif.focalLength, item.exif.aperture, item.exif.shutter, item.exif.iso ? `ISO ${item.exif.iso}` : null]
      .filter(Boolean)
      .join(" · ");
    lines.push(`Camera data: ${exif || "missing"}`);
    if (item.capturedAt) lines.push(`Capture time: ${item.capturedAt}`);
    lines.push(item.gpsPresent ? "GPS was in the file and was not sent." : "GPS: not in the file.");
    lines.push("");
    if (item.error) {
      lines.push(`Could not finish: ${item.error}`);
      lines.push("");
      continue;
    }
    if (item.runs.length === 0) {
      lines.push("No critique in this run.");
      lines.push("");
      continue;
    }
    lines.push("| Run | Overall | Framing | Composition | Lighting | Exposure | Genre | Confidence |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    item.runs.forEach((run, index) => {
      lines.push(`| ${index + 1} | ${run.overallScore} | ${run.scores.framing} | ${run.scores.composition} | ${run.scores.lighting} | ${run.scores.exposure} | ${run.detectedGenre} | ${run.genreConfidence} |`);
    });
    const overall = scoreSpread(item.runs.map((run) => run.overallScore));
    const framing = scoreSpread(item.runs.map((run) => run.scores.framing));
    const composition = scoreSpread(item.runs.map((run) => run.scores.composition));
    const lighting = scoreSpread(item.runs.map((run) => run.scores.lighting));
    const exposure = scoreSpread(item.runs.map((run) => run.scores.exposure));
    lines.push("");
    lines.push(`Spread across ${item.runs.length} run${item.runs.length === 1 ? "" : "s"}: overall ${overall.spread} (mean ${overall.mean}), framing ${framing.spread}, composition ${composition.spread}, lighting ${lighting.spread}, exposure ${exposure.spread}.`);
    const genres = new Set(item.runs.map((run) => run.detectedGenre));
    lines.push(genres.size === 1 ? `Genre agreed: ${[...genres][0]}.` : `Genre disagreed: ${[...genres].join(", ")}.`);
    if (typeof item.founder_score === "number") {
      const delta = Math.round((overall.mean - item.founder_score) * 10) / 10;
      lines.push(`Mean overall is ${delta >= 0 ? "+" : ""}${delta} versus the founder score of ${item.founder_score}.`);
    }
    const first = item.runs[0];
    lines.push("");
    lines.push(`Opening: ${first.opening}`);
    if (first.intentReflection) lines.push(`Against the intent: ${first.intentReflection}`);
    lines.push(`Top fix: ${first.topFix}`);
    lines.push(`Scene: ${first.scene.setting}; ${first.scene.light}${first.scene.timeOfDay ? `; ${first.scene.timeOfDay}` : ""}.`);
    if (first.scene.placeNote) lines.push(`Place note: ${first.scene.placeNote}`);
    lines.push("");
    lines.push("Reshoot this:");
    first.reshootSteps.forEach((step, index) => {
      lines.push(`${index + 1}. ${step.title} — ${step.detail}`);
    });
    lines.push("");
  }
  return lines.join("\n");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(helpText());
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!options.dryRun && !apiKey) {
    console.error("Set GEMINI_API_KEY and run: GEMINI_API_KEY=... npm run calibrate");
    console.error("Use --dry-run to check the photographs and camera data without calling the model.");
    process.exitCode = 1;
    return;
  }

  const expected = JSON.parse(await readFile(path.join(root, "calibration/expected.json"), "utf8")) as { cases: ExpectedCase[] };
  const selected = options.photos.length
    ? expected.cases.filter((item) => options.photos.includes(item.file))
    : expected.cases;
  const missingNames = options.photos.filter((file) => !expected.cases.some((item) => item.file === file));
  if (missingNames.length) {
    throw new Error(`Not listed in calibration/expected.json: ${missingNames.join(", ")}`);
  }

  const ranAt = new Date().toISOString();
  const cases = [];
  let failures = 0;

  for (const item of selected) {
    const level = options.level || (isExperienceLevel(item.experienceLevel) ? item.experienceLevel : DEFAULT_LEVEL);
    const intent = options.intent ?? item.intent;
    const filePath = path.join(root, "calibration/photos", item.file);
    let bytes: Buffer;
    try {
      bytes = await readFile(filePath);
    } catch {
      failures += 1;
      cases.push({
        file: item.file,
        subject: item.subject,
        intent,
        founder_score: item.founder_score,
        notes: item.notes,
        level,
        exif: emptyExif(),
        capturedAt: null,
        gpsPresent: false,
        error: `Missing file calibration/photos/${item.file}`,
        runs: [],
      });
      console.error(`Missing calibration/photos/${item.file}`);
      continue;
    }
    const facts = await readPhotoFactsFromBuffer(bytes);
    const record = {
      file: item.file,
      subject: item.subject,
      intent,
      founder_score: item.founder_score,
      notes: item.notes,
      level,
      exif: facts.exif,
      capturedAt: facts.capturedAt,
      gpsPresent: Boolean(facts.gps),
      runs: [] as ReturnType<typeof critiqueBrief>[],
      error: undefined as string | undefined,
    };
    if (!options.dryRun) {
      for (let run = 1; run <= options.runs; run += 1) {
        process.stdout.write(`${item.file} run ${run}/${options.runs}... `);
        try {
          const critique = await runCritique(
            buildRequest({
              imageBase64: await imageForModel(bytes),
              exif: facts.exif,
              capturedAt: facts.capturedAt,
              intent,
              level,
            }),
            { apiKey },
          );
          record.runs.push(critiqueBrief(critique));
          console.log(critique.overallScore);
        } catch (error) {
          failures += 1;
          record.error = error instanceof Error ? error.message : "The critique failed.";
          console.log("failed");
          break;
        }
      }
    } else {
      console.log(`${item.file}: ${facts.exif.camera || "no camera"} ${facts.exif.focalLength || ""} ${facts.exif.iso ? "ISO " + facts.exif.iso : ""}`.trim());
    }
    cases.push(record);
  }

  const model = resolveModel();
  const report = {
    promptVersion: PROMPT_VERSION,
    model,
    ranAt,
    dryRun: options.dryRun,
    options: {
      runs: options.runs,
      level: options.level || DEFAULT_LEVEL,
      intentOverride: options.intent,
    },
    cases,
  };
  const summary = markdown({
    ranAt,
    model,
    level: options.level || DEFAULT_LEVEL,
    runs: options.runs,
    intentOverride: options.intent,
    dryRun: options.dryRun,
    cases,
  });
  const stamp = ranAt.replace(/[:.]/g, "-");
  const runDir = path.join(root, "calibration/results/runs", stamp);
  await mkdir(runDir, { recursive: true });
  await mkdir(path.join(root, "calibration/results"), { recursive: true });
  await writeFile(path.join(runDir, "results.json"), JSON.stringify(report, null, 2));
  await writeFile(path.join(runDir, "summary.md"), summary);
  await writeFile(path.join(root, "calibration/results/latest.json"), JSON.stringify(report, null, 2));
  await writeFile(path.join(root, "calibration/results/latest.md"), summary);
  console.log(`\nWrote calibration/results/latest.md and calibration/results/runs/${stamp}/`);
  if (failures) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
