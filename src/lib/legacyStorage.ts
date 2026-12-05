// Preferences saved by builds from before the app was called Agent Hangar sit
// under the old key names. They are copied to the new names once, so nobody
// loses their view mode, sort order or dismissed hints. These old names are the
// only place in the app that still spells the previous name.
const RENAMES: ReadonlyArray<readonly [string, string]> = [
  ["skills-manager.skillViewMode", "agent-hangar.skillViewMode"],
  ["skills-manager.presetFilterMode", "agent-hangar.presetFilterMode"],
  ["skills-manager.viewedPresetId", "agent-hangar.viewedPresetId"],
  ["skills-manager.viewedScenarioId", "agent-hangar.viewedScenarioId"],
  ["skills-manager.projectAddCalloutDismissed", "agent-hangar.projectAddCalloutDismissed"],
  ["skills-manager:tool-order", "agent-hangar:tool-order"],
  ["skills-manager:lobster-tool-order", "agent-hangar:lobster-tool-order"],
];

/** Moves each old key's value to its new key, never overwriting a value already saved under the new name. */
export function adoptLegacyStorageKeys(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): void {
  for (const [oldKey, newKey] of RENAMES) {
    try {
      const value = storage.getItem(oldKey);
      if (value === null) continue;
      if (storage.getItem(newKey) === null) storage.setItem(newKey, value);
      storage.removeItem(oldKey);
    } catch {
      // Storage can be blocked or full; the preference then starts from its default.
    }
  }
}
