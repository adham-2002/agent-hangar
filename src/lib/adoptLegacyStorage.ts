// Imported first by main.tsx, so the old key names are adopted before any
// screen reads its saved preferences.
import { adoptLegacyStorageKeys } from "./legacyStorage";

try {
  adoptLegacyStorageKeys(localStorage);
} catch {
  // No usable storage: nothing to adopt.
}
