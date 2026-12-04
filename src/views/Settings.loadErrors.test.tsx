// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../lib/tauri";
import { Settings } from "./Settings";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key}${JSON.stringify(opts)}` : key,
    i18n: { language: "en", changeLanguage: vi.fn() },
  }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn() }) }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: vi.fn(async () => "1.52.0") }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock("@tauri-apps/plugin-clipboard-manager", () => ({ writeText: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn(async () => null) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), confirm: vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../lib/changelog", () => ({ loadChangelog: vi.fn(async () => []), selectWhatsNew: () => [] }));
vi.mock("../context/ThemeContext", () => ({
  useThemeContext: () => ({ theme: "system", setTheme: vi.fn() }),
}));
vi.mock("../context/AppContext", () => ({
  useApp: () => ({
    tools: [],
    refreshTools: vi.fn(async () => {}),
    refreshManagedSkills: vi.fn(async () => {}),
    openHelp: vi.fn(),
    appUpdate: null,
    refreshAppUpdate: vi.fn(async () => null),
  }),
  useOptionalApp: () => null,
}));
vi.mock("../lib/tauri", () => ({
  checkLastPanic: vi.fn(async () => null),
  getCentralRepoWarnings: vi.fn(async () => []),
  getSettings: vi.fn(async () => null),
  getCentralRepoPath: vi.fn(async () => "/home/me/.agent-hangar"),
  getCentralRepoPathOverride: vi.fn(async () => null),
  getCentralRepoPendingPath: vi.fn(async () => null),
  updateInstallBlocker: vi.fn(async () => null),
  logFrontendError: vi.fn(async () => {}),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () => root.render(<Settings />));
  // Let the load promises settle.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const banner = () => document.body.querySelector("[data-testid='load-error-banner']");

describe("Settings load errors", () => {
  it("shows no banner when everything loads", async () => {
    await render();
    expect(document.body.textContent).toContain("settings.title");
    expect(banner()).toBeNull();
    expect(api.logFrontendError).not.toHaveBeenCalled();
  });

  it("shows one banner and logs each failure when APIs break", async () => {
    vi.mocked(api.getSettings).mockImplementation(async (key: string) => {
      if (key === "proxy_url" || key === "sync_mode") throw new Error(`db locked reading ${key}`);
      return null;
    });
    vi.mocked(api.getCentralRepoPath).mockRejectedValueOnce(new Error("repo gone"));

    await render();

    expect(document.body.querySelectorAll("[data-testid='load-error-banner']")).toHaveLength(1);
    expect(banner()?.textContent).toContain("settings.loadErrors.title");
    expect(banner()?.textContent).toContain('"count":3');
    expect(api.logFrontendError).toHaveBeenCalledWith("settings.load.proxy_url", "db locked reading proxy_url");
    expect(api.logFrontendError).toHaveBeenCalledWith("settings.load.sync_mode", "db locked reading sync_mode");
    expect(api.logFrontendError).toHaveBeenCalledWith("settings.load.centralRepoPath", "repo gone");

    // Details list what failed and why.
    const details = [...banner()!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("settings.loadErrors.showDetails")
    )!;
    await act(async () => details.click());
    expect(banner()?.textContent).toContain("proxy_url: db locked reading proxy_url");
    expect(banner()?.textContent).toContain("centralRepoPath: repo gone");
  });
});
