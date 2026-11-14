import React from "react";
import { ChevronLeft, Mic } from "lucide-react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import type { ExperienceLevel } from "../../../critique/types";
import { useSpeechInput } from "../../speech";

const INTENT_CHIPS = [
  "The light caught my eye",
  "I wanted to show a mood",
  "I was trying to tell a small story",
  "Not sure, I just liked it",
];

const LOVE_CHIPS = ["People", "Streets", "Landscapes", "Small details", "The light itself", "Still finding out"];
const IMPROVE_CHIPS = ["Noticing light", "What to leave out", "Timing", "Getting closer", "Not sure yet"];

function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-2 text-left text-xs border transition-colors ${
        selected ? "bg-foreground text-background border-foreground" : "bg-transparent text-foreground border-white/15 hover:border-white/40"
      }`}
    >
      {label}
    </button>
  );
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export interface IntentStepProps {
  mode: "intro" | "quick";
  photoUrl: string;
  intentChips: string[];
  intentNote: string;
  experienceLevel: ExperienceLevel;
  loves: string[];
  improve: string[];
  hasGps: boolean;
  shareLocation: boolean;
  onIntentChips: (chips: string[]) => void;
  onIntentNote: (note: string) => void;
  onExperience: (level: ExperienceLevel) => void;
  onLoves: (values: string[]) => void;
  onImprove: (values: string[]) => void;
  onShareLocation: (value: boolean) => void;
  onContinue: () => void;
  onSkipQuestions: () => void;
  onBack: () => void;
}

export function IntentStep({
  mode,
  photoUrl,
  intentChips,
  intentNote,
  experienceLevel,
  loves,
  improve,
  hasGps,
  shareLocation,
  onIntentChips,
  onIntentNote,
  onExperience,
  onLoves,
  onImprove,
  onShareLocation,
  onContinue,
  onSkipQuestions,
  onBack,
}: IntentStepProps) {
  const [noteOpen, setNoteOpen] = React.useState(mode === "intro");
  const speech = useSpeechInput((transcript) => {
    onIntentNote(intentNote ? `${intentNote.trim()} ${transcript}` : transcript);
    setNoteOpen(true);
  });

  const locationOptIn = hasGps ? (
    <label className="flex items-start gap-3 border border-white/10 p-3 cursor-pointer">
      <input
        type="checkbox"
        className="mt-1"
        checked={shareLocation}
        onChange={(event) => onShareLocation(event.target.checked)}
      />
      <span className="text-xs leading-relaxed text-muted-foreground">
        <span className="block text-foreground mb-1">Use the place only for the light</span>
        This photo remembers where it was made. I can use that to talk about the sun, and I won't show the exact spot. Leave this off and the place stays on your device.
      </span>
    </label>
  ) : null;

  const noteFields = (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {INTENT_CHIPS.map((chip) => (
          <Chip key={chip} label={chip} selected={intentChips.includes(chip)} onClick={() => onIntentChips(toggle(intentChips, chip))} />
        ))}
      </div>
      <div className="relative">
        <Textarea
          value={intentNote}
          onChange={(event) => onIntentNote(event.target.value)}
          placeholder="Or say it in your own words. A sentence is enough."
          className="min-h-24 pr-12 rounded-none bg-white/[0.02] border-white/10"
        />
        {speech.supported && (
          <button
            type="button"
            aria-label={speech.listening ? "Stop voice input" : "Speak your intention"}
            onClick={speech.toggle}
            className={`absolute bottom-2 right-2 w-8 h-8 flex items-center justify-center border ${
              speech.listening ? "bg-foreground text-background border-foreground" : "border-white/20 text-foreground"
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {speech.error && <p className="text-xs text-muted-foreground">{speech.error}</p>}
    </div>
  );

  return (
    <div className="px-5 pt-2 pb-8 space-y-5">
      <div className="flex items-center space-x-3">
        <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={onBack}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <h2 className="font-semibold text-sm uppercase tracking-wider">{mode === "intro" ? "Before we look" : "This photograph"}</h2>
      </div>

      <div className="w-full h-44 overflow-hidden border border-white/10 bg-neutral-900">
        <img src={photoUrl} alt="Photograph waiting for critique" className="w-full h-full object-cover" />
      </div>

      {mode === "intro" ? (
        <>
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">A first sitting</p>
            <h3 className="text-base font-semibold tracking-wide">Tell me what you were hoping for, if you want to.</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              There's no wrong answer, and you can skip every question. I'll still look at the picture and start with what is already working.
            </p>
          </div>
          {noteFields}
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">How familiar does this feel?</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["beginner", "New to it"],
                  ["intermediate", "I practice"],
                  ["advanced", "It's a craft"],
                ] as const
              ).map(([level, label]) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => onExperience(level)}
                  className={`h-11 text-xs uppercase tracking-wider border ${
                    experienceLevel === level ? "bg-foreground text-background border-foreground" : "border-white/15"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">This changes how I talk, not the score.</p>
          </div>
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">What do you love pointing a camera at?</p>
            <div className="flex flex-wrap gap-2">
              {LOVE_CHIPS.map((chip) => (
                <Chip key={chip} label={chip} selected={loves.includes(chip)} onClick={() => onLoves(toggle(loves, chip))} />
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">What do you want to get better at?</p>
            <div className="flex flex-wrap gap-2">
              {IMPROVE_CHIPS.map((chip) => (
                <Chip key={chip} label={chip} selected={improve.includes(chip)} onClick={() => onImprove(toggle(improve, chip))} />
              ))}
            </div>
          </div>
          {locationOptIn}
          <div className="space-y-2">
            <Button variant="leicaSolid" className="w-full h-12 uppercase tracking-widest text-xs font-semibold" onClick={onContinue}>
              Look at this photo
            </Button>
            <Button variant="ghost" className="w-full text-xs uppercase tracking-wider text-muted-foreground" onClick={onSkipQuestions}>
              Skip the questions
            </Button>
          </div>
        </>
      ) : (
        <>
          <Button variant="leicaSolid" className="w-full h-12 uppercase tracking-widest text-xs font-semibold" onClick={onContinue}>
            See the critique
          </Button>
          <button
            type="button"
            className="w-full text-left border border-white/10 px-3 py-3 text-xs uppercase tracking-widest text-muted-foreground"
            onClick={() => setNoteOpen((open) => !open)}
          >
            {noteOpen ? "Hide the note" : "Add what you were hoping for"}
          </button>
          {noteOpen && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground leading-relaxed">Optional. A few words help me judge the picture against what you were trying to do.</p>
              {noteFields}
              {locationOptIn}
            </div>
          )}
          {!noteOpen && locationOptIn}
        </>
      )}
    </div>
  );
}
