/** Copy a legacy localStorage value into the current key when the new key is empty. */
export function migrateStoredValue(storage: Pick<Storage, "getItem" | "setItem">, key: string, legacyKeys: string[]): string {
  const current = storage.getItem(key);
  if (current) return current;
  for (const legacy of legacyKeys) {
    const value = storage.getItem(legacy);
    if (value) {
      storage.setItem(key, value);
      return value;
    }
  }
  return "";
}
