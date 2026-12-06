import { useState } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../utils";
import type { AppUpdateProgress } from "../lib/appUpdate";

/** The update's own corner of the window.
 *
 *  It never covers the app with a backdrop and never takes the keyboard: the
 *  ring reports the download while everything else stays usable, and the card
 *  folds down to a pill with only the ring and the percentage when the user
 *  wants the corner back. Only the installer hand-off at the end is genuinely
 *  blocking, and the card says so instead of pretending otherwise.
 */

const MEGABYTE = 1024 * 1024;

/** One decimal is enough for a size read at a glance. */
const megabytes = (bytes: number) => (bytes / MEGABYTE).toFixed(1);

const RING_SIZE = 44;
const RING_STROKE = 3.5;

interface ProgressRingProps {
  percent: number | null;
  size: number;
  strokeWidth?: number;
  showValue?: boolean;
}

/** The one moving part: a ring that fills as bytes land.
 *
 *  r = 15.9155 makes the circumference exactly 100, so the dash array is the
 *  percentage itself. With no share to report, a short arc turns instead of
 *  pretending to advance.
 */
function ProgressRing({
  percent,
  size,
  strokeWidth = RING_STROKE,
  showValue = true,
}: ProgressRingProps) {
  const indeterminate = percent === null;
  const value = percent === null ? 0 : Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 36 36"
        className={cn("h-full w-full", indeterminate && "animate-spin")}
        aria-hidden="true"
      >
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-border"
        />
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={indeterminate ? "26 74" : `${value} ${100 - value}`}
          transform="rotate(-90 18 18)"
          className="stroke-accent transition-[stroke-dasharray] duration-300"
        />
      </svg>
      {showValue && !indeterminate && (
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold tabular-nums text-primary">
          {value}%
        </span>
      )}
    </div>
  );
}

export function UpdateCornerCard({ progress }: { progress: AppUpdateProgress }) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const downloading = progress.phase === "downloading";
  const value = progress.percent === null ? null : Math.round(progress.percent);
  const title = t("settings.updateCardTitle", { version: progress.version });
  const detail = downloading
    ? progress.totalBytes
      ? t("settings.updateDownloadDetail", {
          received: megabytes(progress.receivedBytes),
          total: megabytes(progress.totalBytes),
        })
      : t("settings.updateDownloading")
    : t("settings.updateInstallingDetail");
  const next = downloading ? t("settings.updateNextInstall") : t("settings.updateInstallingNext");

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label={t("settings.updateInProgress")}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full border border-border bg-surface py-1.5 pl-2 pr-3.5 shadow-lg transition-colors hover:bg-surface-hover"
      >
        <ProgressRing percent={progress.percent} size={22} strokeWidth={3.5} showValue={false} />
        <span className="text-[12px] font-medium tabular-nums text-secondary">
          {value === null ? t("settings.updateInProgress") : `${value}%`}
        </span>
      </button>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-40 w-[320px] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-3.5 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <ProgressRing percent={progress.percent} size={RING_SIZE} strokeWidth={RING_STROKE} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-[13px] font-semibold text-primary">{title}</p>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label={t("settings.updateHideProgress")}
              className="-mr-1 -mt-0.5 rounded-md p-1 text-muted transition-colors hover:bg-surface-hover hover:text-secondary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-muted">{detail}</p>
          <p className="mt-1 text-[11px] text-muted">{next}</p>
        </div>
      </div>
      <p className="mt-2.5 border-t border-border-subtle pt-2 text-[11px] text-muted">
        {t("settings.updateCardFooter")}
      </p>
    </div>
  );
}
