use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, WebviewWindow};

#[cfg(feature = "steam")]
use std::sync::{Arc, Mutex};
#[cfg(feature = "steam")]
use std::thread;
#[cfg(feature = "steam")]
use std::time::Duration;

#[cfg(feature = "steam")]
struct SteamState {
    client: Arc<Mutex<Option<steamworks::Client>>>,
    app_id: u32,
}

/// Monotonic log10 encoding so scores up to 1e300 fit safely in Steam i32 leaderboards.
/// Scores < 1,000,000 map cleanly while > 1e18 never clamp at i32::MAX.
pub fn encode_leaderboard_score(score: f64) -> i32 {
    if !score.is_finite() || score <= 0.0 {
        return 0;
    }
    let scaled = (score.max(1.0).log10() * 1_000_000.0).round();
    scaled.clamp(0.0, i32::MAX as f64) as i32
}

#[cfg(feature = "steam")]
impl SteamState {
    fn init() -> Self {
        let app_id = std::env::var("LECTRON_STEAM_APP_ID")
            .ok()
            .and_then(|v| v.parse::<u32>().ok())
            .unwrap_or(480); // 480 = Spacewar dev fallback
        let client = match steamworks::Client::init_app(app_id) {
            Ok((c, single)) => {
                // Drive Steamworks async callbacks (achievements, leaderboards) continuously.
                thread::spawn(move || loop {
                    single.run_callbacks();
                    thread::sleep(Duration::from_millis(100));
                });
                Some(c)
            }
            Err(_) => None,
        };
        Self {
            client: Arc::new(Mutex::new(client)),
            app_id,
        }
    }
}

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
    serde_json::from_str::<serde_json::Value>(&content)
        .map_err(|e| format!("Corrupt save.json: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_save_bundle(payload: String) -> Result<bool, String> {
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

#[cfg(feature = "steam")]
#[tauri::command]
fn unlock_achievement(state: tauri::State<SteamState>, id: String) -> bool {
    let guard = match state.client.lock() {
        Ok(g) => g,
        Err(_) => return false,
    };
    let Some(client) = guard.as_ref() else {
        return false;
    };
    let stats = client.user_stats();
    if stats.achievement(&id).set().is_ok() {
        let _ = stats.store_stats();
        return true;
    }
    false
}

#[cfg(not(feature = "steam"))]
#[tauri::command]
fn unlock_achievement(_id: String) -> bool {
    false
}

#[cfg(feature = "steam")]
#[tauri::command]
fn submit_daily_score(
    state: tauri::State<SteamState>,
    date_key: String,
    score: f64,
    chain: u32,
) -> bool {
    let client_arc = Arc::clone(&state.client);
    let guard = match state.client.lock() {
        Ok(g) => g,
        Err(_) => return false,
    };
    let Some(client) = guard.as_ref() else {
        return false;
    };
    let board_name = format!("daily_{date_key}");
    let encoded_score = encode_leaderboard_score(score);
    let details = [chain as i32];
    client.user_stats().find_or_create_leaderboard(
        &board_name,
        steamworks::LeaderboardSortMethod::Descending,
        steamworks::LeaderboardDisplayType::Numeric,
        move |res| {
            if let Ok(Some(lb)) = res {
                if let Ok(cguard) = client_arc.lock() {
                    if let Some(c) = cguard.as_ref() {
                        c.user_stats().upload_leaderboard_score(
                            &lb,
                            steamworks::UploadScoreMethod::KeepBest,
                            encoded_score,
                            &details,
                            |_upload_res| {},
                        );
                    }
                }
            }
        },
    );
    true
}

#[cfg(not(feature = "steam"))]
#[tauri::command]
fn submit_daily_score(_date_key: String, _score: f64, _chain: u32) -> bool {
    false
}

#[cfg(feature = "steam")]
#[tauri::command]
fn open_store_page(state: tauri::State<SteamState>) -> bool {
    let guard = match state.client.lock() {
        Ok(g) => g,
        Err(_) => return false,
    };
    let Some(client) = guard.as_ref() else {
        return false;
    };
    client.friends().activate_game_overlay_to_store(
        steamworks::AppId(state.app_id),
        steamworks::OverlayToStoreFlag::None,
    );
    true
}

#[cfg(not(feature = "steam"))]
#[tauri::command]
fn open_store_page() -> bool {
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(feature = "steam")]
    let builder = builder.manage(SteamState::init());

    builder
        .invoke_handler(tauri::generate_handler![
            load_save_bundle,
            save_save_bundle,
            set_window_mode,
            quit_app,
            unlock_achievement,
            submit_daily_score,
            open_store_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lectron desktop application");
}
