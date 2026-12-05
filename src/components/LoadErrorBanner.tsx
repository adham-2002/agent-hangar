import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface LoadError {
  /** What failed to load, e.g. "proxy_url" or "centralRepoPath". */
  item: string;
  message: string;
}

/**
 * One banner for every value a screen failed to load, instead of each
 * failure silently leaving a default in place. Hidden when nothing failed.
 */
export function LoadErrorBanner({ errors }: { errors: LoadError[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (errors.length === 0) return null;

  return (
    <div
      role="alert"
      data-testid="load-error-banner"
      className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-primary">{t("settings.loadErrors.title")}</p>
            <p className="mt-1 text-[13px] leading-5 text-muted">
              {t("settings.loadErrors.description", { count: errors.length })}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-black/10 bg-black/10 px-3 py-1.5 text-[13px] font-medium text-primary transition-colors hover:bg-black/20 dark:border-white/10"
        >
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {open ? t("settings.loadErrors.hideDetails") : t("settings.loadErrors.showDetails")}
        </button>
      </div>
      {open && (
        <ul className="mt-3 space-y-1 border-t border-black/10 pt-3 dark:border-white/10">
          {errors.map((error) => (
            <li key={error.item} className="text-[12px] leading-5 text-muted">
              <span className="font-mono text-secondary">{error.item}</span>: {error.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
