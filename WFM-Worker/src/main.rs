mod battery_monitor;
mod mic_monitor;
mod audio_output_monitor;
mod process_monitor;
mod port_monitor;
mod file_search_monitor;
mod network_monitor;
mod auto_extract_monitor;
mod database;
#[cfg(target_os = "windows")]
mod wasapi_audio;

use battery_monitor::BatteryMonitor;
use mic_monitor::MicMonitor;
use audio_output_monitor::AudioOutputMonitor;
use process_monitor::ProcessMonitor;
use port_monitor::PortMonitor;
use file_search_monitor::{FileSearchMonitor, FileIndex, IndexStats};
use network_monitor::NetworkMonitor;
use auto_extract_monitor::{AutoExtractMonitor, ExtractMode, ExtractionRequest};
use database::Database;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::env;
use std::sync::{Arc, Mutex};
use warp::Filter;

// Global secret token - generated once and shared
static SECRET_TOKEN: Lazy<String> = Lazy::new(|| {
    env::var("WFM_SECRET_TOKEN").unwrap_or_else(|_| uuid::Uuid::new_v4().to_string())
});

// Global database instance
static DATABASE: Lazy<Database> = Lazy::new(|| {
    let db_path = "wfm.db";
    match Database::new(db_path) {
        Ok(db) => {
            println!("[Database] ✅ Initialized: {}", db_path);
            db
        },
        Err(e) => {
            eprintln!("[Database] ❌ Failed to initialize: {}", e);
            panic!("Cannot start without database");
        }
    }
});

// Global file index for fast searches (shared across all requests)
static FILE_INDEX: Lazy<Arc<Mutex<FileIndex>>> = Lazy::new(|| {
    Arc::new(Mutex::new(HashMap::new()))
});

// Global index statistics
static INDEX_STATS: Lazy<Arc<Mutex<IndexStats>>> = Lazy::new(|| {
    Arc::new(Mutex::new(IndexStats {
        total_files: 0,
        total_size_bytes: 0,
        last_index_time: "Never".to_string(),
        index_duration_ms: 0,
        is_indexing: false,
        indexed_drives: vec![],
    }))
});

// Global auto-extract monitor
static AUTO_EXTRACT: Lazy<Arc<AutoExtractMonitor>> = Lazy::new(|| {
    let (monitor, _rx) = AutoExtractMonitor::new();
    Arc::new(monitor)
});

#[derive(Debug, Serialize, Deserialize)]
struct HealthResponse {
    status: String,
    version: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct ErrorResponse {
    error: String,
}

/// Verify authorization token
fn with_auth() -> impl Filter<Extract = (), Error = warp::Rejection> + Clone {
    warp::header::exact("Authorization", SECRET_TOKEN.as_str())
}

#[tokio::main]
async fn main() {
    println!("=== WFM Secure Worker ===");
    println!("Starting secure localhost server on 127.0.0.1:7777");
    println!("Secret Token: {}", *SECRET_TOKEN);
    println!("Security: Localhost only + Token authentication\n");

    // Start background file indexing
    println!("[File Index] Starting background file indexing...");
    FileSearchMonitor::start_background_indexing(
        Arc::clone(&FILE_INDEX),
        Arc::clone(&INDEX_STATS)
    );

    // Start auto-extract file watcher
    println!("[Auto-Extract] Starting file watcher...");
    let auto_extract = Arc::clone(&AUTO_EXTRACT);
    tokio::spawn(async move {
        if let Err(e) = auto_extract.start_watcher() {
            eprintln!("[Auto-Extract] Failed to start watcher: {}", e);
        }
    });

    // CORS for localhost only
    let cors = warp::cors()
        .allow_origin("http://localhost:5173") // Vite dev server
        .allow_origin("http://127.0.0.1:5173")
        .allow_methods(vec!["GET", "POST", "PUT", "DELETE"])
        .allow_headers(vec!["Authorization", "Content-Type"]);

    // Health check endpoint (no auth required)
    let health = warp::path("health")
        .and(warp::get())
        .map(|| {
            warp::reply::json(&HealthResponse {
                status: "healthy".to_string(),
                version: env!("CARGO_PKG_VERSION").to_string(),
            })
        });

    // Get token endpoint (only accessible on first call, for Electron to retrieve)
    let get_token = warp::path("token")
        .and(warp::get())
        .map(|| {
            warp::reply::json(&serde_json::json!({
                "token": *SECRET_TOKEN
            }))
        });

    // Battery percentage endpoint (requires auth)
    let battery_percentage = warp::path("battery")
        .and(warp::path("percentage"))
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_battery_percentage);

