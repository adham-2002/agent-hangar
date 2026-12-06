import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../utils";

interface Props {
  /** The trigger's content. */
  trigger: ReactNode;
  /** Accessible name of the trigger. */
  label: string;
  /** Classes for the trigger button. */
  triggerClassName?: string;
  /** Which edge of the trigger the panel lines up with. */
  align?: "left" | "right";
  panelClassName?: string;
  /** The panel; `close` dismisses it. */
  children: (close: () => void) => ReactNode;
}

const GAP = 4;
const MARGIN = 8;
const HIDDEN_STYLE: CSSProperties = { position: "fixed", top: 0, left: 0, visibility: "hidden" };

/** A button that opens a portaled panel anchored to it; outside click or Escape closes it. */
export function Popover({ trigger, label, triggerClassName, align = "left", panelClassName, children }: Props) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>(HIDDEN_STYLE);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    if (!ref.current || !panelRef.current) return;
    const a = ref.current.getBoundingClientRect();
    const w = panelRef.current.offsetWidth;
    const h = panelRef.current.offsetHeight;

    const rawLeft = align === "right" ? a.right - w : a.left;
    const left = Math.max(MARGIN, Math.min(rawLeft, window.innerWidth - w - MARGIN));

    const spaceBelow = window.innerHeight - a.bottom - GAP - MARGIN;
    const spaceAbove = a.top - GAP - MARGIN;
    const flipUp = h > spaceBelow && spaceAbove > spaceBelow;
    const top = flipUp ? Math.max(MARGIN, a.top - GAP - h) : a.bottom + GAP;
    const maxHeight = Math.max(0, flipUp ? spaceAbove : spaceBelow);

    setStyle({ position: "fixed", top, left, maxHeight });
  }, [align]);

  useLayoutEffect(() => {
    // place() repositions before paint, so a stale style from a previous open never shows.
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined" && panelRef.current) {
      observer = new ResizeObserver(place);
      observer.observe(panelRef.current);
    }
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      observer?.disconnect();
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Consumed here, so multi-select behind the panel does not also exit.
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label={label}
              style={style}
              className={cn(
                "z-40 overflow-y-auto rounded-xl border border-border-subtle bg-surface p-2 shadow-lg",
                panelClassName,
              )}
            >
              {children(() => setOpen(false))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
