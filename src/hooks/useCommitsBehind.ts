import { useEffect, useMemo, useState } from "react";
import * as api from "../lib/tauri";
import type { ManagedSkill } from "../lib/tauri";

const NONE: Record<string, number | null> = {};

/** Skills worth asking about: Git-backed, with an update the last check found. */
export function skillsWithGitUpdate(skills: ManagedSkill[]): string[] {
  return skills
    .filter(
      (s) =>
        s.update_status === "update_available" &&
        (s.source_type === "git" || s.source_type === "skillssh")
    )
    .map((s) => s.id)
    .sort();
}

/**
 * How many commits behind its source each Git skill with an update is, keyed
 * by skill id. Empty until the answer arrives, and when the lookup fails: the
 * "Update" badge is shown either way, the number only adds to it.
 */
export function useCommitsBehind(skills: ManagedSkill[]): Record<string, number | null> {
  const key = useMemo(() => skillsWithGitUpdate(skills).join(","), [skills]);
  // The answer is stored with the key it was asked for, so one that arrives
  // late, or for skills that are no longer outdated, is never shown.
  const [answer, setAnswer] = useState<{ key: string; counts: Record<string, number | null> }>({
    key: "",
    counts: NONE,
  });

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void (async () => {
      let counts: Record<string, number | null> = NONE;
      try {
        counts = await api.getSkillsCommitsBehind(key.split(","));
      } catch {
        // The badge reads "Update" without a number; nothing to report.
      }
      if (!cancelled) setAnswer({ key, counts });
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  return answer.key === key ? answer.counts : NONE;
}