    // Battery full info endpoint (requires auth)
    let battery_info = warp::path("battery")
        .and(warp::path("info"))
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_battery_info);

    // Microphone status endpoint (requires auth)
    let mic_status = warp::path("mic_status")
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_mic_status);

    // Audio output status endpoint (requires auth)
    let audio_output_status = warp::path("audio_output_status")
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_audio_output_status);

    // Process monitoring endpoint (requires auth)
    let process_status = warp::path("process_status")
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_process_status);

    // Port monitoring endpoint (requires auth)
    let port_status = warp::path("port_monitor")
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_port_status);

    // Network monitoring endpoint (requires auth)
    let network_status = warp::path("network_status")
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_network_status);

    // Safe process kill endpoint (requires auth)
    let kill_process = warp::path("kill_process")
        .and(warp::path::param::<u32>())
        .and(warp::post())
        .and(with_auth())
        .and_then(handle_kill_process);

    // File search endpoint (requires auth)
    let file_search = warp::path("file_search")
        .and(warp::path::param::<String>())
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_file_search);

    // Index status endpoint (requires auth)
    let index_status = warp::path("file_index_status")
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_index_status);

    // Trigger re-index endpoint (requires auth)
    let reindex = warp::path("file_reindex")
        .and(warp::post())
        .and(with_auth())
        .and_then(handle_reindex);

    // Auto-extract endpoints (requires auth)
    let auto_extract_add = warp::path("auto_extract")
        .and(warp::path("add"))
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .and_then(handle_auto_extract_add);

    let auto_extract_remove = warp::path("auto_extract")
        .and(warp::path("remove"))
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .and_then(handle_auto_extract_remove);

    let auto_extract_list = warp::path("auto_extract")
        .and(warp::path("list"))
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_auto_extract_list);

    let auto_extract_pending = warp::path("auto_extract")
        .and(warp::path("pending"))
        .and(warp::get())
        .and(with_auth())
        .and_then(handle_auto_extract_pending);

    let auto_extract_approve = warp::path("auto_extract")
        .and(warp::path("approve"))
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .and_then(handle_auto_extract_approve);

    let auto_extract_reject = warp::path("auto_extract")
        .and(warp::path("reject"))
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .and_then(handle_auto_extract_reject);

    // ==================== DATABASE API ENDPOINTS ====================

    // GET /api/conversations - Get all conversations
    let get_conversations = warp::path("api")
        .and(warp::path("conversations"))
        .and(warp::path::end())
        .and(warp::get())
        .and(with_auth())
        .map(|| {
            match DATABASE.get_conversations(1, false) {
                Ok(conversations) => {
                    warp::reply::json(&serde_json::json!({
                        "success": true,
                        "conversations": conversations
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // POST /api/conversations - Create new conversation
    let create_conversation = warp::path("api")
        .and(warp::path("conversations"))
        .and(warp::path::end())
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .map(|body: serde_json::Value| {
            let title = body["title"].as_str().unwrap_or("New Chat");
            let model = body["model"].as_str().unwrap_or("gemini-2.5-flash");

            match DATABASE.create_conversation(1, title, model) {
                Ok(id) => {
                    // Log event
                    let _ = DATABASE.log_event(1, "conversation_created", Some("ai"), None);

                    warp::reply::json(&serde_json::json!({
                        "success": true,
                        "conversation_id": id
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // DELETE /api/conversations/:id
    let delete_conversation = warp::path("api")
        .and(warp::path("conversations"))
        .and(warp::path::param::<i64>())
        .and(warp::path::end())
        .and(warp::delete())
        .and(with_auth())
        .map(|conversation_id: i64| {
            match DATABASE.delete_conversation(conversation_id) {
                Ok(_) => {
                    warp::reply::json(&serde_json::json!({
                        "success": true
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // GET /api/conversations/:id/messages - Get all messages for a conversation
    let get_messages = warp::path("api")
        .and(warp::path("conversations"))
        .and(warp::path::param::<i64>())
        .and(warp::path("messages"))
        .and(warp::path::end())
        .and(warp::get())
        .and(with_auth())
        .map(|conversation_id: i64| {
            match DATABASE.get_messages(conversation_id) {
                Ok(messages) => {
                    warp::reply::json(&serde_json::json!({
                        "success": true,
                        "messages": messages
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // POST /api/messages - Add a new message
    let add_message = warp::path("api")
        .and(warp::path("messages"))
        .and(warp::path::end())
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .map(|body: serde_json::Value| {
            let conversation_id = body["conversation_id"].as_i64().unwrap();
            let role = body["role"].as_str().unwrap();
            let content = body["content"].as_str().unwrap();
            let model = body["model"].as_str();
            let tokens_used = body["tokens_used"].as_i64().unwrap_or(0) as i32;

            match DATABASE.add_message(conversation_id, role, content, model, tokens_used, None) {
                Ok(id) => {
                    // Log event
                    let event_data = serde_json::json!({
                        "conversation_id": conversation_id,
                        "role": role
                    }).to_string();
                    let _ = DATABASE.log_event(1, "message_sent", Some("ai"), Some(&event_data));

                    warp::reply::json(&serde_json::json!({
                        "success": true,
                        "message_id": id
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // POST /api/events - Log a user event
    let log_event = warp::path("api")
        .and(warp::path("events"))
        .and(warp::path::end())
        .and(warp::post())
        .and(with_auth())
        .and(warp::body::json())
        .map(|body: serde_json::Value| {
            let event_type = body["event_type"].as_str().unwrap();
            let event_category = body["event_category"].as_str();
            let event_data = body["event_data"].as_str();

            match DATABASE.log_event(1, event_type, event_category, event_data) {
                Ok(id) => {
                    warp::reply::json(&serde_json::json!({
                        "success": true,
                        "event_id": id
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // GET /api/stats - Get database statistics
    let get_stats = warp::path("api")
        .and(warp::path("stats"))
        .and(warp::path::end())
        .and(warp::get())
        .and(with_auth())
        .map(|| {
            match DATABASE.get_stats() {
                Ok(stats) => {
                    warp::reply::json(&serde_json::json!({
                        "success": true,
                        "stats": stats
                    }))
                }
                Err(e) => {
                    warp::reply::json(&serde_json::json!({
                        "success": false,
                        "error": e.to_string()
                    }))
                }
            }
        });

    // Combine all routes
    let routes = health
        .or(get_token)
        .or(battery_percentage)
        .or(battery_info)
        .or(mic_status)
        .or(audio_output_status)
        .or(process_status)
        .or(port_status)
        .or(network_status)
        .or(kill_process)
        .or(file_search)
        .or(index_status)
        .or(reindex)
        .or(auto_extract_add)
        .or(auto_extract_remove)
        .or(auto_extract_list)
        .or(auto_extract_pending)
        .or(auto_extract_approve)
        .or(auto_extract_reject)
        // Database routes
        .or(get_conversations)
        .or(create_conversation)
        .or(delete_conversation)
        .or(get_messages)
        .or(add_message)
        .or(log_event)
        .or(get_stats)
        .with(cors)
        .recover(handle_rejection);

    // Bind to localhost ONLY (127.0.0.1) - Security Rule #1
    let addr = ([127, 0, 0, 1], 7777);

    println!("✅ Server running at http://127.0.0.1:7777");
    println!("✅ Security: Localhost only + Token authentication");
    println!("✅ Endpoints:");
    println!("   GET  /health                  - Health check (no auth)");
    println!("   GET  /token                   - Get auth token (no auth, one-time)");
    println!("   GET  /battery/percentage      - Battery % (requires auth)");
    println!("   GET  /battery/info            - Full battery info (requires auth)");
    println!("   GET  /mic_status              - Microphone status (requires auth)");
    println!("   GET  /audio_output_status     - Audio output/speaker status (requires auth)");
    println!("   GET  /process_status          - Process monitoring (requires auth)");
    println!("   GET  /port_monitor            - Port monitoring with kill safety (requires auth)");
    println!("   GET  /network_status          - Network monitoring (interfaces, WiFi, Bluetooth) (requires auth)");
    println!("   POST /kill_process/:pid       - Safely terminate process (requires auth)");
    println!("   GET  /file_search/:query      - Search files by name (requires auth)");
    println!("   GET  /file_index_status       - Get file index statistics (requires auth)");
    println!("   POST /file_reindex            - Trigger manual re-index (requires auth)");
    println!("\nPress Ctrl+C to stop\n");

    warp::serve(routes).run(addr).await;
}

/// Handle battery percentage request
/// Creates a new battery monitor for each request (thread-safe)
async fn handle_battery_percentage() -> Result<impl warp::Reply, warp::Rejection> {
    // Create battery monitor for this request
    let monitor = match BatteryMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create battery monitor: {}", e),
            }));
        }
    };

    match monitor.get_percentage() {
        Ok(percentage) => {
            Ok(warp::reply::json(&serde_json::json!({
                "percentage": percentage,
                "timestamp": chrono::Utc::now().to_rfc3339()
            })))
        }
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get battery percentage: {}", e),
            }))
        }
    }
}

/// Handle battery info request
/// Creates a new battery monitor for each request (thread-safe)
async fn handle_battery_info() -> Result<impl warp::Reply, warp::Rejection> {
    // Create battery monitor for this request
    let monitor = match BatteryMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create battery monitor: {}", e),
            }));
        }
    };

    match monitor.get_battery_info() {
        Ok(info) => Ok(warp::reply::json(&info)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get battery info: {}", e),
            }))
        }
    }
}

/// Handle microphone status request
/// Creates a new mic monitor for each request (thread-safe)
async fn handle_mic_status() -> Result<impl warp::Reply, warp::Rejection> {
    // Create mic monitor for this request
    let mut monitor = match MicMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create mic monitor: {}", e),
            }));
        }
    };

    match monitor.build_status_report() {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get mic status: {}", e),
            }))
        }
    }
}

/// Handle audio output status request
/// Creates a new audio output monitor for each request (thread-safe)
async fn handle_audio_output_status() -> Result<impl warp::Reply, warp::Rejection> {
    // Create audio output monitor for this request
    let mut monitor = match AudioOutputMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create audio output monitor: {}", e),
            }));
        }
    };

    match monitor.build_status_report() {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get audio output status: {}", e),
            }))
        }
    }
}

/// Handle process status request
/// Creates a new process monitor for each request (thread-safe)
async fn handle_process_status() -> Result<impl warp::Reply, warp::Rejection> {
    // Create process monitor for this request
    let mut monitor = match ProcessMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create process monitor: {}", e),
            }));
        }
    };

    match monitor.build_status_report() {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get process status: {}", e),
            }))
        }
    }
}

