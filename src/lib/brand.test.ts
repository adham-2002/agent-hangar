import { describe, expect, it } from "vitest";

// The app is called Agent Hangar. Commits picked from the original project
// (see docs/UPSTREAM.md) still say "Skills Manager", so a picked commit that
// adds such a string would show the old name to users. Internal names
// (`skills-manager-cli`, `~/.skills-manager`) are deliberately unchanged and
// are not matched here.
const OLD_NAME = /Skills Manager/;

const visible = import.meta.glob<string>(["/src/i18n/*.json", "/index.html"], {
  query: "?raw",
  import: "default",
  eager: true,
});

// Launch-prep 2.1: the visible name changed, the app identifier did not. The
// identifier decides where Windows keeps app data and which install an update
// replaces, so changing it would orphan every existing user's library. A picked
// upstream commit (`npm run upstream`) must not change it by accident.
const config = import.meta.glob<string>("/src-tauri/tauri.conf.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("app identifier", () => {
  it("stays com.agentskills.desktop so existing data and updates keep working", () => {
    const [raw] = Object.values(config);
    expect(raw).toBeDefined();
    expect(JSON.parse(raw).identifier).toBe("com.agentskills.desktop");
  });
});

describe("app name", () => {
  it("reads the locale files", () => {
    expect(Object.keys(visible).length).toBeGreaterThanOrEqual(5);
  });

  it("never shows the old name to users", () => {
    const bad = Object.entries(visible)
      .filter(([, text]) => OLD_NAME.test(text))
      .map(([path]) => path);
    expect(bad).toEqual([]);
  });
});
