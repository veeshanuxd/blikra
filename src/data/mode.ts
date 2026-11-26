/** Change this one word to "live" when the critique key is set. */
export const DATA_MODE = "mock" as "mock" | "live";

export type DataMode = "mock" | "live";

const SESSION_KEY = "blikra.dataMode";

export function readSessionMode(): DataMode | null {
  if (typeof sessionStorage === "undefined") return null;
  const value = sessionStorage.getItem(SESSION_KEY);
  return value === "live" || value === "mock" ? value : null;
}

export function writeSessionMode(mode: DataMode): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(SESSION_KEY, mode);
}

/** Env flag, then ?preview=1 or ?live=1, then a session choice, then DATA_MODE. */
export function resolveDataMode(search = "", session: DataMode | null = null): DataMode {
  const fromEnv = typeof import.meta !== "undefined"
    ? (import.meta as unknown as { env?: { VITE_DATA_SOURCE?: string } }).env?.VITE_DATA_SOURCE
    : undefined;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("preview") === "1") return "mock";
  if (params.get("live") === "1") return "live";
  if (session) return session;
  if (fromEnv === "live") return "live";
  if (fromEnv === "mock") return "mock";
  return DATA_MODE;
}
