import { useEffect, useRef, useState } from "react";
import {
  Check,
  Folder,
  ChevronDown,
  ChevronUp,
  Github,
  HardDrive,
  Globe,
  Loader2,
  Pencil,
  ArrowLeft,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../utils";
import { getPresetIconOption } from "../lib/presetIcons";
import {
  checkSkillDraft,
  getSkillDocument,
  getSourceSkillDocument,
  getSkillSourceDiff,
  readSkillFile,
  type ManagedSkill,
  type Preset,
  type Project,
  type SkillDocument,
  type SkillFileContent,
  type SkillFinding,
  type SourceSkillDocument,
  type SkillSourceDiff,
  type SkillToolToggle,
  type ToolInfo,
} from "../lib/tauri";
import { SkillSourceDiffViewer } from "./SkillSourceDiffViewer";
import { DetailSheet } from "./DetailSheet";
import { SkillMarkdown } from "./SkillMarkdown";
import { AgentToggleSection, type AgentToggleItem } from "./AgentToggleSection";
import { SkillProjectsSection } from "./SkillProjectsSection";
import { SyncDots } from "./SyncDots";
import { SkillFindings } from "./SkillFindings";
import { resolveRelativePath } from "../lib/relativeLink";

/**
 * A file opened from a relative link in SKILL.md. `result` is undefined while
 * loading and null when the file cannot be read (missing, outside the skill).
 */
interface OpenSkillFile {
  path: string;
  result: SkillFileContent | null | undefined;
}

const MARKDOWN_FILE = /\.(md|markdown|mdx)$/i;

interface Props {
  skill: ManagedSkill | null;
  onClose: () => void;
  tools?: ToolInfo[];
  toolToggles?: SkillToolToggle[] | null;
  togglingTool?: string | null;
  onToggleTool?: (tool: string, enabled: boolean) => void;
  /** Whether `toolToggles` belong to the active preset, the only one that deploys. */
  isActivePreset: boolean;
  presets?: Preset[];
  togglingPresetId?: string | null;
  onTogglePreset?: (preset: Preset) => void;
  projects?: Project[];
  onProjectsChanged?: () => void;
  /** Opens the SKILL.md editor; without it the panel is read-only. */
  onEdit?: () => void;
}

export function SkillDetailPanel({
  skill,
  onClose,
  tools,
  toolToggles,
  togglingTool,
  onToggleTool,
  isActivePreset,
  presets,
  togglingPresetId,
  onTogglePreset,
  projects,
  onProjectsChanged,
  onEdit,
}: Props) {
  if (!skill) return null;

  const panelKey = [
    skill.id,
    skill.updated_at,
    skill.source_type,
    skill.source_ref ?? "",
    skill.source_revision ?? "",
    skill.remote_revision ?? "",
  ].join(":");

  return (
    <SkillDetailPanelContent
      key={panelKey}
      skill={skill}
      onClose={onClose}
      tools={tools}
      toolToggles={toolToggles}
      togglingTool={togglingTool}
      onToggleTool={onToggleTool}
      isActivePreset={isActivePreset}
      presets={presets}
      togglingPresetId={togglingPresetId}
      onTogglePreset={onTogglePreset}
      projects={projects}
      onProjectsChanged={onProjectsChanged}
      onEdit={onEdit}
    />
  );
}

function SkillDetailPanelContent({
  skill,
  onClose,
  tools,
  toolToggles,
  togglingTool,
  onToggleTool,
  isActivePreset,
  presets,
  togglingPresetId,
  onTogglePreset,
  projects,
  onProjectsChanged,
  onEdit,
}: {
  skill: ManagedSkill;
  onClose: () => void;
  tools?: ToolInfo[];
  toolToggles?: SkillToolToggle[] | null;
  togglingTool?: string | null;
  onToggleTool?: (tool: string, enabled: boolean) => void;
  /** Whether `toolToggles` belong to the active preset, the only one that deploys. */
  isActivePreset: boolean;
  presets?: Preset[];
  togglingPresetId?: string | null;
  onTogglePreset?: (preset: Preset) => void;
  projects?: Project[];
  onProjectsChanged?: () => void;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const [doc, setDoc] = useState<SkillDocument | null>(null);
  const [findings, setFindings] = useState<SkillFinding[]>([]);
  const [sourceDoc, setSourceDoc] = useState<SourceSkillDocument | null>(null);
  const [sourceDiff, setSourceDiff] = useState<SkillSourceDiff | null>(null);
  const [sourceDiffFailed, setSourceDiffFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isMetadataExpanded, setIsMetadataExpanded] = useState(false);
  const [contentTab, setContentTab] = useState<"local" | "diff" | "source">("local");
  const localRequestIdRef = useRef(0);
  const sourceRequestIdRef = useRef(0);
  const diffRequestedRef = useRef(false);
  const [openFile, setOpenFile] = useState<OpenSkillFile | null>(null);
  const fileRequestIdRef = useRef(0);
  const skillId = skill.id;
  const supportsSourceDiff =
    skill.source_type === "git"
    || skill.source_type === "skillssh"
    || ((skill.source_type === "local" || skill.source_type === "import") && !!skill.source_ref);
  const [sourceLoading, setSourceLoading] = useState(supportsSourceDiff);
  const localDocVersion = `${skill.id}:${skill.updated_at}`;
  const sourceDocVersion = [
    skill.id,
    skill.source_type,
    skill.source_ref ?? "",
    skill.source_ref_resolved ?? "",
    skill.source_revision ?? "",
    skill.remote_revision ?? "",
  ].join(":");

  useEffect(() => {
    localRequestIdRef.current += 1;
    const requestId = localRequestIdRef.current;

    getSkillDocument(skillId)
      .then((nextDoc) => {
        if (requestId === localRequestIdRef.current) {
          setDoc(nextDoc);
          checkSkillDraft(nextDoc.content, skillId)
            .then((next) => {
              if (requestId === localRequestIdRef.current) setFindings(next);
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (requestId === localRequestIdRef.current) {
          setDoc(null);
        }
      })
      .finally(() => {
        if (requestId === localRequestIdRef.current) {
          setLoading(false);
        }
      });
  }, [skillId, localDocVersion]);

  useEffect(() => {
    if (!supportsSourceDiff) {
      return;
    }

    sourceRequestIdRef.current += 1;
    const requestId = sourceRequestIdRef.current;

    getSourceSkillDocument(skillId)
      .then((nextDoc) => {
        if (requestId === sourceRequestIdRef.current) {
          setSourceDoc(nextDoc);
        }
      })
      .catch(() => {
        if (requestId === sourceRequestIdRef.current) {
          setSourceDoc(null);
        }
      })
      .finally(() => {
        if (requestId === sourceRequestIdRef.current) {
          setSourceLoading(false);
        }
      });
  }, [skillId, supportsSourceDiff, sourceDocVersion]);

  // Lazily load the whole-directory diff only when the user opens the Diff
  // tab. For git/skills.sh skills this clones the repo, so we avoid paying
  // that cost (and a second clone alongside the source doc) up front.
  useEffect(() => {
    if (contentTab !== "diff" || !supportsSourceDiff) return;
    if (diffRequestedRef.current) return;
    diffRequestedRef.current = true;

    getSkillSourceDiff(skillId)
      .then((diff) => setSourceDiff(diff))
      .catch(() => setSourceDiffFailed(true));
  }, [contentTab, supportsSourceDiff, skillId]);

  const sourceIcon = (type: string) => {
    switch (type) {
      case "git":
      case "skillssh":
        return <Github className="h-3.5 w-3.5" />;
      case "local":
      case "import":
        return <HardDrive className="h-3.5 w-3.5" />;
      default:
        return <Globe className="h-3.5 w-3.5" />;
    }
  };

  const sourceTypeLabel = (type: string) => (type === "skillssh" ? "skills.sh" : type);

  const metadataItems = [
    { label: t("mySkills.sourceType"), value: sourceTypeLabel(skill.source_type) },
    { label: t("mySkills.sourceRef"), value: skill.source_ref },
    { label: t("mySkills.sourceResolved"), value: skill.source_ref_resolved },
    { label: t("mySkills.sourceBranch"), value: skill.source_branch },
    { label: t("mySkills.sourceSubpath"), value: skill.source_subpath },
    { label: t("mySkills.sourceRevision"), value: skill.source_revision },
  ].filter((item) => Boolean(item.value));

  // A relative link resolves against the folder of the document it appears
  // in. One that climbs out of the skill is shown as not found; the backend
  // only reads files listed inside the skill folder either way.
  const openRelativeLink = (fromFile: string) => (path: string) => {
    fileRequestIdRef.current += 1;
    const requestId = fileRequestIdRef.current;
    const resolved = resolveRelativePath(fromFile, path);
    if (!resolved) {
      setOpenFile({ path, result: null });
      return;
    }
    setOpenFile({ path: resolved, result: undefined });
    readSkillFile(skillId, resolved)
      .then((result) => {
        if (requestId === fileRequestIdRef.current) setOpenFile({ path: resolved, result });
      })
      .catch(() => {
        if (requestId === fileRequestIdRef.current) setOpenFile({ path: resolved, result: null });
      });
  };

  const closeOpenFile = () => {
    fileRequestIdRef.current += 1;
    setOpenFile(null);
  };

  const activeDoc = doc?.skill_id === skill.id ? doc : null;
  const activeSourceDoc = sourceDoc?.skill_id === skill.id ? sourceDoc : null;
  const activeSourceDiff = sourceDiff?.skill_id === skill.id ? sourceDiff : null;
  const sourceDiffLoading =
    contentTab === "diff" && supportsSourceDiff && !activeSourceDiff && !sourceDiffFailed;
  const toggleItems: AgentToggleItem[] = (toolToggles ?? []).map((toggle) => ({
    key: toggle.tool,
    displayName: toggle.display_name,
    enabled: toggle.enabled,
    deployed: toggle.deployed,
    isAvailable: toggle.installed && toggle.globally_enabled,
    disabled: !toggle.installed || !toggle.globally_enabled,
    badgeLabel: !toggle.installed
      ? t("mySkills.agentToggleNotInstalled")
      : !toggle.globally_enabled
        ? t("mySkills.agentToggleDisabledGlobally")
        : null,
  }));

  const meta = (
    <>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        {tools && <SyncDots skill={skill} tools={tools} size="sm" includeOrphan />}
        {skill.tags.length > 0 && (
          <>
            {tools && <span className="mx-0.5 h-3 w-px bg-border-subtle" />}
            {skill.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center rounded-full bg-surface-hover px-2 py-0.5 text-[11px] font-medium text-secondary"
              >
                {tag}
              </span>
            ))}
          </>
        )}
      </div>
      <div className="mt-3 flex min-w-0 items-center gap-2 text-[13px] text-muted">
        <Folder className="h-3.5 w-3.5 shrink-0" />
        <span className="font-mono truncate" title={skill.central_path}>
          {skill.central_path}
        </span>
      </div>
      {presets && presets.length > 0 && onTogglePreset && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[12px] text-muted">{t("sidebar.presets")}:</span>
          {presets.map((preset) => {
            const active = skill.preset_ids.includes(preset.id);
            const busy = togglingPresetId === preset.id;
            const iconOpt = getPresetIconOption(preset);
            const Icon = iconOpt.icon;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                onClick={() => onTogglePreset(preset)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition-colors disabled:opacity-50",
                  active
                    ? `${iconOpt.activeClass} ${iconOpt.colorClass}`
                    : "border-border-subtle text-faint hover:border-border hover:text-muted"
                )}
              >
                {busy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Icon className="h-3 w-3" />
                )}
                <span className="max-w-[140px] truncate">{preset.name}</span>
                {active && <Check className="h-3 w-3 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
      {metadataItems.length > 0 && (
        <div className="mt-4 rounded-xl border border-border-subtle bg-surface/70">
          <button
            type="button"
            onClick={() => setIsMetadataExpanded((prev) => !prev)}
            aria-expanded={isMetadataExpanded}
            aria-controls="skill-source-metadata"
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary px-2 py-1 text-[12px] text-muted">
                {sourceIcon(skill.source_type)}
                {sourceTypeLabel(skill.source_type)}
              </span>
              <span className="truncate text-[13px] font-medium text-secondary">
                {t("mySkills.sourceType")}
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-muted">
              <span>
                {isMetadataExpanded
                  ? t("mySkills.collapseAgentToggles")
                  : t("mySkills.expandAgentToggles")}
              </span>
              {isMetadataExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </button>
          {isMetadataExpanded && (
            <div id="skill-source-metadata" className="border-t border-border-subtle px-4 py-3">
              <div className="grid gap-2 md:grid-cols-2">
                {metadataItems.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
                      {item.label}
                    </div>
                    <div
                      className="mt-0.5 truncate font-mono text-[13px] text-secondary"
                      title={item.value ?? undefined}
                    >
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <DetailSheet
      open={true}
      title={skill.name}
      description={skill.description ? <p className="line-clamp-3">{skill.description}</p> : undefined}
      meta={meta}
      onClose={onClose}
    >
      {toolToggles && onToggleTool && (
        <AgentToggleSection
          items={toggleItems}
          togglingKey={togglingTool}
          onToggle={onToggleTool}
          showPendingSync={isActivePreset}
          className="mb-4"
        />
      )}

      {projects && projects.length > 0 && (
        <SkillProjectsSection
          skill={skill}
          projects={projects}
          onChanged={onProjectsChanged}
        />
      )}

      {findings.length > 0 && (
        <div className="mb-4 rounded-xl border border-border-subtle px-4 py-3">
          <div className="mb-1.5 text-[12px] font-medium text-secondary">{t("quality.panelTitle")}</div>
          <SkillFindings findings={findings} />
        </div>
      )}

      {(supportsSourceDiff || onEdit) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="order-last ml-auto inline-flex items-center gap-1 rounded-full bg-surface-hover px-3 py-1.5 text-[12px] font-medium text-secondary transition-colors hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" />
              {t("authoring.edit")}
            </button>
          )}
          {supportsSourceDiff && (["local", "diff", "source"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                closeOpenFile();
                setContentTab(tab);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
                contentTab === tab
                  ? "bg-accent text-white"
                  : "bg-surface-hover text-muted hover:text-secondary"
              )}
              disabled={tab === "source" && sourceLoading}
            >
              {tab === "local"
                ? t("mySkills.docTabs.local")
                : tab === "diff"
                  ? t("mySkills.docTabs.diff")
                  : t("mySkills.docTabs.source")}
            </button>
          ))}
          {activeSourceDoc && (
            <span className="rounded-full border border-border-subtle bg-surface px-2 py-1 text-[12px] text-muted">
              {activeSourceDoc.source_label} · {activeSourceDoc.revision.slice(0, 7)}
            </span>
          )}
        </div>
      )}

      {loading ? (
        <div className="mt-12 text-center text-[13px] text-muted">{t("common.loading")}</div>
      ) : contentTab === "diff" ? (
        sourceDiffLoading ? (
          <div className="mt-12 text-center text-[13px] text-muted">{t("common.loading")}</div>
        ) : activeSourceDiff ? (
          <SkillSourceDiffViewer entries={activeSourceDiff.entries} />
        ) : sourceDiffFailed ? (
          <div className="mt-12 text-center text-[13px] text-muted">{t("mySkills.sourceDiffUnavailable")}</div>
        ) : (
          <div className="mt-12 text-center text-[13px] text-muted">{t("common.loading")}</div>
        )
      ) : contentTab === "source" ? (
        sourceLoading ? (
          <div className="mt-12 text-center text-[13px] text-muted">{t("common.loading")}</div>
        ) : activeSourceDoc ? (
          <SkillMarkdown content={activeSourceDoc.content} />
        ) : (
          <div className="mt-12 text-center text-[13px] text-muted">{t("mySkills.sourceDiffUnavailable")}</div>
        )
      ) : activeDoc && openFile ? (
        <SkillFileViewer file={openFile} onBack={closeOpenFile} onRelativeLink={openRelativeLink} />
      ) : activeDoc ? (
        <SkillMarkdown content={activeDoc.content} onRelativeLink={openRelativeLink(activeDoc.filename)} />
      ) : (
        <div className="mt-12 text-center text-[13px] text-muted">{t("common.documentMissing")}</div>
      )}
    </DetailSheet>
  );
}

/** Shows one skill file opened from a relative link, with a way back to SKILL.md. */
function SkillFileViewer({
  file,
  onBack,
  onRelativeLink,
}: {
  file: OpenSkillFile;
  onBack: () => void;
  onRelativeLink: (fromFile: string) => (path: string) => void;
}) {
  const { t } = useTranslation();
  const { path, result } = file;

  let body: React.ReactNode;
  if (result === undefined) {
    body = <div className="mt-12 text-center text-[13px] text-muted">{t("common.loading")}</div>;
  } else if (result === null) {
    body = (
      <div className="mt-12 text-center text-[13px] text-muted">
        {t("mySkills.fileViewer.notFound", { path })}
      </div>
    );
  } else if (result.content_kind !== "text" || result.text === null) {
    body = (
      <div className="mt-12 text-center text-[13px] text-muted">
        {result.content_kind === "too_large"
          ? t("mySkills.fileViewer.tooLarge")
          : t("mySkills.fileViewer.binary")}
      </div>
    );
  } else if (MARKDOWN_FILE.test(path)) {
    body = <SkillMarkdown content={result.text} onRelativeLink={onRelativeLink(path)} />;
  } else {
    body = (
      <pre className="overflow-x-auto whitespace-pre rounded-lg border border-border-subtle bg-surface p-4 font-mono text-[12px] leading-5 text-secondary">
        {result.text}
      </pre>
    );
  }

  return (
    <div data-testid="skill-file-viewer">
      <div className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-full bg-surface-hover px-3 py-1.5 text-[12px] font-medium text-muted transition-colors hover:text-secondary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("mySkills.fileViewer.back")}
        </button>
        <span className="truncate font-mono text-[12px] text-muted" title={path}>
          {path}
        </span>
      </div>
      {body}
    </div>
  );
}
