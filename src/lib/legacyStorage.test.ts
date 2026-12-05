import { describe, expect, it } from "vitest";
import { adoptLegacyStorageKeys } from "./legacyStorage";

function fakeStorage(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("adoptLegacyStorageKeys", () => {
  it("moves a value saved under an old key to the new key", () => {
    const storage = fakeStorage({
      "skills-manager.skillViewMode": "list",
      "skills-manager:tool-order": '["codex","claude_code"]',
    });
    adoptLegacyStorageKeys(storage);
    expect(Object.fromEntries(storage.data)).toEqual({
      "agent-hangar.skillViewMode": "list",
      "agent-hangar:tool-order": '["codex","claude_code"]',
    });
  });

  it("never overwrites a value already saved under the new key", () => {
    const storage = fakeStorage({
      "skills-manager.skillViewMode": "list",
      "agent-hangar.skillViewMode": "grid",
    });
    adoptLegacyStorageKeys(storage);
    expect(Object.fromEntries(storage.data)).toEqual({ "agent-hangar.skillViewMode": "grid" });
  });

  it("does nothing when nothing was saved, and survives a storage that throws", () => {
    const empty = fakeStorage({});
    adoptLegacyStorageKeys(empty);
    expect(empty.data.size).toBe(0);

    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(() => adoptLegacyStorageKeys(broken)).not.toThrow();
  });
});
