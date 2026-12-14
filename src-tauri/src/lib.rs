use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;
use tauri_plugin_notification::NotificationExt;

#[cfg(desktop)]
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    WindowEvent,
};
#[cfg(desktop)]
use tauri_plugin_opener::OpenerExt;

#[cfg(desktop)]
static IS_QUITTING: AtomicBool = AtomicBool::new(false);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ClSendLocalDirs {
    base_dir: String,
    messages_dir: String,
    videos_dir: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClSendStoredMessage {
    id: String,
    payload: String,
}

fn sanitize_filename(raw: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').trim();
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.chars().take(120).collect()
    }
}

fn resolve_clsend_dirs(app: &tauri::AppHandle) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let root = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Failed to resolve app local data dir: {e}"))?;
    let base_dir = root.join("ClSendStorage");
    let messages_dir = base_dir.join("messages");
    let videos_dir = base_dir.join("videos");

    fs::create_dir_all(&messages_dir)
        .map_err(|e| format!("Failed to create messages directory: {e}"))?;
    fs::create_dir_all(&videos_dir)
        .map_err(|e| format!("Failed to create videos directory: {e}"))?;

    Ok((base_dir, messages_dir, videos_dir))
}

#[tauri::command]
fn clsend_ensure_local_dirs(app: tauri::AppHandle) -> Result<ClSendLocalDirs, String> {
    let (base, messages, videos) = resolve_clsend_dirs(&app)?;
    Ok(ClSendLocalDirs {
        base_dir: base.to_string_lossy().to_string(),
        messages_dir: messages.to_string_lossy().to_string(),
        videos_dir: videos.to_string_lossy().to_string(),
    })
}

#[tauri::command]
fn clsend_save_local_message(
    app: tauri::AppHandle,
    id: String,
    payload: String,
) -> Result<String, String> {
    let (_base, messages_dir, _videos) = resolve_clsend_dirs(&app)?;
    let safe_id = sanitize_filename(&id, "msg");
    let target_path = messages_dir.join(format!("{safe_id}.json"));
    fs::write(&target_path, payload.as_bytes())
        .map_err(|e| format!("Failed to write local message: {e}"))?;
    Ok(target_path.to_string_lossy().to_string())
}

#[tauri::command]
fn clsend_read_local_messages(app: tauri::AppHandle) -> Result<Vec<ClSendStoredMessage>, String> {
    let (_base, messages_dir, _videos) = resolve_clsend_dirs(&app)?;
    let mut items = Vec::new();
    let entries = fs::read_dir(&messages_dir)
        .map_err(|e| format!("Failed to read local messages dir: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) == Some("json") {
            if let Ok(content) = fs::read_to_string(&path) {
                let id = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("msg")
                    .to_string();
                items.push(ClSendStoredMessage {
                    id,
                    payload: content,
                });
            }
        }
    }
    Ok(items)
}

#[tauri::command]
fn clsend_save_local_video(
    app: tauri::AppHandle,
    file_name: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let (_base, _messages, videos_dir) = resolve_clsend_dirs(&app)?;
    let safe_name = sanitize_filename(&file_name, "video.mp4");
    let target_path = videos_dir.join(safe_name);
    fs::write(&target_path, &bytes).map_err(|e| format!("Failed to write local video: {e}"))?;
    Ok(target_path.to_string_lossy().to_string())
}

#[tauri::command]
fn clsend_send_native_notification(
    app: tauri::AppHandle,
    title: String,
    body: String,
) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("Notification error: {e}"))
}

#[cfg(desktop)]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(desktop)]
fn open_downloads_folder(app: &tauri::AppHandle) {
    if let Ok(base_dir) = app.path().download_dir() {
        let target_dir = base_dir.join("ClSend");
        let _ = fs::create_dir_all(&target_dir);
        let _ = app
            .opener()
            .open_path(target_dir.to_string_lossy().to_string(), None::<&str>);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            clsend_ensure_local_dirs,
            clsend_save_local_message,
            clsend_read_local_messages,
            clsend_save_local_video,
            clsend_send_native_notification
        ]);

    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .setup(|app| {
            let _ = resolve_clsend_dirs(app.handle());

            let show_item = MenuItem::with_id(app, "show", "Mở ClSend", true, None::<&str>)?;
            let open_downloads_item = MenuItem::with_id(
                app,
                "open_downloads",
                "Mở thư mục nhận tệp",
                true,
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát ứng dụng", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &open_downloads_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("clsend-tray")
                .menu(&menu)
                .tooltip("ClSend - Truyền tệp siêu tốc & Chat trực tuyến")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "open_downloads" => open_downloads_folder(app),
                    "quit" => {
                        IS_QUITTING.store(true, Ordering::SeqCst);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let is_visible = window.is_visible().unwrap_or(true);
                            if is_visible {
                                let _ = window.hide();
                            } else {
                                show_main_window(app);
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    if !IS_QUITTING.load(Ordering::SeqCst) {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
        });

    #[cfg(not(desktop))]
    let builder = builder.setup(|app| {
        let _ = resolve_clsend_dirs(app.handle());
        Ok(())
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running ClSend Tauri application");
}
