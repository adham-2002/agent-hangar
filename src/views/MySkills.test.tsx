// @vitest-environment jsdom
// Adapted from upstream skills-manager's MySkills.test.tsx (xingkongliang/skills-manager).
// Commands are mocked at `invoke`, so the real api wrappers run and each test can
// pin exactly which backend writes a click sends. These guard the screen's deploy
// (preset on/off) and delete behaviour against accidental changes.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, cleanup } from "../test-utils/mount";
import type { ManagedSkill } from "../lib/tauri";
import { MySkills } from "./MySkills";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), openDetail: vi.fn(), dialogOpen: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.dialogOpen }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  // Agent Hangar keeps the viewed preset in the URL (lib/presetRoute).
  useLocation: () => ({ pathname: "/my-skills", search: "?preset=preset" }),
}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), message: vi.fn() }),
}));
vi.mock("../components/SkillDetailPanel", () => ({ SkillDetailPanel: () => null }));
vi.mock("../context/AppContext", () => ({ useApp: () => app, useOptionalApp: () => null }));

function skill(id: string, overrides: Partial<ManagedSkill> = {}): ManagedSkill {
  return {
    // One source per skill, so the list shows plain rows rather than a pack.
    id, name: id, description: id, source_type: "git", source_ref: `https://example.com/${id}`,
    source_ref_resolved: null, source_subpath: null, source_branch: null,
    source_revision: null, remote_revision: null, update_status: "update_available",
    last_checked_at: null, last_check_error: null, central_path: `/fixture/${id}`,
    enabled: true, created_at: 0, updated_at: 0, status: "ok", targets: [],
    preset_ids: ["preset"], tags: [],
    ...overrides,
  };
}

const app = {
  viewedPreset: { id: "preset", name: "Test" }, activePreset: { id: "preset" },
  setViewedPresetId: vi.fn(), presets: [],
  managedSkills: [skill("alpha"), skill("beta")] as ManagedSkill[],
  tools: [], projects: [], detailSkillId: null,
  openSkillDetailById: mocks.openDetail, closeSkillDetail: vi.fn(),
  refreshPresets: vi.fn(async () => {}), refreshManagedSkills: vi.fn(async () => {}),
  refreshTools: vi.fn(async () => {}), refreshProjects: vi.fn(async () => {}),
};

