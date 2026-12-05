//! How many commits behind its source each Git-installed skill is.
//!
//! The update check already says *whether* a skill has an update; this says
//! how far. It is computed on demand for the skills the list is showing, and
//! nothing is stored, so there is no new data to migrate or to go stale.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tauri::State;

use super::skills::git_source_from_skill;
use crate::core::skill_store::{SkillRecord, SkillStore};
use crate::core::{error::AppError, git_fetcher};

/// `(remote url, remote head)` -> the `(installed revision, subpath)` pairs to
/// count against it. Only Git-backed skills that the last check found an update
/// for; others are not behind, or have nothing to compare.
fn requests(skills: &[SkillRecord]) -> HashMap<(String, String), HashSet<(String, String)>> {
    let mut out: HashMap<(String, String), HashSet<(String, String)>> = HashMap::new();
    for skill in skills {
        if !matches!(skill.source_type.as_str(), "git" | "skillssh")
            || skill.update_status != "update_available"
        {
            continue;
        }
        let (Some(installed), Some(head)) = (&skill.source_revision, &skill.remote_revision) else {
            continue;
        };
        let Ok(source) = git_source_from_skill(skill) else { continue };
        out.entry((source.clone_url, head.clone()))
            .or_default()
            .insert((installed.clone(), source.subpath.unwrap_or_default()));
    }
    out
}

/// Commits behind for each requested skill that has an update available.
/// A skill that is missing from the answer, or maps to `null`, has no number
/// to show: it is up to date, not from Git, or its history cannot be compared.
#[tauri::command]
pub async fn get_skills_commits_behind(
    skill_ids: Vec<String>,
    store: State<'_, Arc<SkillStore>>,
) -> Result<HashMap<String, Option<u32>>, AppError> {
    let store = store.inner().clone();
    let proxy_url = store.proxy_url();
    tauri::async_runtime::spawn_blocking(move || {
        let wanted: HashSet<&str> = skill_ids.iter().map(String::as_str).collect();
        let skills: Vec<SkillRecord> = store
            .get_all_skills()
            .map_err(AppError::db)?
            .into_iter()
            .filter(|s| wanted.contains(s.id.as_str()))
            .collect();

        let mut counted: HashMap<(String, String, String), Option<u32>> = HashMap::new();
        for ((url, head), installed) in requests(&skills) {
            match git_fetcher::commits_behind(&url, &head, &installed, proxy_url.as_deref()) {
                Ok(counts) => {
                    for ((rev, subpath), n) in counts {
                        counted.insert((url.clone(), rev, subpath), n);
                    }
                }
                // One unreachable remote must not hide the others' numbers.
                Err(err) => log::warn!("commits behind: {url}: {err}"),
            }
        }

        let mut answer = HashMap::new();
        for skill in &skills {
            let (Some(rev), Ok(source)) = (&skill.source_revision, git_source_from_skill(skill)) else {
                continue;
            };
            if let Some(n) = counted.get(&(
                source.clone_url,
                rev.clone(),
                source.subpath.unwrap_or_default(),
            )) {
                answer.insert(skill.id.clone(), *n);
            }
        }
        Ok(answer)
    })
    .await?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn skill(id: &str, kind: &str, status: &str, installed: Option<&str>, head: Option<&str>, sub: Option<&str>) -> SkillRecord {
        SkillRecord {
            id: id.into(),
            name: id.into(),
            description: None,
            source_type: kind.into(),
            source_ref: Some("https://github.com/acme/skills".into()),
            source_ref_resolved: Some("https://github.com/acme/skills.git".into()),
            source_subpath: sub.map(Into::into),
            source_branch: None,
            source_revision: installed.map(Into::into),
            remote_revision: head.map(Into::into),
            central_path: String::new(),
            content_hash: None,
            enabled: true,
            created_at: 0,
            updated_at: 0,
            status: "ok".into(),
            update_status: status.into(),
            last_checked_at: None,
            last_check_error: None,
        }
    }

    #[test]
    fn only_git_skills_with_an_update_are_counted_and_siblings_share_one_fetch() {
        let skills = vec![
            skill("a", "git", "update_available", Some("1"), Some("9"), Some("skills/a")),
            skill("b", "git", "update_available", Some("1"), Some("9"), Some("skills/b")),
            skill("c", "git", "up_to_date", Some("9"), Some("9"), None),
            skill("d", "local", "update_available", Some("1"), Some("9"), None),
            skill("e", "git", "update_available", None, Some("9"), None),
        ];
        let r = requests(&skills);
        assert_eq!(r.len(), 1);
        let pairs = &r[&("https://github.com/acme/skills.git".to_string(), "9".to_string())];
        assert_eq!(pairs.len(), 2);
        assert!(pairs.contains(&("1".to_string(), "skills/a".to_string())));
    }
}
