const KEY = "blikra.settings";

export interface AppSettings {
  readAloud: boolean;
  sharePlace: boolean;
  keepCenterHabit: boolean;
}

const EMPTY: AppSettings = {
  readAloud: false,
  sharePlace: false,
  keepCenterHabit: true,
};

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
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(settings));
}