beforeEach(() => {
  vi.clearAllMocks();
  app.managedSkills = [skill("alpha"), skill("beta")];
  mocks.invoke.mockImplementation(async (cmd: string) => {
    if (cmd === "get_settings" || cmd === "git_backup_status") return null;
    if (cmd === "delete_managed_skill") return { deleted: 1, failed: [], errors: [], left_behind: [] };
    return [];
  });
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

async function render(mode: "grid" | "list" = "list") {
  localStorage.setItem("skills-manager.skillViewMode", mode);
  const node = mount(<MySkills />);
  await act(async () => {});
  return node;
}

async function click(element: HTMLElement) {
  await act(async () => element.click());
  await act(async () => {});
}

const buttonsWithText = (node: HTMLElement, text: string) =>
  Array.from(node.querySelectorAll<HTMLButtonElement>("button")).filter((b) => b.textContent === text);

/** The commands sent, ignoring the read-only ones the screen polls on mount. */
function writes() {
  const reads = /^(get_|list_|check_|git_backup_status|git_backup_pending_conflicts|scan_|read_)/;
  return mocks.invoke.mock.calls.filter(([cmd]) => !reads.test(String(cmd)));
}

function rowOf(node: HTMLElement, name: string): HTMLElement {
  const title = Array.from(node.querySelectorAll<HTMLElement>("h3")).find((h) => h.textContent === name);
  expect(title, name).toBeDefined();
  return title!.closest<HTMLElement>('[role="button"]')!;
}

describe("MySkills delete", () => {
  it("does not send writes or remove a skill when deletion is declined", async () => {
    const node = await render();
    await click(node.querySelector<HTMLElement>('[aria-label="mySkills.moreActions"]')!);
    await click(buttonsWithText(node, "common.delete")[0]);
    expect(node.textContent).toContain("mySkills.deleteConfirm");
    mocks.invoke.mockClear();
    await click(buttonsWithText(node, "common.cancel")[0]);
    expect(node.textContent).not.toContain("mySkills.deleteConfirm");
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(node.querySelectorAll('[aria-label="mySkills.moreActions"]')).toHaveLength(2);
    expect(mocks.openDetail).not.toHaveBeenCalled();
  });

  it("deletes exactly the chosen skill, once, after confirmation", async () => {
    const node = await render();
    const beta = rowOf(node, "beta");
    await click(beta.querySelector<HTMLElement>('[aria-label="mySkills.moreActions"]')!);
    await click(buttonsWithText(node, "common.delete")[0]);
    mocks.invoke.mockClear();
    // The dialog's confirm button is the delete button that remains.
    const confirm = buttonsWithText(node, "common.delete").at(-1)!;
    await click(confirm);
    expect(writes()).toEqual([["delete_managed_skill", { skillId: "beta" }]]);
        expect(mocks.openDetail).not.toHaveBeenCalled();
  });
});

describe("MySkills deploy (preset on/off)", () => {
  it("turning a skill off removes only that skill from the viewed preset", async () => {
    const node = await render();
    mocks.invoke.mockClear();
    const toggle = rowOf(node, "alpha").querySelector<HTMLElement>('[role="switch"]')!;
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await click(toggle);
    expect(writes()).toEqual([["remove_skill_from_preset", { skillId: "alpha", presetId: "preset" }]]);
    expect(app.refreshManagedSkills).toHaveBeenCalled();
    expect(app.refreshPresets).toHaveBeenCalled();
  });

  it("turning a skill on adds it to the viewed preset", async () => {
    app.managedSkills = [skill("alpha", { preset_ids: [] }), skill("beta")];
    const node = await render();
    // A preset view lists its own skills first; "Available" shows the rest.
    await click(buttonsWithText(node, "mySkills.filters.available")[0]);
    mocks.invoke.mockClear();
    const toggle = rowOf(node, "alpha").querySelector<HTMLElement>('[role="switch"]')!;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await click(toggle);
    expect(writes()).toEqual([["add_skill_to_preset", { skillId: "alpha", presetId: "preset" }]]);
  });
});

describe("MySkills skill removed from disk outside the app", () => {
  it("flags the missing source, offers Relink instead of Update, and writes nothing on its own", async () => {
    app.managedSkills = [
      skill("gone", { source_type: "local", source_ref: "/home/me/skills/gone", update_status: "source_missing" }),
      skill("beta"),
    ];
    const node = await render();
    const gone = rowOf(node, "gone");
    expect(gone.textContent).toContain("mySkills.updateStatus.sourceMissing");
    expect(buttonsWithText(gone, "mySkills.updateActions.relink")).toHaveLength(1);
    expect(gone.querySelector('[title="mySkills.updateActions.update"]')).toBeNull();
    // The other skill is unaffected.
    expect(rowOf(node, "beta").querySelector('[title="mySkills.updateActions.update"]')).not.toBeNull();
    expect(writes()).toEqual([]);
  });

  it("does nothing when the Relink folder picker is cancelled", async () => {
    app.managedSkills = [
      skill("gone", { source_type: "local", source_ref: "/home/me/skills/gone", update_status: "source_missing" }),
    ];
    mocks.dialogOpen.mockResolvedValue(null);
    const node = await render();
    mocks.invoke.mockClear();
    await click(buttonsWithText(rowOf(node, "gone"), "mySkills.updateActions.relink")[0]);
    expect(mocks.dialogOpen).toHaveBeenCalled();
    expect(writes()).toEqual([]);
  });
});