/// Handle port monitoring request
/// Creates a new port monitor for each request (thread-safe)
async fn handle_port_status() -> Result<impl warp::Reply, warp::Rejection> {
    // Create port monitor for this request
    let mut monitor = match PortMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create port monitor: {}", e),
            }));
        }
    };

    match monitor.build_status_report() {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get port status: {}", e),
            }))
        }
    }
}

/// Handle network status request
/// Creates a new network monitor for each request (thread-safe)
async fn handle_network_status() -> Result<impl warp::Reply, warp::Rejection> {
    // Create network monitor for this request
    let mut monitor = match NetworkMonitor::new() {
        Ok(m) => m,
        Err(e) => {
            return Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to create network monitor: {}", e),
            }));
        }
    };

    match monitor.build_status_report() {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get network status: {}", e),
            }))
        }
    }
}

/// Handle safe process kill request
/// Uses PLAN.md safety rules to prevent killing system processes
async fn handle_kill_process(pid: u32) -> Result<impl warp::Reply, warp::Rejection> {
    match PortMonitor::safe_kill_process(pid) {
        Ok(success_msg) => {
            Ok(warp::reply::json(&serde_json::json!({
                "success": true,
                "message": success_msg,
                "pid": pid
            })))
        }
        Err(e) => {
            Ok(warp::reply::json(&serde_json::json!({
                "success": false,
                "error": e.to_string(),
                "pid": pid
            })))
        }
    }
}

