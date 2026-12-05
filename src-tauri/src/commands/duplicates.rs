use std::path::PathBuf;
use std::sync::Arc;
use tauri::State;

use crate::core::duplicates::{self, DuplicateCopy, DuplicateSet};
use crate::core::{
    central_repo, content_hash, error::AppError, scanner, skill_metadata, skill_store::SkillStore,
    tool_adapters,
};

fn modified_ms(path: &std::path::Path) -> i64 {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Skill folders directly inside an agent's own skill folders, plus the
/// library's skills, grouped by name.
#[tauri::command]
pub async fn find_duplicate_skills(
    store: State<'_, Arc<SkillStore>>,
) -> Result<Vec<DuplicateSet>, AppError> {
    let store = store.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let managed_paths: Vec<String> = store
            .get_all_targets()
            .map_err(AppError::db)?
            .iter()
            .map(|t| t.target_path.clone())
            .collect();
        let adapters = tool_adapters::all_tool_adapters(&store);
        let plan = scanner::scan_local_skills_with_adapters(&managed_paths, &adapters)
            .map_err(AppError::io)?;

        let mut found: Vec<(String, DuplicateCopy)> = Vec::new();
        for skill in store.get_all_skills().map_err(AppError::db)? {
            found.push((
                skill.name.clone(),
                DuplicateCopy {
                    modified_ms: modified_ms(std::path::Path::new(&skill.central_path)),
                    path: skill.central_path,
                    tool: duplicates::LIBRARY.to_string(),
                    fingerprint: skill.content_hash,
                },
            ));
        }
        for rec in plan.discovered {
            let path = PathBuf::from(&rec.found_path);
            found.push((
                rec.name_guess.unwrap_or_else(|| skill_metadata::infer_skill_name(&path)),
                DuplicateCopy {
                    modified_ms: modified_ms(&path),
                    path: rec.found_path,
                    tool: rec.tool,
                    fingerprint: rec.fingerprint,
                },
            ));
        }
        Ok(duplicates::group_duplicates(found))
    })
    .await?
}

/// Move one agent-side copy into the trash folder. Never touches the library
/// or any path outside an agent's own skill folders, and never deletes.
#[tauri::command]
pub async fn trash_duplicate_copy(
    path: String,
    tool: String,
    store: State<'_, Arc<SkillStore>>,
) -> Result<String, AppError> {
    let store = store.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let adapters = tool_adapters::all_tool_adapters(&store);
        let agent_dirs: Vec<PathBuf> = adapters.iter().flat_map(|a| a.all_scan_dirs()).collect();
        let target = PathBuf::from(&path);
        if let Some(why) = duplicates::removal_problem(&target, &agent_dirs, &central_repo::skills_dir()) {
            return Err(AppError::io(anyhow::anyhow!("cannot move this copy to the trash: {why}")));
        }
        let trash_root = central_repo::base_dir().join("trash").join("duplicates");
        let _ = content_hash::hash_directory(&target); // fail early on an unreadable folder
        let dest = duplicates::move_to_trash(&target, &trash_root, &tool, chrono::Utc::now().timestamp_millis())
            .map_err(|e| AppError::io(anyhow::anyhow!(e)))?;
        Ok(dest.to_string_lossy().to_string())
    })
    .await?
}
