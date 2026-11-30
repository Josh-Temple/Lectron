use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, WebviewWindow};

fn save_file_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .or_else(dirs::data_local_dir)
        .ok_or_else(|| "Unable to resolve user config directory".to_string())?;
    let dir = base.join("Lectron");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create save dir: {e}"))?;
    Ok(dir.join("save.json"))
}

#[tauri::command]
fn load_save_bundle() -> Result<Option<String>, String> {
    let path = save_file_path()?;
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed to read save.json: {e}"))?;
    // Validate JSON syntax before returning so corrupt files safely fall back
    serde_json::from_str::<serde_json::Value>(&content)
        .map_err(|e| format!("Corrupt save.json: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_save_bundle(payload: String) -> Result<bool, String> {
    // Validate JSON before writing
    serde_json::from_str::<serde_json::Value>(&payload)
        .map_err(|e| format!("Invalid save payload JSON: {e}"))?;
    let path = save_file_path()?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, payload.as_bytes()).map_err(|e| format!("Failed to write temp save: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Failed to commit save.json: {e}"))?;
    Ok(true)
}

#[tauri::command]
fn set_window_mode(window: WebviewWindow, mode: String) -> Result<String, String> {
    match mode.as_str() {
        "fullscreen" => {
            window.set_decorations(true).map_err(|e| e.to_string())?;
            window.set_fullscreen(true).map_err(|e| e.to_string())?;
        }
        "borderless" => {
            window.set_fullscreen(false).map_err(|e| e.to_string())?;
            window.set_decorations(false).map_err(|e| e.to_string())?;
            window.maximize().map_err(|e| e.to_string())?;
        }
        _ => {
            window.set_fullscreen(false).map_err(|e| e.to_string())?;
            window.set_decorations(true).map_err(|e| e.to_string())?;
            window.unmaximize().map_err(|e| e.to_string())?;
        }
    }
    Ok(mode)
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn unlock_achievement(_id: String) -> bool {
    // Wired to steamworks-rs in PR #20 when built with --features steam
    false
}

#[tauri::command]
fn submit_daily_score(_date_key: String, _score: f64, _chain: u32) -> bool {
    // Wired to steamworks-rs leaderboard in PR #20 when built with --features steam
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_save_bundle,
            save_save_bundle,
            set_window_mode,
            quit_app,
            unlock_achievement,
            submit_daily_score
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lectron desktop application");
}