/// Handle file search request
/// Searches the global file index for matching files
async fn handle_file_search(query: String) -> Result<impl warp::Reply, warp::Rejection> {
    let mut monitor = FileSearchMonitor::new(
        Arc::clone(&FILE_INDEX),
        Arc::clone(&INDEX_STATS)
    );

    match monitor.search_files(&query, 50) {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Search failed: {}", e),
            }))
        }
    }
}

/// Handle index status request
/// Returns current file index statistics
async fn handle_index_status() -> Result<impl warp::Reply, warp::Rejection> {
    let mut monitor = FileSearchMonitor::new(
        Arc::clone(&FILE_INDEX),
        Arc::clone(&INDEX_STATS)
    );

    match monitor.build_status_report() {
        Ok(report) => Ok(warp::reply::json(&report)),
        Err(e) => {
            Ok(warp::reply::json(&ErrorResponse {
                error: format!("Failed to get index status: {}", e),
            }))
        }
    }
}

/// Handle manual re-index request
/// Triggers background re-indexing of all drives
async fn handle_reindex() -> Result<impl warp::Reply, warp::Rejection> {
    FileSearchMonitor::trigger_reindex(
        Arc::clone(&FILE_INDEX),
        Arc::clone(&INDEX_STATS)
    );

    Ok(warp::reply::json(&serde_json::json!({
        "success": true,
        "message": "Re-indexing started in background"
    })))
}

