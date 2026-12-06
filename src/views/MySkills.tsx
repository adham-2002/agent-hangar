import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  LayoutGrid,
  List,
  CheckCircle2,
  Github,
  HardDrive,
  Globe,
  Layers,
  RefreshCw,
  RotateCcw,
  GitBranch,
  ArrowUpCircle,
  Wrench,
  Loader2,
  X,
  Plus,
  SquareCheck,
  Square,
  GripVertical,
  Circle,
  FolderTree,
  Pencil,
  Share2,
  Tag,
  Trash2,
  FilePlus,
  AlertTriangle,
  SlidersHorizontal,
} from "lucide-react";
import { open as dialogOpen } from "@tauri-apps/plugin-dialog";
import { useLocation, useNavigate } from "react-router-dom";
import { presetIdFromLocation } from "../lib/presetRoute";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "../utils";
import { useApp } from "../context/AppContext";
import { useSkillViewMode } from "../hooks/useSkillViewMode";
import { groupSelectionState, useMultiSelect } from "../hooks/useMultiSelect";
import { assignSourceColors } from "../lib/sourceColor";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { TagRenameDialog } from "../components/TagRenameDialog";
import { SkillDetailPanel } from "../components/SkillDetailPanel";
import { SkillEditorDialog, type SkillEditorMode } from "../components/SkillEditorDialog";
import { PresetBudgetStrip } from "../components/PresetBudgetStrip";
import { AgentSummaryButton } from "../components/AgentSummaryButton";
import { Popover } from "../components/Popover";
import { summarizeAgents } from "../lib/agentSummary";
import { activeFilterChips, type FilterChip } from "../lib/filterChips";
import { MultiSelectToolbar } from "../components/MultiSelectToolbar";
import { BatchTagDialog } from "../components/BatchTagDialog";
import { BatchSyncAgentDialog } from "../components/BatchSyncAgentDialog";
import { BatchPresetDialog } from "../components/BatchPresetDialog";
import { SyncDots } from "../components/SyncDots";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { CardActionMenu } from "../components/CardActionMenu";
import { SourceGroupHeader } from "../components/SourceGroupHeader";
import { PluginPackSection } from "../components/PluginPackSection";
import { SkillRowsLayout } from "../components/SkillRowsLayout";
import { DuplicatePackBanner } from "../components/DuplicatePackBanner";
import { usePluginInventory } from "../hooks/usePluginInventory";
import { useCommitsBehind } from "../hooks/useCommitsBehind";
import { useOptionalInsights } from "../context/InsightsContext";
import { CLAUDE_CODE_KEY, findDuplicatePacks, pluginPacks } from "../lib/pluginPacks";
import { packToggle } from "../lib/packTargets";
import * as api from "../lib/tauri";
import { getTagColor, pruneStaleTagFilters, UNTAGGED_FILTER } from "../lib/skillTags";
import type {
  ManagedSkill,
  Preset,
  ToolInfo,
  GitBackupStatus,
  SkillToolToggle,
  SkillFinding,
} from "../lib/tauri";
import { getErrorMessage } from "../lib/error";
import { normalizeSkillSearch, skillSearchMatches } from "../lib/skillSearch";
import { countHiddenSelected, hiddenSelectionTexts } from "../lib/selectionVisibility";
import { buildSkillRows, INDIVIDUAL_KEY, renderedSkillIds, type SkillListRow } from "../lib/skillRows";
import { channelsForSkills } from "../lib/skillChannels";
import { ChannelPills } from "../components/ChannelPills";
import { SourcePicker } from "../components/SourcePicker";
import { TagFilterPills } from "../components/TagFilterPills";
import {
  buildSourceGroups,
  defaultGroupBySource,
  enabledGroupsFirst,
  getSkillSourceInfo,
  sourceCandidates,
} from "../lib/skillSource";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface SortableSkillItemProps {
  id: string;
  disabled: boolean;
  className?: string;
  /** Overrides the handle styling (grid cards render it inside the status-dot slot). */
  handleClassName?: string;
  handleTitle?: string;
  children: (dragHandle: React.ReactNode) => React.ReactNode;
}

function SortableSkillItem({
  id,
  disabled,
  className,
  handleClassName,
  handleTitle,
  children,
}: SortableSkillItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };

  const handle = !disabled ? (
    <div
      ref={setActivatorNodeRef}
      {...listeners}
      onClick={(e) => e.stopPropagation()}
      title={handleTitle}
      className={
        handleClassName ??
        "flex cursor-grab items-center justify-center rounded-md p-1 text-faint transition-colors hover:bg-surface-hover hover:text-muted active:cursor-grabbing"
      }
    >
      <GripVertical className="h-4 w-4" />
    </div>
  ) : null;

  return (
    <div ref={setNodeRef} style={style} {...attributes} className={cn("h-full", className)}>
      {children(handle)}
    </div>
  );
}

function getToolDisplayName(toolKey: string, tools: ToolInfo[]) {
  return tools.find((tool) => tool.key === toolKey)?.display_name || toolKey;
}

type PresetFilterMode = "all" | "enabled" | "available";
const PRESET_FILTER_LS_KEY = "agent-hangar.presetFilterMode";

function readPresetFilterMode(): PresetFilterMode {
  try {
    const saved = localStorage.getItem(PRESET_FILTER_LS_KEY);
    if (saved === "all" || saved === "enabled" || saved === "available") return saved;
  } catch {
    // Fall through to the default.
  }
  return "enabled";
}

function centralDirName(skill: ManagedSkill) {
  return skill.central_path.split(/[\\/]/).filter(Boolean).pop() || skill.name;
}

const NO_IDS: ReadonlySet<string> = new Set();

