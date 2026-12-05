// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, mount } from "../../test-utils/mount";
import { DuplicateSkills } from "./DuplicateSkills";
import { copiesToTrash } from "../../lib/duplicates";
import type { DuplicateSet } from "../../lib/tauri";

const api = vi.hoisted(() => ({
  findDuplicateSkills: vi.fn(),
  trashDuplicateCopy: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("../../lib/tauri", () => api);
vi.mock("sonner", () => ({ toast }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o && "count" in o ? `${key}:${o.count}` : key),
  }),
}));

const set: DuplicateSet = {
  name: "pdf",
  kind: "different_content",
  copies: [
    { path: "/lib/pdf", tool: "library", fingerprint: "a", modified_ms: 1 },
    { path: "/c/pdf", tool: "claude_code", fingerprint: "b", modified_ms: 2 },
    { path: "/x/pdf", tool: "codex", fingerprint: "c", modified_ms: 3 },
  ],
};

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const buttonWith = (node: HTMLElement, text: string) =>
  Array.from(node.querySelectorAll("button")).filter((b) => b.textContent?.includes(text));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("copiesToTrash", () => {
  it("never includes the library copy or the one kept", () => {
    expect(copiesToTrash(set, set.copies[1]).map((c) => c.path)).toEqual(["/x/pdf"]);
    expect(copiesToTrash(set, set.copies[0]).map((c) => c.path)).toEqual(["/c/pdf", "/x/pdf"]);
  });
});

describe("DuplicateSkills", () => {
  it("says so when there are no duplicates", async () => {
    api.findDuplicateSkills.mockResolvedValue([]);
    const node = mount(<DuplicateSkills />);
    await settle();
    expect(node.textContent).toContain("insights.duplicates.none");
  });

  it("reports a duplicate and, once confirmed, moves only the other agent copies to the trash", async () => {
    api.findDuplicateSkills.mockResolvedValueOnce([set]).mockResolvedValue([]);
    api.trashDuplicateCopy.mockResolvedValue("/trash/x");
    const node = mount(<DuplicateSkills />);
    await settle();

    expect(node.textContent).toContain("pdf");
    expect(node.textContent).toContain("insights.duplicates.different_content");

    // Keep the Claude Code copy (the first "keep this one" button; the library one says "keepLibrary").
    const keep = buttonWith(node, "insights.duplicates.keep").filter((b) => b.textContent === "insights.duplicates.keep");
    await act(async () => keep[0].click());
    expect(api.trashDuplicateCopy).not.toHaveBeenCalled(); // nothing moves before confirming

    const confirm = buttonWith(document.body, "insights.duplicates.confirmLabel");
    await act(async () => confirm[confirm.length - 1].click());
    await settle();

    expect(api.trashDuplicateCopy).toHaveBeenCalledTimes(1);
    expect(api.trashDuplicateCopy).toHaveBeenCalledWith("/x/pdf", "codex");
    expect(toast.success).toHaveBeenCalledWith("insights.duplicates.moved:1");
    expect(node.textContent).toContain("insights.duplicates.none");
  });
});
