import type { Critique, ExifFacts, ExperienceLevel } from "../critique/types";

export interface StoredCritique {
  id: string;
  createdAt: string;
  localDate: string;
  imageDataUrl: string | null;
  exif: ExifFacts;
  capturedAt: string | null;
  experienceLevel: ExperienceLevel;
  intent: string | null;
  result: Critique;
  /** True for the built-in sample sittings. Real photos omit this. */
  sample?: boolean;
  sampleLabel?: string;
  /** The earlier photo this one was shot to answer. Real scores only. */
  comparedTo?: { overallScore: number; topFix: string } | null;
  /** Notes made on this phone so the flow can be tried. Not a real critique. */
  preview?: boolean;
}

const DB_NAME = "blikra";
const STORE = "critiques";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadHistory(): Promise<StoredCritique[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => {
      const rows = (request.result as StoredCritique[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveCritique(record: StoredCritique): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function clearHistory(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function deleteCritiques(ids: string[]): Promise<void> {
  if (typeof indexedDB === "undefined" || ids.length === 0) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const store = db.transaction(STORE, "readwrite").objectStore(STORE);
    let left = ids.length;
    for (const id of ids) {
      const request = store.delete(id);
      request.onsuccess = () => {
        left -= 1;
        if (left === 0) resolve();
      };
      request.onerror = () => reject(request.error);
    }
  });
}

export async function deleteCritique(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
