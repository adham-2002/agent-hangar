// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ManagedSkill } from "../lib/tauri";
import { readSkillFile } from "../lib/tauri";
import { SkillDetailPanel } from "./SkillDetailPanel";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key}${JSON.stringify(opts)}` : key,
  }),
}));

const SKILL_MD = [
  "# Demo",
  "",
  "Read [the notes](./references/notes.md#top), run [the script](scripts/run.sh),",
  "try [a missing file](references/missing.md), [escape](../../outside.md)",
  "or visit [the site](https://example.com).",
].join("\n");

const FILES: Record<string, string> = {
  "references/notes.md": "# Notes\n\nBack to [the skill](../SKILL.md).",
  "scripts/run.sh": "#!/bin/sh\necho hi\n",
  "SKILL.md": SKILL_MD,
};

vi.mock("../lib/tauri", () => ({
  getSkillDocument: vi.fn(async (skillId: string) => ({
    skill_id: skillId,
    filename: "SKILL.md",
    content: SKILL_MD,
    central_path: "/fixture/demo",
  })),
  getSourceSkillDocument: vi.fn(() => new Promise(() => {})),
  getSkillSourceDiff: vi.fn(() => new Promise(() => {})),
  checkSkillDraft: vi.fn(async () => []),
  readSkillFile: vi.fn(async (_skillId: string, relativePath: string) => {
    const text = FILES[relativePath];
    if (text === undefined) throw new Error(`File not found in skill: ${relativePath}`);
    return { relative_path: relativePath, content_kind: "text", text };
  }),
}));
vi.mock("../context/AppContext", () => ({ useOptionalApp: () => null }));

const skill: ManagedSkill = {
  id: "demo", name: "demo", description: null, source_type: "local", source_ref: null,
  source_ref_resolved: null, source_subpath: null, source_branch: null,
  source_revision: null, remote_revision: null, update_status: "local_only",
  last_checked_at: null, last_check_error: null, central_path: "/fixture/demo",
  enabled: true, created_at: 0, updated_at: 0, status: "ok", targets: [],
  preset_ids: ["p1"], tags: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(readSkillFile).mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () =>
    root.render(<SkillDetailPanel skill={skill} onClose={() => {}} isActivePreset />)
  );
}

function link(text: string): HTMLAnchorElement {
  const found = [...document.body.querySelectorAll("a")].find((a) => a.textContent === text);
  expect(found, text).toBeDefined();
  return found!;
}

/** Clicks the link and reports whether the app took it over (cancelled navigation). */
async function click(text: string): Promise<boolean> {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  await act(async () => {
    link(text).dispatchEvent(event);
  });
  return event.defaultPrevented;
}

const viewer = () => document.body.querySelector("[data-testid='skill-file-viewer']");

async function back() {
  const button = [...viewer()!.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("mySkills.fileViewer.back")
  )!;
  await act(async () => button.click());
}

describe("SkillDetailPanel relative links in SKILL.md", () => {
  it("opens a relative markdown link inside the app, resolved within the skill", async () => {
    await render();
    expect(await click("the notes")).toBe(true);
    expect(readSkillFile).toHaveBeenCalledWith("demo", "references/notes.md");
    expect(viewer()?.textContent).toContain("references/notes.md");
    expect(viewer()?.querySelector("h1")?.textContent).toBe("Notes");
  });

  it("follows a link from the opened file relative to that file's folder", async () => {
    await render();
    await click("the notes");
    await click("the skill");
    expect(readSkillFile).toHaveBeenLastCalledWith("demo", "SKILL.md");
    expect(viewer()?.querySelector("h1")?.textContent).toBe("Demo");
  });

  it("shows a non-markdown file as plain text and goes back to SKILL.md", async () => {
    await render();
    await click("the script");
    expect(viewer()?.querySelector("pre")?.textContent).toContain("echo hi");
    await back();
    expect(viewer()).toBeNull();
    expect(link("the site")).toBeDefined();
  });

  it("reports a missing file and never reads outside the skill", async () => {
    await render();
    await click("a missing file");
    expect(viewer()?.textContent).toContain("mySkills.fileViewer.notFound");
    await back();

    await click("escape");
    expect(viewer()?.textContent).toContain("mySkills.fileViewer.notFound");
    expect(readSkillFile).not.toHaveBeenCalledWith("demo", expect.stringContaining("outside"));
  });

  it("leaves external links to the browser", async () => {
    await render();
    expect(await click("the site")).toBe(false);
    expect(readSkillFile).not.toHaveBeenCalled();
    expect(viewer()).toBeNull();
  });
});
