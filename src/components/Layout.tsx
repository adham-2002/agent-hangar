import { Suspense, useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { StatusBanner } from "./StatusBanner";
import { CommandPalette } from "./CommandPalette";
import { useApp } from "../context/AppContext";
import { useTranslation } from "react-i18next";
import { useDragWindow } from "../hooks/useDragWindow";
import { IS_MACOS } from "../lib/platform";
import { Menu } from "lucide-react";
import { cn } from "../utils";
import { UpdateCornerCard } from "./UpdateCornerCard";

export function Layout() {
  const { t } = useTranslation();
  const { appError, refreshAppData, appUpdateProgress } = useApp();
  const onDrag = useDragWindow();
  const navigate = useNavigate();
  // Below md the sidebar becomes an overlay drawer with its own toggle.
  const [navOpen, setNavOpen] = useState(false);

  // Cmd+, to open Settings
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;
        e.preventDefault();
        navigate("/settings");
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "r") {
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;
        e.preventDefault();
        refreshAppData();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, refreshAppData]);

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-background text-primary">
      {/* Reserve the drag region for macOS overlay window controls. */}
      {IS_MACOS && (
        <div
          onMouseDown={onDrag}
          className="absolute inset-x-0 top-0 z-50 h-[28px] border-b border-border-subtle bg-bg-secondary"
        />
      )}
      {/* Below md the sidebar slides over the content instead of taking a column. */}
      {navOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden
        />
      ) : null}
      {/* A navigation link inside the drawer closes it; other controls do not. */}
      <div
        className={cn(
          "z-40 md:static md:flex",
          navOpen ? "fixed inset-y-0 left-0 flex" : "hidden md:flex"
        )}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setNavOpen(false);
        }}
      >
        <Sidebar />
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <button
          type="button"
          onClick={() => setNavOpen(true)}
          aria-label={t("common.openNavigation")}
          className="absolute left-2 top-2 z-20 rounded-lg border border-border-subtle bg-surface p-1.5 text-muted transition-colors hover:bg-surface-hover hover:text-secondary md:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div
          className={cn("flex-1 overflow-y-auto px-5 pb-5 scrollbar-hide max-md:pt-12", IS_MACOS ? "pt-[calc(28px+20px)]" : "pt-5")}
        >
          <div className="mx-auto flex min-h-full max-w-[1200px] flex-col gap-4">
            {appError ? (
              <StatusBanner
                compact
                title={t("common.dataOutOfDate")}
                description={appError}
                actionLabel={t("common.retry")}
                onAction={refreshAppData}
                tone="danger"
              />
            ) : null}
            {/* Each route view is loaded on demand (see App.tsx); only the
                content area blanks out while its chunk loads, so the
                sidebar and command palette stay interactive. */}
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </div>
        </div>
      </div>
      <CommandPalette />
      {appUpdateProgress ? <UpdateCornerCard progress={appUpdateProgress} /> : null}
    </div>
  );
}