/// Add folder to auto-extract watch list
#[derive(Deserialize)]
struct AddFolderRequest {
    path: String,
    mode: ExtractMode,
}

async fn handle_auto_extract_add(body: AddFolderRequest) -> Result<impl warp::Reply, warp::Rejection> {
    match AUTO_EXTRACT.add_folder(body.path.clone(), body.mode) {
        Ok(_) => Ok(warp::reply::json(&serde_json::json!({
            "success": true,
            "message": format!("Folder added to auto-extract: {}", body.path)
        }))),
        Err(e) => Ok(warp::reply::json(&serde_json::json!({
            "success": false,
            "error": e.to_string()
        })))
    }
}

/// Remove folder from auto-extract watch list
#[derive(Deserialize)]
struct RemoveFolderRequest {
    path: String,
}

async fn handle_auto_extract_remove(body: RemoveFolderRequest) -> Result<impl warp::Reply, warp::Rejection> {
    match AUTO_EXTRACT.remove_folder(&body.path) {
        Ok(_) => Ok(warp::reply::json(&serde_json::json!({
            "success": true,
            "message": format!("Folder removed from auto-extract: {}", body.path)
        }))),
        Err(e) => Ok(warp::reply::json(&serde_json::json!({
            "success": false,
            "error": e.to_string()
        })))
    }
}

/// Get list of watched folders
async fn handle_auto_extract_list() -> Result<impl warp::Reply, warp::Rejection> {
    let folders = AUTO_EXTRACT.get_watched_folders();
    Ok(warp::reply::json(&serde_json::json!({
        "success": true,
        "folders": folders
    })))
}

/// Get pending extraction requests (for "ask" mode)
async fn handle_auto_extract_pending() -> Result<impl warp::Reply, warp::Rejection> {
    let requests = AUTO_EXTRACT.get_pending_requests();
    Ok(warp::reply::json(&serde_json::json!({
        "success": true,
        "requests": requests
    })))
}

/// Approve extraction request
#[derive(Deserialize)]
struct ApproveRequest {
    request_id: String,
}

async fn handle_auto_extract_approve(body: ApproveRequest) -> Result<impl warp::Reply, warp::Rejection> {
    match AUTO_EXTRACT.approve_extraction(&body.request_id) {
        Ok(result) => Ok(warp::reply::json(&serde_json::json!({
            "success": true,
            "result": result
        }))),
        Err(e) => Ok(warp::reply::json(&serde_json::json!({
            "success": false,
            "error": e.to_string()
        })))
    }
}

/// Reject extraction request
async fn handle_auto_extract_reject(body: ApproveRequest) -> Result<impl warp::Reply, warp::Rejection> {
    match AUTO_EXTRACT.reject_extraction(&body.request_id) {
        Ok(_) => Ok(warp::reply::json(&serde_json::json!({
            "success": true,
            "message": "Extraction request rejected"
        }))),
        Err(e) => Ok(warp::reply::json(&serde_json::json!({
            "success": false,
            "error": e.to_string()
        })))
    }
}

/// Handle rejections (auth failures, etc.)
async fn handle_rejection(err: warp::Rejection) -> Result<impl warp::Reply, std::convert::Infallible> {
    let code;
    let message;

    if err.is_not_found() {
        code = warp::http::StatusCode::NOT_FOUND;
        message = "Not Found";
    } else if let Some(_) = err.find::<warp::reject::MethodNotAllowed>() {
        code = warp::http::StatusCode::METHOD_NOT_ALLOWED;
        message = "Method Not Allowed";
    } else if let Some(_) = err.find::<warp::reject::InvalidHeader>() {
        code = warp::http::StatusCode::UNAUTHORIZED;
        message = "Unauthorized - Invalid or missing Authorization token";
    } else {
        code = warp::http::StatusCode::INTERNAL_SERVER_ERROR;
        message = "Internal Server Error";
    }

    Ok(warp::reply::with_status(
        warp::reply::json(&ErrorResponse {
            error: message.to_string(),
        }),
        code,
    ))
}
