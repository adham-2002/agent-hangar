// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, mount } from "../test-utils/mount";
import type { ManagedSkill } from "../lib/tauri";

// A plain function, not vi.fn(): vitest's own tracking of a rejected promise a
// vi.fn returns surfaces as an unhandled rejection that fails the test, even
// though the hook handles it.
type Answer = Record<string, number | null>;
const backend = vi.hoisted(() => ({
  calls: [] as string[][],
  impl: (async () => ({})) as (ids: string[]) => Promise<Answer>,
}));
vi.mock("../lib/tauri", () => ({
  getSkillsCommitsBehind: (ids: string[]) => {
    backend.calls.push(ids);
    return backend.impl(ids);
  },
}));

import { skillsWithGitUpdate, useCommitsBehind } from "./useCommitsBehind";

const skill = (id: string, source_type: string, update_status: string) =>
  ({ id, source_type, update_status }) as unknown as ManagedSkill;

function Probe({ skills }: { skills: ManagedSkill[] }) {
  const behind = useCommitsBehind(skills);
  return <p data-testid="out">{JSON.stringify(behind)}</p>;
}

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });

beforeEach(() => {
  backend.calls.length = 0;
  backend.impl = async () => ({});
});
afterEach(cleanup);

describe("skillsWithGitUpdate", () => {
  it("keeps only Git-backed skills with an update, in a stable order", () => {
    const ids = skillsWithGitUpdate([
      skill("b", "git", "update_available"),
      skill("a", "skillssh", "update_available"),
      skill("c", "git", "up_to_date"),
      skill("d", "local", "update_available"),
    ]);
    expect(ids).toEqual(["a", "b"]);
  });
});

describe("useCommitsBehind", () => {
  it("shows what the backend counted", async () => {
    backend.impl = async () => ({ a: 12, b: null });
    const node = mount(<Probe skills={[skill("a", "git", "update_available"), skill("b", "git", "update_available")]} />);
    await flush();
    expect(backend.calls).toEqual([["a", "b"]]);
    expect(node.textContent).toBe('{"a":12,"b":null}');
  });

  it("asks nothing when no skill has an update", async () => {
    mount(<Probe skills={[skill("a", "git", "up_to_date")]} />);
    await flush();
    expect(backend.calls).toEqual([]);
  });

  it("does not ask again when the skill list re-renders with the same updates", async () => {
    backend.impl = async () => ({ a: 3 });
    mount(<Probe skills={[skill("a", "git", "update_available")]} />);
    await flush();
    mount(<Probe skills={[skill("a", "git", "update_available")]} />);
    await flush();
    expect(backend.calls).toHaveLength(1);
  });

  it("falls back to no numbers when the lookup fails", async () => {
    backend.impl = () => Promise.reject(new Error("offline"));
    const node = mount(<Probe skills={[skill("a", "git", "update_available")]} />);
    await flush();
    expect(node.textContent).toBe("{}");
  });
});