export function MySkills() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    viewedPreset: lastViewedPreset,
    setViewedPresetId,
    activePreset,
    presets,
    tools,
    managedSkills: skills,
    refreshPresets,
    refreshManagedSkills,
    refreshTools,
    detailSkillId,
    openSkillDetailById,
    closeSkillDetail,
    projects,
    refreshProjects,
  } = useApp();
  // A preset is shown only when the URL names it; plain Library is every
  // skill with no preset applied (see lib/presetRoute).
  const presetParam = presetIdFromLocation(location);
  useEffect(() => {
    if (presetParam && presetParam !== lastViewedPreset?.id) setViewedPresetId(presetParam);
  }, [presetParam, lastViewedPreset?.id, setViewedPresetId]);
  const viewedPreset = presetParam && lastViewedPreset?.id === presetParam ? lastViewedPreset : null;
  const [viewMode, setViewMode, groupBySourceChoice, setGroupBySource] = useSkillViewMode();
  const libraryGroups = useMemo(() => buildSourceGroups(skills), [skills]);
  // Until the user picks, group as soon as the library holds a multi-skill pack.
  // The grid always shows packs as cards; the choice applies to the list.
  const groupBySource =
    viewMode === "grid" ? true : (groupBySourceChoice ?? defaultGroupBySource(libraryGroups));
  // Claude Code plugins are packs too: listed beside the library's sources, and
  // checked against them for a pack Claude Code would load twice.
  const pluginInventory = usePluginInventory();
  // How far behind its source each Git skill with an update is.
  const commitsBehind = useCommitsBehind(skills);
  const behindText = (skill: ManagedSkill): string | null => {
    const n = commitsBehind[skill.id];
    return typeof n === "number" && n > 0 ? t("mySkills.commitsBehind", { count: n }) : null;
  };
  // Skills Claude Code loads but has not used in 30 days, from Insights.
  const unusedSkillIds = useOptionalInsights()?.unusedSkillIds ?? NO_IDS;
  const packs = useMemo(
    () => pluginPacks(pluginInventory.plugins, pluginInventory.details),
    [pluginInventory.plugins, pluginInventory.details]
  );
  const duplicates = useMemo(() => findDuplicatePacks(libraryGroups, packs), [libraryGroups, packs]);
  const duplicateGroupKeys = useMemo(() => new Set(duplicates.map((d) => d.groupKey)), [duplicates]);
  const duplicatePluginIds = useMemo(() => new Set(duplicates.map((d) => d.plugin.id)), [duplicates]);
  // Plugins and library sources share one palette, and a plugin from a library
  // repo takes that source's key, so both copies of a pack show the same colour.
  const sourceColorMap = useMemo(
    () => assignSourceColors([...libraryGroups.map((g) => g.key), ...packs.map((p) => p.colorKey)]),
    [libraryGroups, packs]
  );
  // Grouping is a view preference, so it persists; which groups are open is
  // session state, because a group the user expanded once is not a statement
  // about the next launch.
  // Explicit open/closed choice per source. A source the user never touched
  // keeps its default: a group of one starts open, since collapsing it by
  // default would hide the only skill it holds without saving a row.
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const [sourceSelection, setSourceSelection] = useState<Set<string>>(new Set());
  // A preset opens on what it actually enables; "All" is one click away, and
  // once the user picks another view it stays until they change it again.
  const [filterMode, setFilterModeState] = useState<PresetFilterMode>(readPresetFilterMode);
  const setFilterMode = useCallback((mode: PresetFilterMode) => {
    setFilterModeState(mode);
    try {
      localStorage.setItem(PRESET_FILTER_LS_KEY, mode);
    } catch {
      // Unavailable storage only costs remembering the choice.
    }
  }, []);
  // The plain library has no preset to filter by.
  const effectiveFilter: PresetFilterMode = viewedPreset ? filterMode : "all";
  // Which channel (`source_type`) a skill came through — git, skills.sh, a
  // site, a local install, an import. Distinct from the Source grouping below.
  const [channelFilters, setChannelFilters] = useState<Set<string>>(new Set());
  const [tagFilters, setTagFilters] = useState<Set<string>>(new Set());
  const [allTags, setAllTags] = useState<string[]>([]);
  // Tag management from the filter bar (#233): right-click a tag pill to
  // rename (dialog) or delete (confirm). Left-click stays "filter only".
  const [tagMenu, setTagMenu] = useState<{ tag: string; x: number; y: number } | null>(null);
  const [tagToRename, setTagToRename] = useState<string | null>(null);
  const [tagToDelete, setTagToDelete] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const refreshAfterDeleteRef = useRef<number | null>(null);
  const [batchDeleteConfirm, setBatchDeleteConfirm] = useState(false);
  const [batchTagDialogOpen, setBatchTagDialogOpen] = useState(false);
  const [batchSyncDialogOpen, setBatchSyncDialogOpen] = useState(false);
  const [batchPresetDialogOpen, setBatchPresetDialogOpen] = useState(false);
  const [togglingDetailPresetId, setTogglingDetailPresetId] = useState<string | null>(null);
  const [batchToggling, setBatchToggling] = useState(false);
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingSkillId, setCheckingSkillId] = useState<string | null>(null);
  const [updatingSkillId, setUpdatingSkillId] = useState<string | null>(null);
  const [batchUpdating, setBatchUpdating] = useState(false);
  const [toolToggles, setToolToggles] = useState<SkillToolToggle[] | null>(null);
  const [togglingToolKey, setTogglingToolKey] = useState<string | null>(null);
  const [togglingTarget, setTogglingTarget] = useState<{ skillId: string; tool: string } | null>(null);
  const [togglingPack, setTogglingPack] = useState<{ group: string; tool: string } | null>(null);
  const [gitStatus, setGitStatus] = useState<GitBackupStatus | null>(null);
  const [gitRemoteConfig, setGitRemoteConfig] = useState("");
  const [tagEditSkillId, setTagEditSkillId] = useState<string | null>(null);
  const [menuSkillId, setMenuSkillId] = useState<string | null>(null);
  const [skillToDelete, setSkillToDelete] = useState<ManagedSkill | null>(null);
  const [tagInput, setTagInput] = useState("");
  const tagInputRef = useRef<HTMLInputElement>(null);

  const [presetSkillOrder, setPresetSkillOrder] = useState<string[]>([]);

  const viewedPresetName = viewedPreset?.name || t("mySkills.currentPresetFallback");

  // Fetch sort order whenever active preset changes
  useEffect(() => {
    if (!viewedPreset) {
      setPresetSkillOrder([]);
      return;
    }
    api.getPresetSkillOrder(viewedPreset.id).then(setPresetSkillOrder).catch(() => {});
  }, [viewedPreset, skills]);

  // Skills with an unresolved sync conflict get a "needs attention" badge
  // that jumps to the Backup page (merge-engine design §4 UI).
  const [conflictIds, setConflictIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    api.gitBackupPendingConflicts()
      .then((rows) => setConflictIds(new Set(rows.map((row) => row.skill_id))))
      .catch(() => setConflictIds(new Set()));
  }, [skills]);

  const refreshAllTags = async () => {
    try {
      const tags = await api.getAllTags();
      setAllTags(tags);
    } catch {
      // not critical
    }
  };

  useEffect(() => {
    refreshAllTags();
  }, [skills]);

  // Prune tag filters whose pill disappeared (e.g. its last skill was deleted),
  // otherwise a stale filter silently hides everything. An empty skill list
  // says nothing about which tags are valid, so wait for one before pruning.
  // A tag still carried by a loaded skill counts as available even when it is
  // missing from `allTags`: that list is refetched asynchronously and lags
  // `skills`, and in that window a rename would otherwise drop the filter that
  // `replaceTagInFilters` just moved onto the new name.
  useEffect(() => {
    if (skills.length === 0) return;
    const hasUntagged = skills.some((skill) => skill.tags.length === 0);
    const available = [...allTags, ...skills.flatMap((skill) => skill.tags)];
    setTagFilters((prev) => pruneStaleTagFilters(prev, available, hasUntagged));
  }, [allTags, skills]);

  // Close the tag context menu on Escape (click-outside is handled by its backdrop).
  useEffect(() => {
    if (!tagMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTagMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tagMenu]);

  const toggleFilter = (set: Set<string>, value: string): Set<string> => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  // The Channel pills: the known channels always, plus any this build does not
  // name, so a skill is never unreachable by the filter that claims to list it.
  const channels = useMemo(() => channelsForSkills(skills), [skills]);

  // Whether the untagged pill has anything to filter: an empty pill would lie.
  const hasUntaggedSkill = useMemo(() => skills.some((s) => s.tags.length === 0), [skills]);

  // One definition of "a search is in progress": the same normalization that
  // decides which skills match, so a query of `-` or `_` cannot open every
  // Source while filtering nothing.
  const normalizedQuery = normalizeSkillSearch(search);

  // A filter can outlive the control that set it (the tag row hides itself once
  // no tag is left), so the empty state carries the way out. `filterMode` is
  // reset too — its control never hides, but a button labelled "clear filters"
  // that leaves one of them on is a lie.
  const hasActiveFilters =
    normalizedQuery !== "" ||
    channelFilters.size > 0 ||
    tagFilters.size > 0 ||
    sourceSelection.size > 0 ||
    effectiveFilter !== "all";
  // The preset opens on "Enabled", so an empty list usually means nothing is
  // enabled yet rather than a filter hiding skills; that gets its own message.
  const nothingEnabledYet =
    !!viewedPreset &&
    effectiveFilter === "enabled" &&
    skills.length > 0 &&
    normalizedQuery === "" &&
    channelFilters.size === 0 &&
    tagFilters.size === 0 &&
    sourceSelection.size === 0;
  const clearFilters = () => {
    setSearch("");
    setChannelFilters(new Set());
    setTagFilters(new Set());
    setSourceSelection(new Set());
    // Only inside a preset: the plain library has no such filter on, and
    // clearing there should not change how presets open.
    if (viewedPreset) setFilterMode("all");
  };

  const removeFilterChip = (chip: FilterChip) => {
    if (chip.kind === "channel") setChannelFilters(toggleFilter(channelFilters, chip.value));
    else if (chip.kind === "tag") setTagFilters(toggleFilter(tagFilters, chip.value));
    else {
      const next = new Set(sourceSelection);
      next.delete(chip.value);
      setSourceSelection(next);
    }
  };
  const clearFilterChips = () => {
    setChannelFilters(new Set());
    setTagFilters(new Set());
    setSourceSelection(new Set());
  };

  const skillDisplayNames = useMemo(() => {
    const nameCounts = new Map<string, number>();
    for (const skill of skills) {
      nameCounts.set(skill.name, (nameCounts.get(skill.name) || 0) + 1);
    }

    const displayNames = new Map<string, string>();
    for (const skill of skills) {
      const dirName = centralDirName(skill);
      displayNames.set(
        skill.id,
        (nameCounts.get(skill.name) || 0) > 1 && dirName !== skill.name
          ? dirName
          : skill.name
      );
    }
    return displayNames;
  }, [skills]);

  const { filtered, sourceOptions, preSelectionSourceGroups } = useMemo(() => {
    const result = skills.filter((skill) => {
      const displayName = skillDisplayNames.get(skill.id) || skill.name;
      const matchesSearch = skillSearchMatches(normalizedQuery, [
        skill.name,
        displayName,
        centralDirName(skill),
        skill.description,
      ]);
      if (!matchesSearch) return false;

      if (channelFilters.size > 0 && !channelFilters.has(skill.source_type)) return false;

      if (tagFilters.size > 0) {
        const wantUntagged = tagFilters.has(UNTAGGED_FILTER);
        const matchUntagged = wantUntagged && skill.tags.length === 0;
        const matchTag = skill.tags.some((t) => tagFilters.has(t));
        if (!matchUntagged && !matchTag) return false;
      }

      if (!viewedPreset) return true;

      const enabledInPreset = skill.preset_ids.includes(viewedPreset.id);
      if (filterMode === "enabled") return enabledInPreset;
      if (filterMode === "available") return !enabledInPreset;
      return true;
    });

    // Always sort enabled skills first; within enabled group, use custom sort order
    if (viewedPreset) {
      result.sort((a, b) => {
        const aEnabled = a.preset_ids.includes(viewedPreset.id) ? 0 : 1;
        const bEnabled = b.preset_ids.includes(viewedPreset.id) ? 0 : 1;
        if (aEnabled !== bEnabled) return aEnabled - bEnabled;
        // Within same group, use preset sort order
        const aOrder = presetSkillOrder.indexOf(a.id);
        const bOrder = presetSkillOrder.indexOf(b.id);
        if (aOrder !== -1 && bOrder !== -1) return aOrder - bOrder;
        if (aOrder !== -1) return -1;
        if (bOrder !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
    }

    // Candidates, and the grouping to reuse below, come from the result
    // *before* the source selection is applied. Otherwise picking a source
    // would remove the others from the menu the user needs in order to switch
    // sources.
    const groups = buildSourceGroups(result);
    const candidates = sourceCandidates(result);

    if (sourceSelection.size === 0) {
      return { filtered: result, sourceOptions: candidates, preSelectionSourceGroups: groups };
    }

    return {
      filtered: result.filter((skill) => sourceSelection.has(getSkillSourceInfo(skill).key)),
      sourceOptions: candidates,
      preSelectionSourceGroups: groups,
    };
  }, [skills, skillDisplayNames, normalizedQuery, channelFilters, tagFilters, sourceSelection, filterMode, viewedPreset, presetSkillOrder]);

  const filterChips = useMemo(
    () =>
      activeFilterChips({
        channels: channelFilters,
        sources: sourceSelection,
        tags: tagFilters,
        sourceOptions,
        t,
      }),
    [channelFilters, sourceSelection, tagFilters, sourceOptions, t],
  );
  // Without a source selection the groups from above already describe
  // `filtered`; only a narrowing selection forces a rebuild. That rebuild must
  // keep the labels of the pre-selection groups: path labels are
  // disambiguated against the other paths, so a group rebuilt from the
  // survivors alone would read `skills` again instead of `a/skills`.
  const sourceGroups = useMemo(() => {
    if (!groupBySource) return null;
    const labels = new Map(preSelectionSourceGroups.map((group) => [group.key, group.label]));
    const groups =
      sourceSelection.size === 0
        ? preSelectionSourceGroups
        : buildSourceGroups(filtered).map((group) => {
            const known = labels.get(group.key);
            return known === undefined ? group : { ...group, label: known };
          });
    // In a preset the flat list puts enabled skills first; grouped, the same
    // holds one level up: sources with an enabled skill come before the rest.
    return viewedPreset
      ? enabledGroupsFirst(groups, (skill) => skill.preset_ids.includes(viewedPreset.id))
      : groups;
  }, [groupBySource, sourceSelection.size, preSelectionSourceGroups, filtered, viewedPreset]);

  // A search forces every Source open: a query that matched something inside a
  // collapsed group would otherwise look like no match at all.
  const searching = normalizedQuery !== "";
  const sourceRows = useMemo<SkillListRow[]>(
    () =>
      buildSkillRows({
        groups: sourceGroups,
        skills: filtered,
        openBySource: groupOpen,
        searching,
      }),
    [sourceGroups, filtered, groupOpen, searching]
  );

  const {
    isMultiSelect, setIsMultiSelect,
    selectedIds,
    toggleSelect,
    toggleSelectMany,
    selectOnly,
    isAllSelected,
    anyDisabled,
    handleSelectAll,
    exitMultiSelect,
  } = useMultiSelect({
    items: skills,
    // Collapsing a group is a display choice, so the selection still covers the
    // whole filtered list: select-all and bulk delete must not be bounded by
    // which groups happen to be open.
    filtered,
    getKey: (s) => s.id,
    isItemActive: (s) => viewedPreset ? s.preset_ids.includes(viewedPreset.id) : true,
    filterSignal: JSON.stringify([
      search,
      [...channelFilters].sort(),
      [...tagFilters].sort(),
      [...sourceSelection].sort(),
      effectiveFilter,
      viewedPreset?.id ?? null,
    ]),
    escapeEnabled: !batchTagDialogOpen && !batchSyncDialogOpen && !batchPresetDialogOpen && !batchDeleteConfirm,
  });

  // Selected skills with no row on screen: the skills of a Source collapsed
  // after they were picked, the ones select-all swept up while collapsed, and
  // ones a filter no longer matches since they were picked (removing a tag the
  // tag filter is on, say). Bulk actions run on the selection, not on the
  // rendered rows, so this is the gap between what the user selected and what
  // they can count.
  const hiddenSelectedCount = useMemo(
    () =>
      isMultiSelect ? countHiddenSelected(selectedIds, renderedSkillIds(sourceRows)) : 0,
    [isMultiSelect, sourceRows, selectedIds]
  );
  const hiddenTexts = hiddenSelectionTexts(t, selectedIds.size, hiddenSelectedCount);

  // One colour and name per source, computed over the whole library rather than
  // the filtered list, so a source keeps its colour while filters change.
  const sourceMeta = useMemo(
    () =>
      new Map(
        libraryGroups.map((group) => [
          group.key,
          { color: sourceColorMap.get(group.key) ?? null, label: group.label },
        ])
      ),
    [libraryGroups, sourceColorMap]
  );
  const skillSourceMeta = (skill: ManagedSkill) =>
    sourceMeta.get(getSkillSourceInfo(skill).key) ?? { color: null, label: null };

  /** Point the selection at one source's skills, so a bulk action covers exactly that pack. */
  const selectSourceGroup = (ids: string[]) => {
    setIsMultiSelect(true);
    selectOnly(ids);
  };

  // Plugins are not in presets and carry no tags or channels, so any of those
  // filters hides them rather than showing packs the filter cannot apply to.
  const showPluginPacks =
    !viewedPreset && tagFilters.size === 0 && channelFilters.size === 0 && sourceSelection.size === 0;
  const visiblePacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return packs;
    return packs.filter(({ plugin, detail }) =>
      [plugin.name, plugin.marketplace, ...(detail?.skills ?? [])].some((v) => v.toLowerCase().includes(q))
    );
  }, [packs, search]);

  const handleTogglePluginPack = async (plugin: api.PluginInfo) => {
    const next = !plugin.enabled;
    if (await pluginInventory.setEnabled(plugin, next)) {
      toast.success(
        t(next ? "mySkills.pluginPacks.turnedOn" : "mySkills.pluginPacks.turnedOff", { name: plugin.name })
      );
    }
  };

  const handleDisableDuplicatePlugin = async (plugin: api.PluginInfo) => {
    if (await pluginInventory.setEnabled(plugin, false)) {
      toast.success(t("mySkills.pluginPacks.turnedOff", { name: plugin.name }));
    }
  };

  const selectedSkill = useMemo(
    () => skills.find((skill) => skill.id === detailSkillId) || null,
    [detailSkillId, skills]
  );
  const [skillEditor, setSkillEditor] = useState<SkillEditorMode | null>(null);
  // Bumped after an edit, so the open detail panel reads the new SKILL.md.
  const [docVersion, setDocVersion] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id || !viewedPreset) return;

      // Only reorder enabled skills (they are always at the front)
      const enabledSkills = filtered.filter((s) => s.preset_ids.includes(viewedPreset.id));
      const oldIndex = enabledSkills.findIndex((s) => s.id === active.id);
      const newIndex = enabledSkills.findIndex((s) => s.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return;

      const reordered = [...enabledSkills];
      const [moved] = reordered.splice(oldIndex, 1);
      reordered.splice(newIndex, 0, moved);

      // Optimistic update
      setPresetSkillOrder(reordered.map((s) => s.id));

      try {
        await api.reorderPresetSkills(viewedPreset.id, reordered.map((s) => s.id));
      } catch {
        // Revert on failure
        await api.getPresetSkillOrder(viewedPreset.id).then(setPresetSkillOrder).catch(() => {});
      }
    },
    [filtered, viewedPreset]
  );

  // Grouped order is source order, not the preset's order, so dragging would
  // move a skill to a position the user cannot see.
  const canDrag = !!viewedPreset && !groupBySource;

  const refreshGitStatus = useCallback(async () => {
    try {
      await api.gitBackupFetch().catch(() => {});
      const status = await api.gitBackupStatus();
      setGitStatus(status);
    } catch {
      // not critical
    }
  }, []);

  // Local-only status refresh: no `git fetch`, so it can fire from
  // dependency-driven effects without driving the file-watcher → refresh
  // → fetch feedback loop.
  const refreshGitStatusLocal = useCallback(async () => {
    try {
      const status = await api.gitBackupStatus();
      setGitStatus(status);
    } catch {
      // not critical
    }
  }, []);

  useEffect(() => {
    (async () => {
      const savedRemote = (await api.getSettings("git_backup_remote_url").catch(() => null))?.trim() || "";
      const status = await api.gitBackupStatus().catch(() => null);
      setGitStatus(status);
      // The saved setting is the single source of truth. Do not backfill from
      // `.git/config` — that made a cleared URL reappear after disconnect (#260).
      setGitRemoteConfig(savedRemote);
    })();
  }, []);

  useEffect(() => {
    const handleWindowFocus = () => {
      refreshGitStatus();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshGitStatus();
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshGitStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshGitStatusLocal();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [skills, refreshGitStatusLocal]);

  useEffect(() => {
    let cancelled = false;
    const loadToggles = async () => {
      if (!selectedSkill || !viewedPreset) {
        setToolToggles(null);
        return;
      }
      if (!selectedSkill.preset_ids.includes(viewedPreset.id)) {
        setToolToggles(null);
        return;
      }
      try {
        const toggles = await api.getSkillToolToggles(selectedSkill.id, viewedPreset.id);
        if (!cancelled) setToolToggles(toggles);
      } catch {
        if (!cancelled) setToolToggles(null);
      }
    };
    loadToggles();
    return () => {
      cancelled = true;
    };
  }, [selectedSkill, viewedPreset]);

  const handleToggleSkillTool = async (toolKey: string, enabled: boolean) => {
    if (!selectedSkill || !viewedPreset) return;
    setTogglingToolKey(toolKey);
    try {
      await api.setSkillToolToggle(selectedSkill.id, viewedPreset.id, toolKey, enabled);
      const displayName = getToolDisplayName(toolKey, tools);
      toast.success(
        enabled
          ? t("mySkills.agentToggleEnabled", { agent: displayName })
          : t("mySkills.agentToggleDisabled", { agent: displayName })
      );
      const [, toggles] = await Promise.all([
        refreshManagedSkills(),
        api.getSkillToolToggles(selectedSkill.id, viewedPreset.id),
      ]);
      setToolToggles(toggles);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
      await refreshManagedSkills();
    } finally {
      setTogglingToolKey(null);
    }
  };

  /**
   * Turn a whole pack on or off for one agent, through the same calls a card's
   * agent dot makes, one skill at a time so one failure does not stop the rest.
   */
  const handleTogglePackTarget = async (
    groupKey: string,
    sourceLabel: string,
    groupSkills: ManagedSkill[],
    toolKey: string,
  ) => {
    const { enable, skills: targets } = packToggle(groupSkills, toolKey);
    await runPackTargets(groupKey, sourceLabel, targets, toolKey, enable);
  };

  /** Deploy or remove exactly `targets` on one agent, reporting one summary. */
  const runPackTargets = async (
    groupKey: string,
    sourceLabel: string,
    targets: ManagedSkill[],
    toolKey: string,
    enable: boolean,
  ) => {
    if (togglingPack || togglingTarget || targets.length === 0) return;
    setTogglingPack({ group: groupKey, tool: toolKey });
    const agent = getToolDisplayName(toolKey, tools);
    let done = 0;
    let failed = 0;
    try {
      for (const skill of targets) {
        try {
          if (enable) await api.syncSkillToTool(skill.id, toolKey);
          else await api.unsyncSkillFromTool(skill.id, toolKey);
          done++;
        } catch {
          failed++;
        }
      }
      if (done > 0) {
        toast.success(
          t(enable ? "mySkills.sourceGroup.packInstalled" : "mySkills.sourceGroup.packRemoved", {
            count: done,
            source: sourceLabel,
            agent,
          })
        );
      }
      if (failed > 0) {
        toast.error(t("mySkills.sourceGroup.packFailed", { count: failed, agent }));
      }
    } finally {
      await Promise.all([refreshManagedSkills(), refreshTools()]);
      setTogglingPack(null);
    }
  };

  const handleToggleSkillTarget = useCallback(
    async (skill: ManagedSkill, toolKey: string, enabled: boolean) => {
      if (togglingTarget) return;
      setTogglingTarget({ skillId: skill.id, tool: toolKey });
      const displayName = getToolDisplayName(toolKey, tools);
      try {
        if (enabled) {
          await api.syncSkillToTool(skill.id, toolKey);
          toast.success(t("mySkills.targetInstalled", { name: skill.name, agent: displayName }));
        } else {
          await api.unsyncSkillFromTool(skill.id, toolKey);
          toast.success(t("mySkills.targetUninstalled", { name: skill.name, agent: displayName }));
        }
        await refreshManagedSkills();
      } catch (error: unknown) {
        toast.error(getErrorMessage(error, t("common.error")));
        await refreshManagedSkills();
      } finally {
        setTogglingTarget(null);
      }
    },
    [togglingTarget, tools, t, refreshManagedSkills]
  );

  const scheduleRefreshAfterDelete = useCallback(() => {
    if (refreshAfterDeleteRef.current !== null) {
      window.clearTimeout(refreshAfterDeleteRef.current);
    }
    refreshAfterDeleteRef.current = window.setTimeout(() => {
      refreshAfterDeleteRef.current = null;
      void Promise.all([refreshManagedSkills(), refreshPresets()]);
    }, 300);
  }, [refreshManagedSkills, refreshPresets]);

  useEffect(() => {
    return () => {
      if (refreshAfterDeleteRef.current !== null) {
        window.clearTimeout(refreshAfterDeleteRef.current);
      }
    };
  }, []);

  // Copies a delete kept (edited in a project) or could not remove: still on
  // disk, so an agent may still load them.
  const reportLeftBehind = useCallback(
    (left: api.BatchDeleteSkillsResult["left_behind"]) => {
      if (left.length === 0) return;
      toast.warning(t("mySkills.deleteLeftBehind", { count: left.length }), {
        description: left.map((l) => `${l.path}: ${l.reason}`).join("\n"),
        duration: 15000,
      });
    },
    [t],
  );

  const handleDeleteSkill = useCallback(
    (skill: ManagedSkill) => {
      setDeletingIds((prev) => {
        if (prev.has(skill.id)) return prev;
        const next = new Set(prev);
        next.add(skill.id);
        return next;
      });
      void (async () => {
        try {
          const result = await api.deleteManagedSkill(skill.id);
          if (selectedSkill?.id === skill.id) closeSkillDetail();
          toast.success(`${skill.name} ${t("mySkills.deleted")}`);
          reportLeftBehind(result.left_behind);
        } catch (error: unknown) {
          toast.error(getErrorMessage(error, t("common.error")));
        } finally {
          setDeletingIds((prev) => {
            if (!prev.has(skill.id)) return prev;
            const next = new Set(prev);
            next.delete(skill.id);
            return next;
          });
          scheduleRefreshAfterDelete();
        }
      })();
    },
    [selectedSkill, closeSkillDetail, t, scheduleRefreshAfterDelete, reportLeftBehind]
  );

  const handleBatchDelete = async () => {
    const ids = Array.from(selectedIds);
    try {
      const result = await api.deleteManagedSkills(ids);
      if (selectedSkill && ids.includes(selectedSkill.id) && !result.failed.includes(selectedSkill.id)) {
        closeSkillDetail();
      }
      if (result.deleted > 0) {
        toast.success(t("mySkills.batchDeleted", { count: result.deleted }));
      }
      if (result.failed.length > 0) {
        toast.error(t("mySkills.batchDeleteFailed", { count: result.failed.length }), {
          description: result.errors.map((e) => `${e.name || e.skill_id}: ${e.reason}`).join("\n"),
        });
      }
      reportLeftBehind(result.left_behind);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    } finally {
      exitMultiSelect();
      setBatchDeleteConfirm(false);
      await Promise.all([refreshManagedSkills(), refreshPresets()]);
    }
  };

  const handleBatchEditTags = async (adds: string[], removes: string[]) => {
    const selectedSkillsList = skills.filter((s) => selectedIds.has(s.id));
    let updated = 0;
    let failed = 0;
    for (const skill of selectedSkillsList) {
      const removeSet = new Set(removes);
      const remaining = skill.tags.filter((tag) => !removeSet.has(tag));
      const merged = [...remaining];
      for (const tag of adds) {
        if (!merged.includes(tag)) merged.push(tag);
      }
      const changed =
        merged.length !== skill.tags.length ||
        merged.some((tag, i) => tag !== skill.tags[i]);
      if (!changed) continue;
      try {
        await api.setSkillTags(skill.id, merged);
        updated++;
      } catch {
        failed++;
      }
    }
    if (updated > 0) {
      toast.success(t("mySkills.batchTagsUpdated", { count: updated }));
    }
    if (failed > 0) {
      toast.error(t("mySkills.batchTagsFailed", { count: failed }));
    }
    await refreshManagedSkills();
    await refreshAllTags();
  };

  const handleBatchTogglePreset = async () => {
    if (!viewedPreset || batchToggling) return;
    const enabling = anyDisabled;
    let count = 0;
    let failed = 0;
    setBatchToggling(true);
    try {
      for (const skill of togglableSelectedSkills) {
        try {
          if (enabling) {
            await api.addSkillToPreset(skill.id, viewedPreset.id);
          } else {
            await api.removeSkillFromPreset(skill.id, viewedPreset.id);
          }
          count++;
        } catch {
          failed++;
          // continue with remaining
        }
      }
      if (count > 0) {
        toast.success(enabling
          ? t("mySkills.batchEnabled", { count })
          : t("mySkills.batchDisabled", { count }));
      }
      if (failed > 0) {
        toast.error(t("mySkills.batchToggleFailed", { count: failed }));
      }
      await Promise.all([refreshManagedSkills(), refreshPresets()]);
    } finally {
      setBatchToggling(false);
    }
  };

  const handleBatchSyncAgents = async (agentKeys: string[]) => {
    const selectedSkillsList = skills.filter((s) => selectedIds.has(s.id));
    let synced = 0;
    let failed = 0;
    for (const skill of selectedSkillsList) {
      for (const agentKey of agentKeys) {
        if (skill.targets.some((target) => target.tool === agentKey)) continue;
        try {
          await api.syncSkillToTool(skill.id, agentKey);
          synced++;
        } catch {
          failed++;
        }
      }
    }
    if (synced > 0) {
      toast.success(t("mySkills.batchSynced", { count: synced }));
    }
    if (failed > 0) {
      toast.error(t("mySkills.batchSyncFailed", { count: failed }));
    }
    await Promise.all([refreshManagedSkills(), refreshTools()]);
  };

  const handleBatchAddPresets = async (presetIds: string[]) => {
    const selectedSkillsList = skills.filter((s) => selectedIds.has(s.id));
    let added = 0;
    let failed = 0;
    for (const skill of selectedSkillsList) {
      for (const presetId of presetIds) {
        if (skill.preset_ids.includes(presetId)) continue;
        try {
          await api.addSkillToPreset(skill.id, presetId);
          added++;
        } catch {
          failed++;
        }
      }
    }
    if (added > 0) {
      toast.success(t("mySkills.batchPresetAdded", { count: added }));
    }
    if (failed > 0) {
      toast.error(t("mySkills.batchPresetFailed", { count: failed }));
    }
    await Promise.all([refreshManagedSkills(), refreshPresets()]);
  };

  const handleToggleDetailPreset = async (preset: Preset) => {
    if (!selectedSkill) return;
    setTogglingDetailPresetId(preset.id);
    try {
      const enabledInPreset = selectedSkill.preset_ids.includes(preset.id);
      if (enabledInPreset) {
        await api.removeSkillFromPreset(selectedSkill.id, preset.id);
        toast.success(`${selectedSkill.name} ${t("mySkills.disabledInPreset")}`);
      } else {
        await api.addSkillToPreset(selectedSkill.id, preset.id);
        toast.success(`${selectedSkill.name} ${t("mySkills.enabledInPreset")}`);
      }
      await Promise.all([refreshManagedSkills(), refreshPresets()]);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    } finally {
      setTogglingDetailPresetId(null);
    }
  };

  const handleBatchRefresh = async (ids?: string[]) => {
    const targetIds = ids ? new Set(ids) : selectedIds;
    const refreshableSkills = skills.filter((skill) => targetIds.has(skill.id) && canRefresh(skill));
    if (refreshableSkills.length === 0) return;

    setBatchUpdating(true);
    try {
      const result = await api.batchUpdateSkills(refreshableSkills.map((skill) => skill.id));
      if (result.refreshed > 0) {
        toast.success(t("mySkills.batchUpdated", { count: result.refreshed }));
      }
      if (result.unchanged > 0) {
        toast.info(t("mySkills.batchAlreadyUpToDate", { count: result.unchanged }));
      }
      if (result.held_back.length > 0) {
        toast.warning(
          t("mySkills.batchHeldBack", {
            count: result.held_back.length,
            names: result.held_back.slice(0, 3).join("、"),
          })
        );
      }
      if (result.failed.length > 0) {
        toast.error(t("mySkills.batchUpdateFailed", { count: result.failed.length }));
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    } finally {
      await refreshManagedSkills();
      setBatchUpdating(false);
    }
  };

  /** The update the user has been asked to confirm, and what it would remove. */
  const [pendingRemoval, setPendingRemoval] = useState<{
    skill: ManagedSkill;
    removals: api.PendingRemoval[];
    approval: string | null;
    /** Set when the pending replacement is a relink, so confirming re-uses the
     *  directory the user already chose instead of asking for it again. */
    relinkSource?: string;
  } | null>(null);

  const handleUpdateAvailableSkills = async () => {
    const updatableSkills = skills.filter(
      (skill) => skill.update_status === "update_available" && canRefresh(skill)
    );
    if (updatableSkills.length === 0) return;

    setBatchUpdating(true);
    try {
      const result = await api.batchUpdateSkills(updatableSkills.map((skill) => skill.id));
      if (result.refreshed > 0) {
        toast.success(t("mySkills.batchUpdated", { count: result.refreshed }));
      }
      if (result.unchanged > 0) {
        toast.info(t("mySkills.batchAlreadyUpToDate", { count: result.unchanged }));
      }
      if (result.held_back.length > 0) {
        toast.warning(
          t("mySkills.batchHeldBack", {
            count: result.held_back.length,
            names: result.held_back.slice(0, 3).join("、"),
          })
        );
      }
      if (result.failed.length > 0) {
        toast.error(t("mySkills.batchUpdateFailed", { count: result.failed.length }));
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    } finally {
      await refreshManagedSkills();
      setBatchUpdating(false);
    }
  };

  // Quality findings, for the problem markers on pack cards. Optional: the
  // library never waits on it.
  const [qualityById, setQualityById] = useState<Map<string, SkillFinding[]>>(new Map());
  useEffect(() => {
    let live = true;
    api
      .checkLibraryQuality()
      .then((rows) => {
        if (live) setQualityById(new Map(rows.map((r) => [r.skill_id, r.findings])));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [skills]);
  const skillProblems = useCallback(
    (skill: ManagedSkill) => (qualityById.get(skill.id) ?? []).filter((f) => f.severity !== "info"),
    [qualityById],
  );
  const skillHasUpdate = useCallback(
    (skill: ManagedSkill) => skill.update_status === "update_available" && canRefresh(skill),
    [],
  );

  // A pack's preset switch: all on when anything is off, otherwise all off.
  const [packToggling, setPackToggling] = useState<string | null>(null);
  const handlePackPresetToggle = async (groupKey: string, packSkills: ManagedSkill[]) => {
    if (!viewedPreset || packToggling) return;
    const enabling = packSkills.some((s) => !s.preset_ids.includes(viewedPreset.id));
    const targets = packSkills.filter((s) => s.preset_ids.includes(viewedPreset.id) !== enabling);
    setPackToggling(groupKey);
    let failed = 0;
    try {
      for (const skill of targets) {
        try {
          if (enabling) await api.addSkillToPreset(skill.id, viewedPreset.id);
          else await api.removeSkillFromPreset(skill.id, viewedPreset.id);
        } catch {
          failed++;
        }
      }
      const done = targets.length - failed;
      if (done > 0) {
        toast.success(
          enabling ? t("mySkills.batchEnabled", { count: done }) : t("mySkills.batchDisabled", { count: done }),
        );
      }
      if (failed > 0) toast.error(t("mySkills.batchToggleFailed", { count: failed }));
      await Promise.all([refreshManagedSkills(), refreshPresets()]);
    } finally {
      setPackToggling(null);
    }
  };

  const handleTogglePreset = async (skill: ManagedSkill) => {
    if (!viewedPreset) return;
    const enabledInPreset = skill.preset_ids.includes(viewedPreset.id);
    if (enabledInPreset) {
      await api.removeSkillFromPreset(skill.id, viewedPreset.id);
      toast.success(`${skill.name} ${t("mySkills.disabledInPreset")}`);
    } else {
      await api.addSkillToPreset(skill.id, viewedPreset.id);
      toast.success(`${skill.name} ${t("mySkills.enabledInPreset")}`);
    }
    await Promise.all([refreshManagedSkills(), refreshPresets()]);
  };

  const handleCheckAllUpdates = async () => {
    setCheckingAll(true);
    try {
      await api.checkAllSkillUpdates(true);
      toast.success(t("mySkills.updateActions.checkedAll"));
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    } finally {
      await refreshManagedSkills();
      setCheckingAll(false);
    }
  };

  const handleCheckUpdate = async (skill: ManagedSkill) => {
    setCheckingSkillId(skill.id);
    try {
      await api.checkSkillUpdate(skill.id, true);
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
      await refreshManagedSkills();
    } finally {
      setCheckingSkillId(null);
    }
  };

  const handleRefreshSkill = async (skill: ManagedSkill, approvedRemovals?: string) => {
    setUpdatingSkillId(skill.id);
    try {
      if (skill.source_type === "local" || skill.source_type === "import") {
        const result = await api.reimportLocalSkill(skill.id, approvedRemovals);
        if (result.pending_removals.length > 0) {
          setPendingRemoval({
            skill,
            removals: result.pending_removals,
            approval: result.removal_approval,
          });
          return;
        }
        toast.success(t("mySkills.updateActions.reimported"));
      } else {
        const result = await api.updateSkill(skill.id, approvedRemovals);
        // Nothing was changed: the update would have taken away files the new
        // version does not have. Show them and let the user decide (#256).
        if (result.pending_removals.length > 0) {
          setPendingRemoval({
            skill,
            removals: result.pending_removals,
            approval: result.removal_approval,
          });
          return;
        }
        if (result.content_changed) {
          toast.success(t("mySkills.updateActions.updated"));
        } else {
          toast.info(t("mySkills.updateActions.alreadyUpToDate"));
        }
      }
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
      await refreshManagedSkills();
    } finally {
      setUpdatingSkillId(null);
    }
  };

  const handleRelinkSource = async (
    skill: ManagedSkill,
    presetSource?: string,
    approvedRemovals?: string,
  ) => {
    const selected =
      presetSource ?? (await dialogOpen({ directory: true, multiple: false }));
    if (!selected || Array.isArray(selected)) return;

    setUpdatingSkillId(skill.id);
    try {
      const result = await api.relinkLocalSkillSource(
        skill.id,
        selected,
        approvedRemovals,
      );
      if (result.pending_removals.length > 0) {
        setPendingRemoval({
          skill,
          removals: result.pending_removals,
          approval: result.removal_approval,
          relinkSource: selected,
        });
        return;
      }
      toast.success(t("mySkills.updateActions.relinked"));
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
      await refreshManagedSkills();
    } finally {
      setUpdatingSkillId(null);
    }
  };

  const handleDetachSource = async (skill: ManagedSkill) => {
    setUpdatingSkillId(skill.id);
    try {
      await api.detachLocalSkillSource(skill.id);
      toast.success(t("mySkills.updateActions.detachedSource"));
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
      await refreshManagedSkills();
    } finally {
      setUpdatingSkillId(null);
    }
  };

  const handleAddTag = async (skill: ManagedSkill, inputValue?: string) => {
    const trimmed = (inputValue ?? tagInput).trim();
    if (!trimmed || skill.tags.includes(trimmed)) {
      setTagInput("");
      return;
    }
    try {
      await api.setSkillTags(skill.id, [...skill.tags, trimmed]);
      toast.success(t("mySkills.tags.tagAdded"));
      setTagEditSkillId(null);
      setTagInput("");
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    }
  };

  const handleRemoveTag = async (skill: ManagedSkill, tagToRemove: string) => {
    try {
      await api.setSkillTags(skill.id, skill.tags.filter((t) => t !== tagToRemove));
      toast.success(t("mySkills.tags.tagsUpdated"));
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    }
  };

  // Replace `oldTag` with `newTag` in the active filter set so the current
  // filtering survives a rename/delete.
  const replaceTagInFilters = (oldTag: string, newTag?: string) =>
    setTagFilters((prev) => {
      if (!prev.has(oldTag)) return prev;
      const next = new Set(prev);
      next.delete(oldTag);
      if (newTag) next.add(newTag);
      return next;
    });

  // Throws on failure so the rename dialog stays open (it only closes after a
  // resolved onRename), matching how RenamePresetDialog behaves.
  const handleRenameTag = async (newName: string) => {
    const oldName = tagToRename;
    if (oldName === null) return;
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;
    try {
      await api.renameTag(oldName, trimmed);
      replaceTagInFilters(oldName, trimmed);
      toast.success(t("mySkills.tags.tagRenamed"));
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
      throw error;
    }
  };

  const handleDeleteTag = async () => {
    const tag = tagToDelete;
    if (tag === null) return;
    try {
      await api.deleteTag(tag);
      replaceTagInFilters(tag);
      toast.success(t("mySkills.tags.tagDeleted"));
      await refreshManagedSkills();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, t("common.error")));
    }
  };

  const getTagOptions = (skill: ManagedSkill, keyword: string) => {
    const needle = keyword.trim().toLowerCase();
    return allTags.filter((tag) => {
      if (skill.tags.includes(tag)) return false;
      if (!needle) return true;
      return tag.toLowerCase().includes(needle);
    });
  };

  type GitToolbarMode =
    | "loading"
    | "uninitialized"
    | "needs_remote"
    | "needs_fix"
    | "up_to_date"
    | "pending_changes";

  const getGitToolbarMode = (): GitToolbarMode => {
    if (!gitStatus) return "loading";
    if (!gitStatus.is_repo) return "uninitialized";
    if (!gitStatus.remote_url && !gitRemoteConfig) return "needs_remote";
    if (
      gitStatus.upstream_health === "unrelated_histories"
      || gitStatus.upstream_health === "detached"
    ) {
      return "needs_fix";
    }
    // First-push case: remote is set but upstream tracking is not yet established.
    // Treat as a normal pending sync — the push path will set upstream automatically.
    if (gitStatus.upstream_health === "no_upstream") {
      return "pending_changes";
    }
    if (gitStatus.has_changes || gitStatus.ahead > 0 || gitStatus.behind > 0) {
      return "pending_changes";
    }
    return "up_to_date";
  };

  const getGitStatusMeta = (mode: GitToolbarMode) => {
    if (mode === "loading") {
      return {
        icon: Loader2,
        label: t("backup.status.loading"),
        className: "text-muted",
        iconClassName: "animate-spin",
      };
    }
    if (mode === "uninitialized" || mode === "needs_remote") {
      return {
        icon: GitBranch,
        label: t("backup.status.notConnected"),
        className: "text-muted",
        iconClassName: "",
      };
    }
    if (mode === "needs_fix") {
      return {
        icon: Wrench,
        label: t("backup.status.needsFix"),
        className: "text-red-500",
        iconClassName: "",
      };
    }
    if (mode === "pending_changes") {
      return {
        icon: ArrowUpCircle,
        label: t("backup.status.pending"),
        className: "text-amber-600 dark:text-amber-400",
        iconClassName: "",
      };
    }
    return {
      icon: CheckCircle2,
      label: t("backup.status.synced"),
      className: "text-muted",
      iconClassName: "",
    };
  };

  const sourceIcon = (type: string) => {
    switch (type) {
      case "git":
      case "skillssh":
        return <Github className="h-3 w-3" />;
      case "local":
      case "import":
        return <HardDrive className="h-3 w-3" />;
      default:
        return <Globe className="h-3 w-3" />;
    }
  };

  const canRefresh = (skill: ManagedSkill) =>
    skill.source_type === "git" ||
    skill.source_type === "skillssh" ||
    ((skill.source_type === "local" || skill.source_type === "import") && !!skill.source_ref);

  const anyRefreshableSelected = useMemo(
    () => skills.some((skill) => selectedIds.has(skill.id) && canRefresh(skill)),
    [skills, selectedIds]
  );
  const availableUpdateCount = useMemo(
    () => skills.filter((skill) => skill.update_status === "update_available" && canRefresh(skill)).length,
    [skills]
  );
  const refreshableSelectedCount = useMemo(
    () => skills.filter((skill) => selectedIds.has(skill.id) && canRefresh(skill)).length,
    [skills, selectedIds]
  );
  /**
   * Only the selected skills the toggle would actually change — a mixed selection
   * enables the ones that are off, so the button must not count the rest.
   */
  const togglableSelectedSkills = useMemo(() => {
    if (!viewedPreset) return [];
    const enabling = anyDisabled;
    return skills.filter((skill) => {
      if (!selectedIds.has(skill.id)) return false;
      return skill.preset_ids.includes(viewedPreset.id) !== enabling;
    });
  }, [skills, selectedIds, viewedPreset, anyDisabled]);

  const sourceTypeLabel = (skill: ManagedSkill) =>
    skill.source_type === "skillssh" ? "skills.sh" : skill.source_type;

  const refreshLabel = (skill: ManagedSkill) =>
    skill.source_type === "local" || skill.source_type === "import"
      ? t("mySkills.updateActions.reimport")
      : t("mySkills.updateActions.update");

  const statusBadge = (skill: ManagedSkill) => {
    if (skill.update_status === "update_available") {
      const behind = behindText(skill);
      return {
        label: behind ? `Update · ${behind}` : "Update",
        className: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
      };
    }
    if (skill.update_status === "source_missing") {
      return {
        label: t("mySkills.updateStatus.sourceMissing"),
        className: "bg-red-500/10 text-red-600 dark:text-red-300",
      };
    }
    if (skill.update_status === "error") {
      return {
        label: t("mySkills.updateStatus.error"),
        className: "bg-red-500/10 text-red-600 dark:text-red-300",
      };
    }
    return null;
  };

  return (
    <div className="app-page">
      <div className="app-page-header pr-2 pb-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="app-page-title flex items-center gap-2">
          {viewedPreset ? viewedPreset.name : t("mySkills.title")}
          <span className="app-badge">
            {skills.length}
          </span>
        </h1>
        <button
          type="button"
          onClick={() => setSkillEditor({ kind: "create" })}
          className="app-button-secondary inline-flex shrink-0 items-center gap-1.5"
        >
          <FilePlus className="h-3.5 w-3.5" />
          {t("authoring.newSkill")}
        </button>
      </div>
      {viewedPreset ? (
        <PresetBudgetStrip
          presetId={viewedPreset.id}
          memberKey={skills
            .filter((s) => s.preset_ids.includes(viewedPreset.id))
            .map((s) => `${s.id}:${s.updated_at}`)
            .join(",")}
        />
      ) : null}

      <div className="app-toolbar">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full min-w-0 max-w-[280px]">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("mySkills.searchPlaceholder")}
              className="app-input w-full pl-9 font-medium"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>

          <Popover
            label={t("mySkills.filtersPanel.title")}
            panelClassName="w-80"
            triggerClassName={cn(
              "app-toolbar-button app-toolbar-button-secondary",
              filterChips.length > 0 && "border-accent/40 text-accent-light"
            )}
            trigger={
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {t("mySkills.filtersPanel.title")}
                {filterChips.length > 0 ? (
                  <span className="rounded-full bg-accent px-1.5 text-[11px] tabular-nums text-white">
                    {filterChips.length}
                  </span>
                ) : null}
              </>
            }
          >
            {() => (
              <div className="flex flex-col gap-3 p-1">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-muted">{t("mySkills.filtersPanel.type")}</span>
                  <ChannelPills
                    channels={channels}
                    selected={channelFilters}
                    onToggle={(channel) => setChannelFilters(toggleFilter(channelFilters, channel))}
                    className="gap-1"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-muted">{t("mySkills.filtersPanel.source")}</span>
                  <SourcePicker
                    candidates={sourceOptions}
                    selected={sourceSelection}
                    onChange={setSourceSelection}
                  />
                </div>
                {(allTags.length > 0 || hasUntaggedSkill) && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-muted">{t("mySkills.tags.filter")}</span>
                    <TagFilterPills
                      tags={allTags}
                      selected={tagFilters}
                      onToggle={(tag) => setTagFilters(toggleFilter(tagFilters, tag))}
                      onClear={() => setTagFilters(new Set())}
                      hasUntagged={hasUntaggedSkill}
                      onTagContextMenu={(tag, event) =>
                        setTagMenu({
                          tag,
                          x: Math.min(event.clientX, window.innerWidth - 160),
                          y: Math.min(event.clientY, window.innerHeight - 90),
                        })
                      }
                      className="gap-1"
                    />
                  </div>
                )}
              </div>
            )}
          </Popover>

          {viewedPreset && (
            <div className="app-segmented app-toolbar-segmented shrink-0">
              {(["all", "enabled", "available"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setFilterMode(mode)}
                  className={cn(
                    "app-segmented-button",
                    filterMode === mode && "app-segmented-button-active"
                  )}
                >
                  {t(`mySkills.filters.${mode}`)}
                </button>
              ))}
            </div>
          )}

        </div>

        {/* Keep all library actions in one toolbar so they wrap together. */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="app-segmented app-toolbar-segmented shrink-0">
            {(() => {
              const mode = getGitToolbarMode();
              const meta = getGitStatusMeta(mode);
              const Icon = meta.icon;
              const backupNeedsYou = mode === "needs_fix" || mode === "pending_changes";
              const busy = checkingAll || batchUpdating;
              const item =
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-surface-hover disabled:opacity-50";
              return (
                <Popover
                  label={t("mySkills.maintenance.title")}
                  align="right"
                  panelClassName="w-64"
                  triggerClassName="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-secondary"
                  trigger={
                    <>
                      <RefreshCw className={cn("h-3.5 w-3.5", busy && "animate-spin")} />
                      {t("mySkills.maintenance.title")}
                      {availableUpdateCount > 0 ? (
                        <span className="rounded-full bg-accent px-1.5 text-[11px] tabular-nums text-white">
                          {availableUpdateCount}
                        </span>
                      ) : backupNeedsYou ? (
                        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      ) : null}
                    </>
                  }
                >
                  {(close) => (
                    <div className="flex flex-col">
                      {availableUpdateCount > 0 ? (
                        <button
                          type="button"
                          disabled={batchUpdating}
                          onClick={() => { close(); void handleUpdateAvailableSkills(); }}
                          className={cn(item, "font-medium text-accent-light")}
                        >
                          <RotateCcw className={cn("h-3.5 w-3.5", batchUpdating && "animate-spin")} />
                          {t("mySkills.updateActions.updateAvailable", { count: availableUpdateCount })}
                        </button>
                      ) : (
                        <p className="px-2 py-1.5 text-[12px] text-muted">{t("mySkills.maintenance.upToDate")}</p>
                      )}
                      <button
                        type="button"
                        disabled={checkingAll}
                        onClick={() => { close(); void handleCheckAllUpdates(); }}
                        className={cn(item, "text-secondary")}
                      >
                        <RefreshCw className={cn("h-3.5 w-3.5", checkingAll && "animate-spin")} />
                        {t("mySkills.updateActions.checkAll")}
                      </button>
                      <span aria-hidden className="my-1 h-px bg-border-subtle" />
                      <button
                        type="button"
                        onClick={() => { close(); navigate("/backup"); }}
                        className={cn(item, meta.className)}
                      >
                        <Icon className={cn("h-3.5 w-3.5", meta.iconClassName)} />
                        {t("mySkills.maintenance.backup", { status: meta.label })}
                      </button>
                    </div>
                  )}
                </Popover>
              );
            })()}
            <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 self-center bg-border-subtle" />
            <button
              onClick={() => setViewMode("grid")}
              className={cn(
                "rounded-md p-2 transition-colors outline-none",
                viewMode === "grid" ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={cn(
                "rounded-md p-2 transition-colors outline-none",
                viewMode === "list" ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
              )}
            >
              <List className="h-4 w-4" />
            </button>
            {viewMode === "list" && (
            <button
              onClick={() => setGroupBySource(!groupBySource)}
              aria-pressed={groupBySource}
              className={cn(
                "rounded-md p-2 transition-colors outline-none",
                groupBySource ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
              )}
              title={t("mySkills.groupBySource")}
              aria-label={t("mySkills.groupBySource")}
            >
              <FolderTree className="h-4 w-4" />
            </button>
            )}

            {/* Selection can stay active in either view. */}
            <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 self-center bg-border-subtle" />
            <button
              type="button"
              aria-pressed={isMultiSelect}
              onClick={() => isMultiSelect ? exitMultiSelect() : setIsMultiSelect(true)}
              className={cn(
                "app-segmented-button inline-flex items-center gap-1.5 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-border",
                isMultiSelect && "app-segmented-button-active hover:bg-surface-active hover:text-secondary"
              )}
            >
              <SquareCheck className="h-4 w-4" />
              {isMultiSelect ? t("mySkills.cancelSelect") : t("mySkills.selectMode")}
            </button>
          </div>
        </div>
      </div>

      {filterChips.length > 0 && (
        <div className="-mt-2 -mb-3 flex flex-wrap items-center gap-1 px-1" aria-label={t("mySkills.filtersPanel.active")}>
          {filterChips.map((chip) => (
            <button
              key={`${chip.kind}:${chip.value}`}
              type="button"
              onClick={() => removeFilterChip(chip)}
              className="inline-flex items-center gap-1 rounded-full bg-accent-bg px-2 py-0.5 text-[12px] font-medium text-accent-light transition-colors hover:bg-accent/20"
              title={t("mySkills.filtersPanel.remove", { name: chip.label })}
            >
              {chip.label}
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearFilterChips}
            className="rounded-full px-2 py-0.5 text-[12px] text-muted transition-colors hover:text-secondary"
          >
            {t("mySkills.filtersPanel.clear")}
          </button>
        </div>
      )}

      {isMultiSelect && (
        <MultiSelectToolbar
          selectedCount={selectedIds.size}
          isAllSelected={isAllSelected}
          actions={[
            ...(viewedPreset && togglableSelectedSkills.length > 0
              ? [{
                  key: "toggle",
                  tone: "primary" as const,
                  label: anyDisabled
                    ? t("mySkills.batchEnable", { count: togglableSelectedSkills.length })
                    : t("mySkills.batchDisable", { count: togglableSelectedSkills.length }),
                  icon: anyDisabled
                    ? <CheckCircle2 className="h-3.5 w-3.5" />
                    : <Circle className="h-3.5 w-3.5" />,
                  busy: batchToggling,
                  onSelect: handleBatchTogglePreset,
                }]
              : []),
            {
              key: "sync",
              label: t("mySkills.batchSyncAgents", { count: selectedIds.size }),
              icon: <Share2 className="h-3.5 w-3.5" />,
              onSelect: () => setBatchSyncDialogOpen(true),
            },
            ...(presets.length > 0
              ? [{
                  key: "presets",
                  label: t("mySkills.batchAssignPresets", { count: selectedIds.size }),
                  icon: <Layers className="h-3.5 w-3.5" />,
                  onSelect: () => setBatchPresetDialogOpen(true),
                }]
              : []),
            {
              key: "tags",
              label: t("mySkills.batchEditTags", { count: selectedIds.size }),
              icon: <Tag className="h-3.5 w-3.5" />,
              onSelect: () => setBatchTagDialogOpen(true),
            },
          ]}
          overflowActions={[
            ...(anyRefreshableSelected
              ? [{
                  key: "update",
                  label: t("mySkills.batchUpdate", { count: refreshableSelectedCount }),
                  icon: <RotateCcw className="h-3.5 w-3.5" />,
                  busy: batchUpdating,
                  onSelect: () => void handleBatchRefresh(),
                }]
              : []),
            {
              key: "delete",
              tone: "danger" as const,
              label: t("mySkills.deleteSelected", { count: selectedIds.size }),
              icon: <Trash2 className="h-3.5 w-3.5" />,
              onSelect: () => setBatchDeleteConfirm(true),
            },
          ]}
          labels={{
            hint: t("mySkills.selectHint"),
            selected: t("mySkills.selectedCount", { count: selectedIds.size }),
            hiddenSelected: hiddenTexts.toolbarNote,
            selectAll: t("mySkills.selectAll"),
            deselectAll: t("mySkills.deselectAll"),
            cancel: t("common.cancel"),
            more: t("mySkills.moreActions"),
          }}
          onSelectAll={handleSelectAll}
          onCancel={exitMultiSelect}
        />
      )}

      {duplicates.length > 0 && (
        <div className="flex flex-col gap-2">
          {duplicates.map((dup) => (
            <DuplicatePackBanner
              key={dup.plugin.id}
              duplicate={dup}
              busy={
                togglingPack?.group === dup.groupKey ||
                pluginInventory.pending.has(dup.plugin.id)
              }
              onDisablePlugin={() => void handleDisableDuplicatePlugin(dup.plugin)}
              onRemoveLibraryCopies={() =>
                void runPackTargets(
                  dup.groupKey,
                  dup.groupLabel ?? dup.plugin.name,
                  dup.skills,
                  CLAUDE_CODE_KEY,
                  false
                )
              }
            />
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center pb-20 text-center">
          <Layers className="mb-4 h-12 w-12 text-faint" />
          {nothingEnabledYet ? (
            <>
              <h3 className="mb-1.5 text-[14px] font-semibold text-tertiary">
                {t("mySkills.presetEmpty.title")}
              </h3>
              <p className="text-[13px] text-muted">{t("mySkills.presetEmpty.hint")}</p>
              <button onClick={() => setFilterMode("all")} className="app-button-secondary mt-4">
                {t("mySkills.presetEmpty.showAll")}
              </button>
            </>
          ) : (
            <>
              <h3 className="mb-1.5 text-[14px] font-semibold text-tertiary">{t("mySkills.noSkills")}</h3>
              <p className="text-[13px] text-muted">
                {skills.length === 0 ? t("mySkills.addFirst") : t("mySkills.noMatch")}
              </p>
              {hasActiveFilters && (
                <button onClick={clearFilters} className="app-button-secondary mt-4">
                  {t("mySkills.clearFilters")}
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={filtered.map((s) => s.id)}
            strategy={viewMode === "grid" ? rectSortingStrategy : verticalListSortingStrategy}
          >
          <SkillRowsLayout
            rows={sourceRows}
            grid={viewMode === "grid"}
            onToggleGroup={(key, open) => setGroupOpen((prev) => ({ ...prev, [key]: open }))}
            cellOptions={{
              individual: {
                label: t("mySkills.packCard.individual"),
                open: groupOpen[INDIVIDUAL_KEY] ?? false,
                searching,
              },
              // Skills that need attention lead their card.
              priority: (s) => (skillProblems(s).length > 0 ? 0 : skillHasUpdate(s) ? 1 : 2),
            }}
            renderRow={(row, place) => {
            if (row.kind === "group") {
              const label = row.group.label || t("mySkills.sourcePicker.unknownSource");
              const groupIds = row.group.skills.map((s) => s.id);
              const color = sourceMeta.get(row.group.key)?.color ?? null;
              const selection = isMultiSelect
                ? groupSelectionState(selectedIds, groupIds)
                : "none";
              const refreshableInGroup = row.group.skills.filter(canRefresh).map((s) => s.id);

              return (
                <SourceGroupHeader
                  key={`group-${row.group.key}`}
                  label={label}
                  count={row.group.count}
                  skills={row.group.skills}
                  color={color}
                  collapsible={row.collapsible}
                  expanded={row.expanded}
                  onToggleOpen={() =>
                    setGroupOpen((prev) => ({ ...prev, [row.group.key]: !row.expanded }))
                  }
                  inPanel={place === "packHeader"}
                  alsoPlugin={duplicateGroupKeys.has(row.group.key)}
                  selection={selection}
                  onToggleSelect={() => {
                    if (!isMultiSelect) setIsMultiSelect(true);
                    toggleSelectMany(groupIds);
                  }}
                  tools={tools}
                  onTogglePackAgent={(toolKey) =>
                    void handleTogglePackTarget(row.group.key, label, row.group.skills, toolKey)
                  }
                  pendingAgentKey={togglingPack?.group === row.group.key ? togglingPack.tool : null}
                  health={{
                    updates: row.group.skills.filter(skillHasUpdate).length,
                    issues: row.group.skills.filter((s) => skillProblems(s).length > 0).length,
                    unused: row.group.skills.filter((s) => unusedSkillIds.has(s.id)).length,
                  }}
                  presetProgress={
                    viewedPreset
                      ? {
                          enabled: row.group.skills.filter((s) => s.preset_ids.includes(viewedPreset.id)).length,
                          total: row.group.skills.length,
                          busy: packToggling === row.group.key,
                          onToggle: () => void handlePackPresetToggle(row.group.key, row.group.skills),
                        }
                      : null
                  }
                  agentsDisabled={!!togglingPack || !!togglingTarget}
                  actions={[
                    {
                      key: "sync",
                      label: t("mySkills.batchSyncAgents", { count: groupIds.length }),
                      icon: <Share2 className="h-3.5 w-3.5" />,
                      onSelect: () => {
                        selectSourceGroup(groupIds);
                        setBatchSyncDialogOpen(true);
                      },
                    },
                    ...(presets.length > 0
                      ? [{
                          key: "presets",
                          label: t("mySkills.batchAssignPresets", { count: groupIds.length }),
                          icon: <Layers className="h-3.5 w-3.5" />,
                          onSelect: () => {
                            selectSourceGroup(groupIds);
                            setBatchPresetDialogOpen(true);
                          },
                        }]
                      : []),
                    {
                      key: "tags",
                      label: t("mySkills.batchEditTags", { count: groupIds.length }),
                      icon: <Tag className="h-3.5 w-3.5" />,
                      onSelect: () => {
                        selectSourceGroup(groupIds);
                        setBatchTagDialogOpen(true);
                      },
                    },
                    ...(refreshableInGroup.length > 0
                      ? [{
                          key: "update",
                          label: t("mySkills.batchUpdate", { count: refreshableInGroup.length }),
                          icon: <RotateCcw className="h-3.5 w-3.5" />,
                          disabled: batchUpdating,
                          onSelect: () => void handleBatchRefresh(refreshableInGroup),
                        }]
                      : []),
                    {
                      key: "delete",
                      danger: true,
                      label: t("mySkills.deleteSelected", { count: groupIds.length }),
                      icon: <Trash2 className="h-3.5 w-3.5" />,
                      onSelect: () => {
                        selectSourceGroup(groupIds);
                        setBatchDeleteConfirm(true);
                      },
                    },
                  ]}
                />
              );
            }

            const skill = row.skill;
            const enabledInPreset = viewedPreset
              ? skill.preset_ids.includes(viewedPreset.id)
              : false;
            const badge = statusBadge(skill);
            const hasUpdate =
              skill.update_status === "update_available" && canRefresh(skill);
            // The header pill is hidden in multi-select, so the body badge has to
            // take over — otherwise the update state vanishes entirely.
            const showUpdatePill = hasUpdate && !isMultiSelect;
            const isMissingLocalSource =
              skill.update_status === "source_missing"
              && (skill.source_type === "local" || skill.source_type === "import");
            const displayName = skillDisplayNames.get(skill.id) || skill.name;
            const { color: sourceColor, label: sourceLabel } = skillSourceMeta(skill);

            if (place === "packItem") {
              return (
                <div
                  className={cn(
                    "group relative flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-surface-hover",
                    isMultiSelect && selectedIds.has(skill.id) && "bg-accent-bg"
                  )}
                  title={skill.description || displayName}
                  onClick={() =>
                    isMultiSelect ? toggleSelect(skill.id) : openSkillDetailById(skill.id)
                  }
                >
                  {deletingIds.has(skill.id) && (
                    <Loader2 className="absolute right-1.5 h-3.5 w-3.5 animate-spin text-muted" />
                  )}
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                    {isMultiSelect ? (
                      selectedIds.has(skill.id)
                        ? <SquareCheck className="h-3.5 w-3.5 text-accent" />
                        : <Square className="h-3.5 w-3.5 text-faint" />
                    ) : (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          enabledInPreset ? "bg-accent-light" : "bg-surface-active"
                        )}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-secondary group-hover:text-primary">
                    {displayName}
                  </span>
                  {unusedSkillIds.has(skill.id) && (
                    <span
                      className="shrink-0 rounded-full bg-surface-hover px-1.5 text-[11px] text-muted"
                      title={t("mySkills.packCard.unusedHint")}
                    >
                      {t("mySkills.packCard.unusedTag")}
                    </span>
                  )}
                  {skillProblems(skill).length > 0 && (
                    <span
                      className="shrink-0 text-rose-500"
                      title={String(
                        t(`quality.codes.${skillProblems(skill)[0].code}`, {
                          ...skillProblems(skill)[0].params,
                          defaultValue: skillProblems(skill)[0].message,
                        }),
                      )}
                      aria-label={t("mySkills.packCard.issues", { count: skillProblems(skill).length })}
                    >
                      <AlertTriangle className="h-3 w-3" />
                    </span>
                  )}
                  {conflictIds.has(skill.id) && (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                      title={t("mySkills.needsAttentionHint")}
                    />
                  )}
                  {showUpdatePill && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRefreshSkill(skill); }}
                      disabled={updatingSkillId === skill.id}
                      className="shrink-0 rounded-md p-0.5 text-amber-600 transition-colors hover:bg-amber-500/15 disabled:opacity-50 dark:text-amber-400"
                      title={behindText(skill) ? `${refreshLabel(skill)} · ${behindText(skill)}` : refreshLabel(skill)}
                      aria-label={refreshLabel(skill)}
                    >
                      <RotateCcw className={cn("h-3 w-3", updatingSkillId === skill.id && "animate-spin")} />
                    </button>
                  )}
                  {viewedPreset && !isMultiSelect && (
                    <span onClick={(e) => e.stopPropagation()} className="shrink-0">
                      <ToggleSwitch
                        checked={enabledInPreset}
                        onChange={() => handleTogglePreset(skill)}
                        title={enabledInPreset ? t("mySkills.enabledButton") : t("mySkills.enable")}
                      />
                    </span>
                  )}
                </div>
              );
            }

            if (viewMode === "grid") {
              return (
                <SortableSkillItem
                  key={skill.id}
                  id={skill.id}
                  disabled={!canDrag}
                  className={
                    tagEditSkillId === skill.id || menuSkillId === skill.id
                      ? "relative z-30"
                      : undefined
                  }
                  handleTitle={t("mySkills.dragToReorder")}
                  handleClassName="absolute inset-0 flex cursor-grab items-center justify-center rounded-md text-faint opacity-0 transition-opacity hover:text-muted group-hover:opacity-100 active:cursor-grabbing"
                >
                {(dragHandle) => (
                <div
                  className={cn(
                    "app-panel group relative flex h-full cursor-pointer flex-col shadow-card transition-all hover:-translate-y-px hover:border-border hover:shadow-card-hover",
                    isMultiSelect && selectedIds.has(skill.id) && "ring-1 ring-accent border-accent/40"
                  )}
                  onClick={() =>
                    isMultiSelect ? toggleSelect(skill.id) : openSkillDetailById(skill.id)
                  }
                >
                  {sourceColor && (
                    <span
                      aria-hidden
                      title={sourceLabel ?? undefined}
                      className={cn("absolute top-3 bottom-3 left-0 w-[3px] rounded-full", sourceColor)}
                    />
                  )}
                  {deletingIds.has(skill.id) && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-surface/70 backdrop-blur-[1px]">
                      <Loader2 className="h-5 w-5 animate-spin text-muted" />
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 px-3.5 pt-3 pb-1.5">
                    {/* Fixed-width slot: status dot / drag handle on hover / checkbox in multi-select */}
                    <div className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                      {isMultiSelect ? (
                        selectedIds.has(skill.id)
                          ? <SquareCheck className="h-3.5 w-3.5 text-accent" />
                          : <Square className="h-3.5 w-3.5 text-faint" />
                      ) : (
                        <>
                          <span
                            className={cn(
                              "h-2 w-2 rounded-full transition-opacity",
                              canDrag && "group-hover:opacity-0",
                              enabledInPreset
                                ? "bg-accent-light shadow-[0_0_0_3px_var(--color-accent-bg)]"
                                : "bg-surface-active"
                            )}
                            title={enabledInPreset ? t("mySkills.enabledButton") : t("mySkills.notInPreset")}
                          />
                          {dragHandle}
                        </>
                      )}
                    </div>
                    <h3
                      className="flex-1 truncate text-[14px] font-semibold text-primary group-hover:text-accent-light"
                      title={displayName}
                    >
                      {displayName}
                    </h3>
                    {showUpdatePill && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleRefreshSkill(skill); }}
                        disabled={updatingSkillId === skill.id}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-600 outline-none transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-400"
                        title={refreshLabel(skill)}
                      >
                        <RotateCcw className={cn("h-2.5 w-2.5", updatingSkillId === skill.id && "animate-spin")} />
                        {t("mySkills.updateActions.update")}
                        {behindText(skill) && ` · ${behindText(skill)}`}
                      </button>
                    )}
                    {!isMultiSelect && (
                      <>
                        <CardActionMenu
                          label={t("mySkills.moreActions")}
                          onOpenChange={(open) => setMenuSkillId(open ? skill.id : null)}
                          className={cn(
                            "transition-opacity",
                            menuSkillId === skill.id
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100"
                          )}
                          actions={[
                            {
                              key: "check",
                              label: t("mySkills.updateActions.check"),
                              icon: <RefreshCw className={cn("h-3.5 w-3.5", checkingSkillId === skill.id && "animate-spin")} />,
                              disabled: checkingSkillId === skill.id,
                              onSelect: () => handleCheckUpdate(skill),
                            },
                            ...(canRefresh(skill)
                              ? [{
                                  key: "refresh",
                                  label: refreshLabel(skill),
                                  icon: <RotateCcw className={cn("h-3.5 w-3.5", updatingSkillId === skill.id && "animate-spin")} />,
                                  disabled: updatingSkillId === skill.id,
                                  onSelect: () => handleRefreshSkill(skill),
                                }]
                              : []),
                            {
                              key: "delete",
                              label: t("common.delete"),
                              icon: <Trash2 className="h-3.5 w-3.5" />,
                              danger: true,
                              onSelect: () => setSkillToDelete(skill),
                            },
                          ]}
                        />
                        {viewedPreset && (
                          <ToggleSwitch
                            checked={enabledInPreset}
                            onChange={() => handleTogglePreset(skill)}
                            title={enabledInPreset ? t("mySkills.enabledButton") : t("mySkills.enable")}
                          />
                        )}
                      </>
                    )}
                  </div>

                  <div className="px-3.5 pb-3">
                    <p className="text-[13px] leading-[18px] text-muted truncate">
                      {skill.description || "—"}
                    </p>
                    {((badge && !showUpdatePill) || conflictIds.has(skill.id)) && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {conflictIds.has(skill.id) && (
                          <button
                            onClick={(e) => { e.stopPropagation(); navigate("/backup"); }}
                            className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[13px] font-medium text-amber-600 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
                            title={t("mySkills.needsAttentionHint")}
                          >
                            {t("mySkills.needsAttention")}
                          </button>
                        )}
                        {badge && !showUpdatePill && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[13px] font-medium",
                              badge.className
                            )}
                          >
                            {badge.label}
                          </span>
                        )}
                        {isMissingLocalSource && (
                          <>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleRelinkSource(skill); }}
                              disabled={updatingSkillId === skill.id}
                              className="rounded-full border border-border-subtle px-2 py-0.5 text-[12px] font-medium text-secondary transition-colors hover:bg-surface-hover disabled:opacity-50"
                            >
                              {t("mySkills.updateActions.relink")}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDetachSource(skill); }}
                              disabled={updatingSkillId === skill.id}
                              className="rounded-full border border-border-subtle px-2 py-0.5 text-[12px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-secondary disabled:opacity-50"
                            >
                              {t("mySkills.updateActions.detachSource")}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {skill.tags.map((tag) => (
                        <span
                          key={tag}
                          className={cn(
                            "group/tag inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                            getTagColor(tag, allTags)
                          )}
                        >
                          {tag}
                          <button
                            onClick={(e) => { e.stopPropagation(); handleRemoveTag(skill, tag); }}
                            className="hidden group-hover/tag:inline-flex rounded-full p-0 opacity-60 hover:opacity-100"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))}
                      {tagEditSkillId === skill.id ? (
                        <div className="relative" onClick={(e) => e.stopPropagation()}>
                          <input
                            ref={tagInputRef}
                            type="text"
                            value={tagInput}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") { handleAddTag(skill); }
                              if (e.key === "Escape") { setTagEditSkillId(null); setTagInput(""); }
                            }}
                            onBlur={() => {
                              if (tagInput.trim()) handleAddTag(skill);
                              else { setTagEditSkillId(null); setTagInput(""); }
                            }}
                            placeholder={t("mySkills.tags.addTag")}
                            className="h-5 w-28 rounded-full border border-border-subtle bg-transparent px-1.5 text-[11px] text-secondary outline-none focus:border-accent"
                            autoCapitalize="none"
                            autoCorrect="off"
                            autoComplete="off"
                            spellCheck={false}
                            autoFocus
                          />
                          {getTagOptions(skill, tagInput).length > 0 && (
                            <div className="absolute left-0 top-6 z-50 max-h-56 min-w-[112px] max-w-[180px] overflow-y-auto rounded-md border border-border-subtle bg-surface p-1 shadow-lg">
                              {getTagOptions(skill, tagInput).map((tagOption) => (
                                <button
                                  key={tagOption}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => { e.stopPropagation(); handleAddTag(skill, tagOption); }}
                                  className="w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] text-secondary hover:bg-surface-hover"
                                  title={tagOption}
                                >
                                  {tagOption}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={(e) => { e.stopPropagation(); setTagEditSkillId(skill.id); setTagInput(""); }}
                          className="inline-flex items-center rounded-full p-0.5 text-faint transition-colors hover:text-muted opacity-0 group-hover:opacity-100"
                          title={t("mySkills.tags.addTag")}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-faint px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="inline-flex min-w-0 items-center gap-1 text-[12px] text-muted"
                        title={sourceLabel ? `${sourceTypeLabel(skill)} · ${sourceLabel}` : undefined}
                      >
                        {sourceColor ? (
                          <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", sourceColor)} />
                        ) : (
                          sourceIcon(skill.source_type)
                        )}
                        <span className="truncate">{sourceLabel ?? sourceTypeLabel(skill)}</span>
                      </span>
                      {enabledInPreset && (
                        <>
                          <span className="text-faint">·</span>
                          <span className="truncate text-[12px] font-medium text-amber-600 dark:text-amber-400/80">
                            {viewedPresetName}
                          </span>
                        </>
                      )}
                    </div>
                    <AgentSummaryButton summary={summarizeAgents([skill], tools)} className="shrink-0">
                      <SyncDots
                        className="shrink-0"
                        skill={skill}
                        tools={tools}
                        limit={6}
                        onToggle={
                          isMultiSelect
                            ? undefined
                            : (tool, enabled) => handleToggleSkillTarget(skill, tool, enabled)
                        }
                        pendingKey={togglingTarget?.skillId === skill.id ? togglingTarget.tool : null}
                      />
                    </AgentSummaryButton>
                  </div>
                </div>
                )}
                </SortableSkillItem>
              );
            }

            return (
              <SortableSkillItem
                key={skill.id}
                id={skill.id}
                disabled={!canDrag}
                className={menuSkillId === skill.id ? "relative z-30" : undefined}
                handleTitle={t("mySkills.dragToReorder")}
                handleClassName="absolute inset-0 flex cursor-grab items-center justify-center rounded-md text-faint opacity-0 transition-opacity hover:text-muted group-hover:opacity-100 active:cursor-grabbing"
              >
              {(dragHandle) => (
              <div
                className={cn(
                  "app-panel group relative flex cursor-pointer flex-wrap items-center gap-3.5 rounded-xl border-transparent px-3.5 py-3 transition-all hover:border-border hover:bg-surface-hover",
                  isMultiSelect && selectedIds.has(skill.id) && "ring-1 ring-accent border-accent/40"
                )}
                onClick={() =>
                  isMultiSelect ? toggleSelect(skill.id) : openSkillDetailById(skill.id)
                }
              >
                {sourceColor && (
                  <span
                    aria-hidden
                    title={sourceLabel ?? undefined}
                    className={cn("absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-full", sourceColor)}
                  />
                )}
                {deletingIds.has(skill.id) && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-surface/70 backdrop-blur-[1px]">
                    <Loader2 className="h-5 w-5 animate-spin text-muted" />
                  </div>
                )}
                {/* Same fixed slot as the grid card: status dot / drag handle / checkbox */}
                <div className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                  {isMultiSelect ? (
                    selectedIds.has(skill.id)
                      ? <SquareCheck className="h-3.5 w-3.5 text-accent" />
                      : <Square className="h-3.5 w-3.5 text-faint" />
                  ) : (
                    <>
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full transition-opacity",
                          canDrag && "group-hover:opacity-0",
                          enabledInPreset
                            ? "bg-accent-light shadow-[0_0_0_3px_var(--color-accent-bg)]"
                            : "bg-surface-active"
                        )}
                        title={enabledInPreset ? t("mySkills.enabledButton") : t("mySkills.notInPreset")}
                      />
                      {dragHandle}
                    </>
                  )}
                </div>

                <h3
                  className="w-32 shrink-0 truncate text-[14px] font-semibold text-secondary group-hover:text-primary sm:w-[180px]"
                  title={displayName}
                >
                  {displayName}
                </h3>

                <p className="min-w-0 flex-1 truncate text-[13px] text-muted">
                  {skill.description || "—"}
                </p>

                <div className="hidden shrink-0 items-center gap-1.5 md:flex">
                  {skill.tags.map((tag) => (
                    <span
                      key={tag}
                      className={cn(
                        "inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-medium",
                        getTagColor(tag, allTags)
                      )}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {conflictIds.has(skill.id) && (
                    <button
                      onClick={(e) => { e.stopPropagation(); navigate("/backup"); }}
                      className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[12px] font-medium text-amber-600 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
                      title={t("mySkills.needsAttentionHint")}
                    >
                      {t("mySkills.needsAttention")}
                    </button>
                  )}
                  {hasUpdate && !isMultiSelect ? (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRefreshSkill(skill); }}
                      disabled={updatingSkillId === skill.id}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-600 outline-none transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-400"
                      title={refreshLabel(skill)}
                    >
                      <RotateCcw className={cn("h-2.5 w-2.5", updatingSkillId === skill.id && "animate-spin")} />
                      {t("mySkills.updateActions.update")}
                    </button>
                  ) : badge && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[12px] font-medium",
                        badge.className
                      )}
                    >
                      {badge.label}
                    </span>
                  )}
                  <SyncDots
                    skill={skill}
                    tools={tools}
                    limit={6}
                    size="sm"
                    onToggle={
                      isMultiSelect
                        ? undefined
                        : (tool, enabled) => handleToggleSkillTarget(skill, tool, enabled)
                    }
                    pendingKey={togglingTarget?.skillId === skill.id ? togglingTarget.tool : null}
                  />
                  <span
                    className="inline-flex min-w-0 items-center gap-1 text-[13px] text-muted"
                    title={sourceLabel ? `${sourceTypeLabel(skill)} · ${sourceLabel}` : undefined}
                  >
                    {sourceColor ? (
                      <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", sourceColor)} />
                    ) : (
                      sourceIcon(skill.source_type)
                    )}
                    <span className="truncate">{sourceLabel ?? sourceTypeLabel(skill)}</span>
                  </span>
                  {enabledInPreset && (
                    <span className="text-[13px] font-medium text-amber-600 dark:text-amber-400/80">
                      {viewedPresetName}
                    </span>
                  )}
                </div>

                {isMissingLocalSource && !isMultiSelect && (
                  <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRelinkSource(skill); }}
                      disabled={updatingSkillId === skill.id}
                      className="rounded-md px-2 py-0.5 text-[13px] font-medium text-secondary transition-colors hover:bg-surface-hover disabled:opacity-50"
                    >
                      {t("mySkills.updateActions.relink")}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDetachSource(skill); }}
                      disabled={updatingSkillId === skill.id}
                      className="rounded-md px-2 py-0.5 text-[13px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-secondary disabled:opacity-50"
                    >
                      {t("mySkills.updateActions.detachSource")}
                    </button>
                  </div>
                )}

                {!isMultiSelect && (
                  <div className="flex shrink-0 items-center gap-2">
                    <CardActionMenu
                      label={t("mySkills.moreActions")}
                      onOpenChange={(open) => setMenuSkillId(open ? skill.id : null)}
                      className={cn(
                        "transition-opacity",
                        menuSkillId === skill.id
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100"
                      )}
                      actions={[
                        {
                          key: "check",
                          label: t("mySkills.updateActions.check"),
                          icon: <RefreshCw className={cn("h-3.5 w-3.5", checkingSkillId === skill.id && "animate-spin")} />,
                          disabled: checkingSkillId === skill.id,
                          onSelect: () => handleCheckUpdate(skill),
                        },
                        ...(canRefresh(skill)
                          ? [{
                              key: "refresh",
                              label: refreshLabel(skill),
                              icon: <RotateCcw className={cn("h-3.5 w-3.5", updatingSkillId === skill.id && "animate-spin")} />,
                              disabled: updatingSkillId === skill.id,
                              onSelect: () => handleRefreshSkill(skill),
                            }]
                          : []),
                        {
                          key: "delete",
                          label: t("common.delete"),
                          icon: <Trash2 className="h-3.5 w-3.5" />,
                          danger: true,
                          onSelect: () => setSkillToDelete(skill),
                        },
                      ]}
                    />
                    {viewedPreset && (
                      <ToggleSwitch
                        checked={enabledInPreset}
                        onChange={() => handleTogglePreset(skill)}
                        title={enabledInPreset ? t("mySkills.enabledButton") : t("mySkills.enable")}
                      />
                    )}
                  </div>
                )}
              </div>
              )}
              </SortableSkillItem>
            );
          }}
          />
          </SortableContext>
        </DndContext>
      )}

      {showPluginPacks && (
        <PluginPackSection
          packs={visiblePacks}
          colors={sourceColorMap}
          duplicateIds={duplicatePluginIds}
          pending={pluginInventory.pending}
          onToggle={(plugin) => void handleTogglePluginPack(plugin)}
          onOpenPlugins={() => navigate("/plugins")}
          grid={viewMode === "grid"}
        />
      )}

      <SkillDetailPanel
        key={`${selectedSkill?.id ?? "skill-detail-empty"}:${docVersion}`}
        skill={selectedSkill}
        onClose={closeSkillDetail}
        tools={tools}
        toolToggles={toolToggles}
        togglingTool={togglingToolKey}
        onToggleTool={handleToggleSkillTool}
        isActivePreset={Boolean(viewedPreset && viewedPreset.id === activePreset?.id)}
        presets={presets}
        togglingPresetId={togglingDetailPresetId}
        onTogglePreset={(preset) => void handleToggleDetailPreset(preset)}
        projects={projects}
        onProjectsChanged={refreshProjects}
        onEdit={selectedSkill ? () => setSkillEditor({ kind: "edit", skill: selectedSkill }) : undefined}
      />

      <SkillEditorDialog
        mode={skillEditor}
        onClose={() => setSkillEditor(null)}
        onSaved={async (skillId) => {
          await refreshManagedSkills();
          setDocVersion((v) => v + 1);
          openSkillDetailById(skillId);
        }}
      />


      <ConfirmDialog
        open={pendingRemoval !== null}
        tone="warning"
        title={t("mySkills.updateActions.removalTitle")}
        message={t("mySkills.updateActions.removalMessage", {
          name: pendingRemoval?.skill.name ?? "",
          count: pendingRemoval?.removals.length ?? 0,
        })}
        // Every path, never a truncated sample: recognising one's own file is
        // the whole point, and it might be the twenty-first.
        details={pendingRemoval?.removals.map((r) =>
          r.location === "library" ? r.path : `${r.location}: ${r.path}`
        )}
        confirmLabel={t("mySkills.updateActions.removalConfirm")}
        onClose={() => setPendingRemoval(null)}
        onConfirm={async () => {
          const target = pendingRemoval?.skill;
          const approval = pendingRemoval?.approval ?? undefined;
          const relinkSource = pendingRemoval?.relinkSource;
          setPendingRemoval(null);
          if (!target) return;
          if (relinkSource) {
            await handleRelinkSource(target, relinkSource, approval);
          } else {
            await handleRefreshSkill(target, approval);
          }
        }}
      />
      <ConfirmDialog
        open={batchDeleteConfirm}
        message={hiddenTexts.deleteConfirm}
        onClose={() => setBatchDeleteConfirm(false)}
        onConfirm={handleBatchDelete}
      />
      <ConfirmDialog
        open={skillToDelete !== null}
        title={t("mySkills.delete")}
        message={t("mySkills.deleteConfirm", { name: skillToDelete?.name || "" })}
        onClose={() => setSkillToDelete(null)}
        onConfirm={async () => {
          if (skillToDelete) handleDeleteSkill(skillToDelete);
        }}
      />
      <ConfirmDialog
        open={tagToDelete !== null}
        title={t("mySkills.tags.deleteTag")}
        message={t("mySkills.tags.deleteConfirm", { tag: tagToDelete || "" })}
        onClose={() => setTagToDelete(null)}
        onConfirm={handleDeleteTag}
      />
      <TagRenameDialog
        open={tagToRename !== null}
        currentName={tagToRename || ""}
        onClose={() => setTagToRename(null)}
        onRename={handleRenameTag}
      />
      {tagMenu && (
        <>
          {/* Backdrop closes on left- or right-click outside the menu. Explicit
              z-index (z-40/z-50) to avoid the macOS WKWebView stacking bug. */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setTagMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setTagMenu(null);
            }}
          />
          <div
            className="fixed z-50 min-w-[140px] overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-2xl"
            style={{ top: tagMenu.y, left: tagMenu.x }}
          >
            <button
              onClick={() => {
                setTagToRename(tagMenu.tag);
                setTagMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-secondary hover:bg-surface-hover"
            >
              <Pencil className="h-3.5 w-3.5" />
              {t("mySkills.tags.renameTag")}
            </button>
            <button
              onClick={() => {
                setTagToDelete(tagMenu.tag);
                setTagMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-red-600 dark:text-red-400 hover:bg-surface-hover"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("mySkills.tags.deleteTag")}
            </button>
          </div>
        </>
      )}
      <BatchTagDialog
        open={batchTagDialogOpen}
        skills={skills.filter((s) => selectedIds.has(s.id))}
        allTags={allTags}
        onClose={() => setBatchTagDialogOpen(false)}
        onApply={handleBatchEditTags}
      />

      <BatchSyncAgentDialog
        open={batchSyncDialogOpen}
        skills={skills.filter((s) => selectedIds.has(s.id))}
        tools={tools}
        onClose={() => setBatchSyncDialogOpen(false)}
        onApply={handleBatchSyncAgents}
      />

      <BatchPresetDialog
        open={batchPresetDialogOpen}
        skills={skills.filter((s) => selectedIds.has(s.id))}
        presets={presets}
        onClose={() => setBatchPresetDialogOpen(false)}
        onApply={handleBatchAddPresets}
      />
    </div>
  );
}
