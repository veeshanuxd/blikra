const KEY = "blikra.settings";

export interface AppSettings {
  readAloud: boolean;
  sharePlace: boolean;
  keepCenterHabit: boolean;
  placeAsked: boolean;
  /** Null follows the default: off. A saved true or false is the person's choice. */
  largeText: boolean | null;
  /** Null follows prefers-contrast. */
  higherContrast: boolean | null;
  /** Null follows prefers-reduced-motion. */
  reduceMotion: boolean | null;
}

const EMPTY: AppSettings = {
  readAloud: false,
  sharePlace: false,
  keepCenterHabit: true,
  placeAsked: false,
  largeText: null,
  higherContrast: null,
  reduceMotion: null,
};

function choice(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  return null;
}

export function loadSettings(): AppSettings {
  if (typeof localStorage === "undefined") return { ...EMPTY };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const value = JSON.parse(raw) as Partial<AppSettings>;
    return {
      readAloud: value.readAloud === true,
      sharePlace: value.sharePlace === true,
      keepCenterHabit: value.keepCenterHabit !== false,
      placeAsked: value.placeAsked === true,
      largeText: choice(value.largeText),
      higherContrast: choice(value.higherContrast),
      reduceMotion: choice(value.reduceMotion),
    };
  } catch {
    return { ...EMPTY };
  }
}

/** What the screen should do. A saved choice wins. Otherwise follow the system. */
export function resolvedA11y(
  settings: AppSettings,
  system: { contrast: boolean; motion: boolean },
): { largeText: boolean; contrast: boolean; motion: boolean } {
  return {
    largeText: settings.largeText === true,
    contrast: settings.higherContrast === null ? system.contrast : settings.higherContrast,
    motion: settings.reduceMotion === null ? system.motion : settings.reduceMotion,
  };
}

export function saveSettings(settings: AppSettings): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(settings));
}
