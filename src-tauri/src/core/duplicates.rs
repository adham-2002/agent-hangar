//! Duplicate skills: the same skill name found more than once across the
//! library and the agents' own skill folders (`~/.claude/skills`,
//! `~/.codex/skills`, `~/.agents/skills`, `~/.cursor/skills`, ...).
//!
//! Two shapes matter to the user:
//! - **same content**: the copies are identical, so one can simply go;
//! - **different content**: the copies disagree, so the user has to pick.
//!
//! Resolving keeps one copy and moves the others into a trash folder; nothing
//! is deleted for good.

use std::collections::BTreeMap;
use std::io;
use std::path::{Path, PathBuf};

use serde::Serialize;

/// Where a copy lives when it is the library's own.
pub const LIBRARY: &str = "library";

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DuplicateCopy {
    pub path: String,
    /// An agent key (`claude_code`, `codex`, ...) or [`LIBRARY`].
    pub tool: String,
    pub fingerprint: Option<String>,
    /// Last change, unix milliseconds; 0 when unknown.
    pub modified_ms: i64,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DuplicateKind {
    SameContent,
    DifferentContent,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DuplicateSet {
    pub name: String,
    pub kind: DuplicateKind,
    pub copies: Vec<DuplicateCopy>,
}

/// Group `(name, copy)` pairs into duplicate sets: names that appear at two
/// or more different paths. Names compare ignoring case, since the folder
/// names of the same skill differ in case on some systems. Sorted by name.
pub fn group_duplicates(found: Vec<(String, DuplicateCopy)>) -> Vec<DuplicateSet> {
    let mut by_name: BTreeMap<String, (String, Vec<DuplicateCopy>)> = BTreeMap::new();
    for (name, copy) in found {
        let entry = by_name.entry(name.to_lowercase()).or_insert_with(|| (name.clone(), Vec::new()));
        if !entry.1.iter().any(|c| c.path == copy.path) {
            entry.1.push(copy);
        }
    }
    by_name
        .into_values()
        .filter(|(_, copies)| copies.len() >= 2)
        .map(|(name, mut copies)| {
            copies.sort_by(|a, b| {
                (a.tool != LIBRARY, &a.tool, &a.path).cmp(&(b.tool != LIBRARY, &b.tool, &b.path))
            });
            let first = copies[0].fingerprint.as_deref();
            let same = first.is_some() && copies.iter().all(|c| c.fingerprint.as_deref() == first);
            DuplicateSet {
                name,
                kind: if same { DuplicateKind::SameContent } else { DuplicateKind::DifferentContent },
                copies,
            }
        })
        .collect()
}

/// Why a copy cannot be moved to the trash, or `None` when it can.
/// Only copies in an agent's own skill folder may be removed: the library is
/// managed from My Skills, and an arbitrary path is never touched.
pub fn removal_problem(path: &Path, agent_dirs: &[PathBuf], library_dir: &Path) -> Option<&'static str> {
    let Some(parent) = path.parent() else {
        return Some("not inside an agent's skill folder");
    };
    if path.starts_with(library_dir) {
        return Some("it is the library copy; remove it from My Skills");
    }
    if !agent_dirs.iter().any(|d| d == parent) {
        return Some("not inside an agent's skill folder");
    }
    None
}

/// Move `path` (a skill folder, or a link to one) into `<trash_root>/<stamp>/`.
/// A rename, so nothing is copied or deleted, and a folder that cannot be
/// moved stays where it is. Returns where it went.
pub fn move_to_trash(path: &Path, trash_root: &Path, tool: &str, stamp_ms: i64) -> io::Result<PathBuf> {
    std::fs::symlink_metadata(path)?;
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("skill");
    let dir = trash_root.join(stamp_ms.to_string());
    std::fs::create_dir_all(&dir)?;
    let mut dest = dir.join(format!("{tool}-{name}"));
    let mut n = 1;
    while dest.exists() {
        dest = dir.join(format!("{tool}-{name}-{n}"));
        n += 1;
    }
    std::fs::rename(path, &dest)?;
    Ok(dest)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn copy(path: &str, tool: &str, fp: Option<&str>) -> DuplicateCopy {
        DuplicateCopy { path: path.into(), tool: tool.into(), fingerprint: fp.map(Into::into), modified_ms: 0 }
    }

    #[test]
    fn a_name_found_once_is_not_a_duplicate() {
        let sets = group_duplicates(vec![("pdf".into(), copy("/a/pdf", "claude_code", Some("1")))]);
        assert!(sets.is_empty());
    }

    #[test]
    fn same_name_and_content_in_two_sources_is_same_content() {
        let sets = group_duplicates(vec![
            ("pdf".into(), copy("/c/pdf", "claude_code", Some("h"))),
            ("pdf".into(), copy("/x/pdf", "codex", Some("h"))),
        ]);
        assert_eq!(sets.len(), 1);
        assert_eq!(sets[0].kind, DuplicateKind::SameContent);
        assert_eq!(sets[0].copies.len(), 2);
    }

    #[test]
    fn same_name_with_different_content_is_flagged_as_different() {
        let sets = group_duplicates(vec![
            ("pdf".into(), copy("/c/pdf", "claude_code", Some("a"))),
            ("PDF".into(), copy("/x/pdf", "codex", Some("b"))),
        ]);
        assert_eq!(sets.len(), 1);
        assert_eq!(sets[0].kind, DuplicateKind::DifferentContent);
    }

    #[test]
    fn a_copy_without_a_fingerprint_is_never_called_identical() {
        let sets = group_duplicates(vec![
            ("pdf".into(), copy("/c/pdf", "claude_code", None)),
            ("pdf".into(), copy("/x/pdf", "codex", None)),
        ]);
        assert_eq!(sets[0].kind, DuplicateKind::DifferentContent);
    }

    #[test]
    fn the_same_path_seen_twice_is_one_copy_and_the_library_lists_first() {
        let sets = group_duplicates(vec![
            ("pdf".into(), copy("/c/pdf", "claude_code", Some("h"))),
            ("pdf".into(), copy("/c/pdf", "claude_code", Some("h"))),
            ("pdf".into(), copy("/lib/pdf", LIBRARY, Some("h"))),
        ]);
        assert_eq!(sets[0].copies.len(), 2);
        assert_eq!(sets[0].copies[0].tool, LIBRARY);
    }

    #[test]
    fn only_a_copy_directly_in_an_agent_folder_may_be_removed() {
        let agents = vec![PathBuf::from("/home/me/.claude/skills")];
        let lib = Path::new("/home/me/.agent-hangar/skills");
        assert_eq!(removal_problem(Path::new("/home/me/.claude/skills/pdf"), &agents, lib), None);
        assert!(removal_problem(Path::new("/home/me/.agent-hangar/skills/pdf"), &agents, lib).is_some());
        assert!(removal_problem(Path::new("/home/me/Documents/pdf"), &agents, lib).is_some());
        assert!(removal_problem(Path::new("/home/me/.claude/skills/a/b"), &agents, lib).is_some());
    }

    #[test]
    fn move_to_trash_keeps_the_folder_and_its_files() {
        let root = std::env::temp_dir().join(format!("ah-dup-{}", std::process::id()));
        let skill = root.join("agent").join("pdf");
        fs::create_dir_all(&skill).unwrap();
        fs::write(skill.join("SKILL.md"), "keep me").unwrap();
        let trash = root.join("trash");

        let dest = move_to_trash(&skill, &trash, "codex", 1_700_000_000_000).unwrap();
        assert!(!skill.exists());
        assert_eq!(fs::read_to_string(dest.join("SKILL.md")).unwrap(), "keep me");

        // A second skill of the same name in the same second gets its own slot.
        fs::create_dir_all(&skill).unwrap();
        fs::write(skill.join("SKILL.md"), "second").unwrap();
        let again = move_to_trash(&skill, &trash, "codex", 1_700_000_000_000).unwrap();
        assert_ne!(dest, again);
        assert_eq!(fs::read_to_string(dest.join("SKILL.md")).unwrap(), "keep me");
        fs::remove_dir_all(&root).ok();
    }

    #[test]
    fn move_to_trash_refuses_a_path_that_does_not_exist() {
        let root = std::env::temp_dir().join(format!("ah-dup-missing-{}", std::process::id()));
        assert!(move_to_trash(&root.join("nope"), &root.join("trash"), "codex", 1).is_err());
        assert!(!root.join("trash").exists());
    }
}
