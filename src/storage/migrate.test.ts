import assert from "node:assert/strict";
import test from "node:test";
import { migrateStoredValue } from "./migrate";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem(key: string) {
      return key in data ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
  };
}

test("a legacy Gemini key is copied into the Blikra key", () => {
  const storage = memoryStorage({ gemini_api_key: "legacy-key" });
  const value = migrateStoredValue(storage, "blikra.gemini_api_key", ["gemini_api_key"]);
  assert.equal(value, "legacy-key");
  assert.equal(storage.data["blikra.gemini_api_key"], "legacy-key");
  assert.equal(storage.data.gemini_api_key, "legacy-key");
});

test("an existing Blikra key is left untouched", () => {
  const storage = memoryStorage({ "blikra.gemini_api_key": "current", gemini_api_key: "legacy-key" });
  const value = migrateStoredValue(storage, "blikra.gemini_api_key", ["gemini_api_key"]);
  assert.equal(value, "current");
  assert.equal(storage.data["blikra.gemini_api_key"], "current");
});
