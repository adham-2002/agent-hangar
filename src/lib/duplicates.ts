import type { DuplicateCopy, DuplicateSet } from "./tauri";

/** The `tool` value of a copy that lives in the library itself. */
export const LIBRARY = "library";

/** Copies of a skill that may be moved to the trash when `keep` stays. The
 *  library copy is never one of them. */
export function copiesToTrash(set: DuplicateSet, keep: DuplicateCopy): DuplicateCopy[] {
  return set.copies.filter((c) => c.path !== keep.path && c.tool !== LIBRARY);
}
