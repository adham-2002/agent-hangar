import { describe, expect, it } from "vitest";

// The app is called Agent Hangar. Commits picked from the original project
// (see docs/UPSTREAM.md) still say "Skills Manager", so a picked commit that
// adds such a string would show the old name to users. The old command name
// is matched too. Code that adopts data written under the old name (folders,
// keychain, saved preferences, backup refs) spells it on purpose, and is not
// user-visible, so it is not matched here.
const OLD_NAME = /Skills Manager|skills-manager-cli/;

const visible = import.meta.glob<string>(
  ["/src/i18n/*.json", "/index.html", "/.github/workflows/release.yml"],
  { query: "?raw", import: "default", eager: true }
);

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

// Launch-prep 2.3: support, website and funding links must lead to this
// project, not the original author's. The hosts are built from parts so this
// file does not match itself.
const THEIR_LINKS = new RegExp(
  [["skillsmanager", "dev"].join("."), ["buymeacoffee", "com/jaytl"].join(".")].join("|"),
);
const sources = import.meta.glob<string>(["/src/**/*.{ts,tsx,json}", "/README*.md", "/index.html"], {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("links", () => {
  it("reads the sources", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
  });

  it("never point at the original project's website or funding page", () => {
    const bad = Object.entries(sources)
      .filter(([, text]) => THEIR_LINKS.test(text))
      .map(([path]) => path);
    expect(bad).toEqual([]);
  });
});

// Launch-prep 2.4: the original project is credited where people look first.
const licenses = import.meta.glob<string>("/LICENSE*", { query: "?raw", import: "default", eager: true });
const firstLine = (text: string) => text.replace(/^\uFEFF/, "").split(/\r?\n/)[0];

describe("credit to the original project", () => {
  it("is the first line of the README", () => {
    for (const path of ["/README.md"]) {
      const line = firstLine(sources[path]);
      expect(line, path).toContain("Tianliang Zhang");
      expect(line, path).toContain("github.com/xingkongliang/skills-manager");
      expect(line, path).toContain("MIT");
    }
  });

  it("is shown in the About screen", () => {
    for (const locale of ["en"]) {
      const basedOn = JSON.parse(sources[`/src/i18n/${locale}.json`]).settings.basedOn as string;
      expect(basedOn, locale).toContain("skills-manager");
      expect(basedOn, locale).toContain("Tianliang Zhang");
    }
  });

  it("keeps the original MIT license text and copyright", () => {
    const [license] = Object.values(licenses);
    expect(license).toContain("Copyright (c) 2026 Tianliang Zhang");
    expect(license).toContain("Permission is hereby granted, free of charge");
    expect(license).toContain("THE SOFTWARE IS PROVIDED \"AS IS\"");
  });
});

describe("app name", () => {
  it("reads the locale files and the release workflow", () => {
    expect(Object.keys(visible).length).toBeGreaterThanOrEqual(3);
  });

  it("never shows the old name to users", () => {
    const bad = Object.entries(visible)
      .filter(([, text]) => OLD_NAME.test(text))
      .map(([path]) => path);
    expect(bad).toEqual([]);
  });
});
