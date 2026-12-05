import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import * as api from "../../lib/tauri";
import { getErrorMessage } from "../../lib/error";
import { ConfirmDialog } from "../ConfirmDialog";

const LIBRARY = "library";

/** Copies of a skill that may be moved to the trash when `keep` stays. The
 *  library copy is never one of them. */
export function copiesToTrash(set: api.DuplicateSet, keep: api.DuplicateCopy): api.DuplicateCopy[] {
  return set.copies.filter((c) => c.path !== keep.path && c.tool !== LIBRARY);
}

export function DuplicateSkills() {
  const { t } = useTranslation();
  const [sets, setSets] = useState<api.DuplicateSet[] | null>(null);
  const [pending, setPending] = useState<{ set: api.DuplicateSet; keep: api.DuplicateCopy } | null>(null);

  // No dependency on `t`: a changing translate function must not refetch.
  const load = useCallback(() => {
    api
      .findDuplicateSkills()
      .then(setSets)
      .catch((err) => {
        setSets([]);
        toast.error(getErrorMessage(err, "Could not look for duplicate skills"));
      });
  }, []);

  useEffect(load, [load]);

  const resolve = async () => {
    if (!pending) return;
    const doomed = copiesToTrash(pending.set, pending.keep);
    let moved = 0;
    try {
      for (const copy of doomed) {
        await api.trashDuplicateCopy(copy.path, copy.tool);
        moved += 1;
      }
    } catch (err) {
      toast.error(t("insights.duplicates.failed", { error: getErrorMessage(err, "") }));
    }
    if (moved > 0) toast.success(t("insights.duplicates.moved", { count: moved }));
    setPending(null);
    load();
  };

  return (
    <section aria-label={t("insights.duplicates.title")} className="flex flex-col gap-3" data-testid="duplicates">
      <h2 className="flex items-center gap-2 text-[14px] font-semibold text-primary">
        <Copy className="h-4 w-4 text-muted" />
        {t("insights.duplicates.title")}
      </h2>
      {sets === null ? (
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {t("insights.duplicates.checking")}
        </div>
      ) : sets.length === 0 ? (
        <p className="text-[12px] text-muted">{t("insights.duplicates.none")}</p>
      ) : (
        <>
          <p className="text-[12px] text-muted">{t("insights.duplicates.hint")}</p>
          <ul className="flex flex-col gap-3">
            {sets.map((set) => (
              <li key={set.name.toLowerCase()} className="rounded-lg border border-border-subtle p-3">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium text-primary">{set.name}</span>
                  <span
                    className={
                      set.kind === "different_content"
                        ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-600"
                        : "rounded-full bg-surface-hover px-2 py-0.5 text-[11px] text-muted"
                    }
                  >
                    {t(`insights.duplicates.${set.kind}`)}
                  </span>
                </div>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {set.copies.map((copy) => (
                    <li key={copy.path} className="flex items-center gap-2 text-[12px]">
                      <span className="shrink-0 rounded bg-surface-hover px-1.5 py-0.5 text-secondary">
                        {copy.tool === LIBRARY ? t("insights.duplicates.library") : copy.tool}
                      </span>
                      <span className="min-w-0 truncate text-muted" title={copy.path}>
                        {copy.path}
                      </span>
                      <button
                        type="button"
                        className="ml-auto shrink-0 rounded-md border border-border-subtle px-2 py-1 text-[12px] text-primary hover:bg-surface-hover"
                        onClick={() => setPending({ set, keep: copy })}
                      >
                        {copy.tool === LIBRARY ? t("insights.duplicates.keepLibrary") : t("insights.duplicates.keep")}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      <ConfirmDialog
        open={pending !== null}
        title={t("insights.duplicates.confirmTitle")}
        message={t("insights.duplicates.confirmMessage", { name: pending?.set.name ?? "" })}
        details={pending ? copiesToTrash(pending.set, pending.keep).map((c) => c.path) : []}
        confirmLabel={t("insights.duplicates.confirmLabel")}
        tone="warning"
        onClose={() => setPending(null)}
        onConfirm={resolve}
      />
    </section>
  );
}
