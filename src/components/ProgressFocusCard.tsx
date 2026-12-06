import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "../utils";

/** A blocking focus card for work that takes long enough to look frozen.
 *
 *  It covers the app with a dimmed backdrop and reports one job: a title, the
 *  share done when the work can report one, what is happening now, and what
 *  comes next. Nothing in here is specific to updates, so any install or
 *  update surface can drive it.
 */
export interface ProgressFocusCardProps {
  open: boolean;
  /** What is being installed, e.g. "Installing 1.5.4". */
  title: string;
  /** Share done, 0-100, or null when the work cannot report one. */
  percent: number | null;
  /** What is happening right now. */
  detail?: string;
  /** What happens after this step, when that is known. */
  next?: string;
  /** Closing line, e.g. what the user has to do when it ends. */
  footer?: string;
}

const RING_RADIUS = 20;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function ProgressFocusCard({
  open,
  title,
  percent,
  detail,
  next,
  footer,
}: ProgressFocusCardProps) {
  if (!open) return null;
  const value = percent === null ? null : Math.max(0, Math.min(100, Math.round(percent)));
  const indeterminate = value === null;
  // With no share to show, a short arc spins instead of pretending to advance.
  const dash = indeterminate ? RING_CIRCUMFERENCE * 0.28 : RING_CIRCUMFERENCE * (value / 100);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-focus-card-title"
      aria-busy="true"
    >
      <div className="flex w-[340px] max-w-[calc(100vw-2rem)] items-center gap-3.5 rounded-xl border border-border bg-surface p-4 shadow-lg">
        <div className="relative h-12 w-12 shrink-0">
          <svg
            viewBox="0 0 48 48"
            className={cn("h-12 w-12", indeterminate && "animate-spin")}
            aria-hidden="true"
          >
            <circle
              cx="24"
              cy="24"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="4"
              className="stroke-border"
            />
            <circle
              cx="24"
              cy="24"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${RING_CIRCUMFERENCE}`}
              transform="rotate(-90 24 24)"
              className="stroke-accent transition-[stroke-dasharray] duration-300"
            />
          </svg>
          {!indeterminate && (
            <span className="absolute inset-0 flex items-center justify-center text-[12px] font-semibold text-primary">
              {value}%
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 id="progress-focus-card-title" className="text-[14px] font-semibold text-primary">
            {title}
          </h3>
          {detail && (
            <p className="mt-0.5 text-[12px] text-muted" aria-live="polite">
              {detail}
            </p>
          )}
          {next && (
            <p className="mt-2 flex items-center gap-1.5 text-[12px] text-secondary">
              <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
              <span className="truncate">{next}</span>
            </p>
          )}
          {footer && <p className="mt-1 text-[11px] text-muted">{footer}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
