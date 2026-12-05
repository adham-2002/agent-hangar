import { useEffect, useMemo, useState } from "react";
import { Layers, Square, SquareCheck, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../utils";
import { getPresetIconOption } from "../lib/presetIcons";
import type { Preset } from "../lib/tauri";

export interface PresetableSkill {
  preset_ids: string[];
}

interface Props {
  open: boolean;
  skills: PresetableSkill[];
  presets: Preset[];
  /** Optional scope note (e.g., when local-only skills will also be imported to the library). */
  note?: string;
  onClose: () => void;
  /** Adds every selected skill to the chosen presets. */
  onApply: (presetIds: string[]) => Promise<void>;
}

/**
 * Adds a batch of skills to one or more presets. Add-only on purpose, matching
 * BatchSyncAgentDialog: one click in a bulk action should never ambiguously
 * remove membership.
 */
export function BatchPresetDialog({ open, skills, presets, note, onClose, onApply }: Props) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) setSelected(new Set());
  }, [open]);

  useEffect(() => {
    if (!open || loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onClose]);

  const rows = useMemo(() => {
    return presets.map((preset) => {
      const assigned = skills.filter((skill) => skill.preset_ids.includes(preset.id)).length;
      return {
        preset,
        assigned,
        missing: skills.length - assigned,
      };
    });
  }, [presets, skills]);

  const pendingCount = useMemo(
    () => rows.filter((row) => selected.has(row.preset.id)).reduce((sum, row) => sum + row.missing, 0),
    [rows, selected]
  );

  if (!open) return null;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApply = async () => {
    if (selected.size === 0) return;
    setLoading(true);
    try {
      await onApply(Array.from(selected));
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[440px] rounded-xl border border-border bg-surface p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-primary">
            <Layers className="h-4 w-4 text-accent-light" />
            {t("mySkills.batchPresetDialog.title", { count: skills.length })}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-muted outline-none transition-colors hover:text-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-[12px] text-muted">
          {t("mySkills.batchPresetDialog.description")}
        </p>

        {note && (
          <p className="mb-3 rounded-lg bg-surface-hover px-3 py-2 text-[12px] leading-snug text-muted">
            {note}
          </p>
        )}

        {rows.length === 0 ? (
          <p className="text-[12px] text-faint">{t("mySkills.batchPresetDialog.noPresets")}</p>
        ) : (
          <div className="grid gap-1.5 md:grid-cols-2">
            {rows.map((row) => {
              const checked = selected.has(row.preset.id);
              const allAssigned = row.missing === 0;
              const iconOpt = getPresetIconOption(row.preset);
              const Icon = iconOpt.icon;
              return (
                <button
                  key={row.preset.id}
                  type="button"
                  onClick={() => toggle(row.preset.id)}
                  disabled={allAssigned}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[12px] transition-colors",
                    checked ? "border-border bg-surface" : "border-border-subtle bg-bg-secondary",
                    allAssigned ? "opacity-55" : "hover:bg-surface-hover"
                  )}
                  title={allAssigned ? t("mySkills.batchPresetDialog.allAssigned") : undefined}
                >
                  <span className="shrink-0">
                    {checked
                      ? <SquareCheck className="h-3.5 w-3.5 text-accent" />
                      : <Square className="h-3.5 w-3.5 text-faint" />}
                  </span>
                  <Icon className={cn("h-3.5 w-3.5 shrink-0", iconOpt.colorClass)} />
                  <span className="min-w-0 flex-1 truncate font-medium text-secondary">
                    {row.preset.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] text-muted">
                    {row.assigned}/{skills.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-5">
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-tertiary outline-none transition-colors hover:bg-surface-hover hover:text-secondary"
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={handleApply}
            disabled={loading || pendingCount === 0}
            className="rounded-lg border border-accent-border bg-accent-dark px-3 py-1.5 text-[13px] font-medium text-white outline-none transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? t("common.loading")
              : t("mySkills.batchPresetDialog.apply", { count: pendingCount })}
          </button>
        </div>
      </div>
    </div>
  );
}
