use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::error::Error;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tokio::sync::mpsc;
use zip::ZipArchive;

/// Mode for auto-extraction
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ExtractMode {
    #[serde(rename = "ask")]
    Ask,  // Ask user before extracting
    #[serde(rename = "auto")]
    Auto, // Auto extract without asking
}

/// Watched folder configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatchedFolder {
    pub path: String,
    pub mode: ExtractMode,
    pub enabled: bool,
}

/// Extraction request for "ask" mode
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractionRequest {
    pub id: String,
    pub archive_path: String,
    pub folder_path: String,
    pub archive_name: String,
    pub timestamp: String,
}

/// Extraction result
#[derive(Debug, Serialize, Deserialize)]
pub struct ExtractionResult {
    pub success: bool,
    pub archive_path: String,
    pub extracted_to: String,
    pub files_extracted: usize,
    pub error: Option<String>,
}

/// Auto-extract monitor with file system watching
pub struct AutoExtractMonitor {
    watched_folders: Arc<Mutex<HashMap<String, WatchedFolder>>>,
    pending_requests: Arc<Mutex<Vec<ExtractionRequest>>>,
    event_tx: mpsc::UnboundedSender<ExtractionRequest>,
    watcher_tx: Arc<Mutex<Option<mpsc::UnboundedSender<WatcherCommand>>>>,
}

/// Commands for the file watcher
enum WatcherCommand {
    Watch(String),
    Unwatch(String),
}

impl AutoExtractMonitor {
    /// Create new auto-extract monitor
    pub fn new() -> (Self, mpsc::UnboundedReceiver<ExtractionRequest>) {
        let (event_tx, event_rx) = mpsc::unbounded_channel();

        (
            AutoExtractMonitor {
                watched_folders: Arc::new(Mutex::new(HashMap::new())),
                pending_requests: Arc::new(Mutex::new(Vec::new())),
                event_tx,
                watcher_tx: Arc::new(Mutex::new(None)),
            },
            event_rx,
        )
    }

    /// Add a folder to watch list
    pub fn add_folder(&self, path: String, mode: ExtractMode) -> Result<(), Box<dyn Error>> {
        // Validate path exists and is a directory
        let folder_path = Path::new(&path);
        if !folder_path.exists() {
            return Err("Folder does not exist".into());
        }
        if !folder_path.is_dir() {
            return Err("Path is not a directory".into());
        }

        let watched_folder = WatchedFolder {
            path: path.clone(),
            mode,
            enabled: true,
        };

        let mut folders = self.watched_folders.lock().unwrap();

        // Check if folder is already being watched
        if folders.contains_key(&path) {
            println!("[Auto-Extract] Folder already being watched: {}", path);
            return Ok(());
        }

        folders.insert(path.clone(), watched_folder);
        drop(folders); // Release lock before sending command

        // Send watch command to watcher if it's running
        if let Some(tx) = self.watcher_tx.lock().unwrap().as_ref() {
            let _ = tx.send(WatcherCommand::Watch(path.clone()));
        }

        println!("[Auto-Extract] Added folder to watch: {}", path);

        // Scan for existing ZIP files in the folder
        self.scan_existing_zips(&path);

        Ok(())
    }

    /// Scan folder for existing ZIP files and create extraction requests
    /// Called when folder is first added to watch list
    pub fn scan_existing_zips(&self, folder_path: &str) {
        let path = Path::new(folder_path);
        if !path.exists() || !path.is_dir() {
            return;
        }

        println!("[Auto-Extract] 🔍 Scanning folder for existing ZIP files: {}", folder_path);

        // Read directory entries
        let entries = match std::fs::read_dir(path) {
            Ok(entries) => entries,
            Err(e) => {
                eprintln!("[Auto-Extract] Failed to read directory {}: {}", folder_path, e);
                return;
            }
        };

        let mut zip_count = 0;
        for entry in entries.flatten() {
            let file_path = entry.path();
            if file_path.is_file() && is_zip_file(&file_path) {
                zip_count += 1;
                println!("[Auto-Extract] 📦 Found existing ZIP: {}", file_path.display());
                // Process as if it was just created
                self.handle_file_created(&file_path);
            }
        }

        if zip_count > 0 {
            println!("[Auto-Extract] ✅ Found {} existing ZIP file(s)", zip_count);
        } else {
            println!("[Auto-Extract] No existing ZIP files found");
        }
    }

    /// Remove a folder from watch list
    pub fn remove_folder(&self, path: &str) -> Result<(), Box<dyn Error>> {
        let mut folders = self.watched_folders.lock().unwrap();
        if folders.remove(path).is_some() {
            drop(folders); // Release lock before sending command

            // Send unwatch command to watcher if it's running
            if let Some(tx) = self.watcher_tx.lock().unwrap().as_ref() {
                let _ = tx.send(WatcherCommand::Unwatch(path.to_string()));
            }

            println!("[Auto-Extract] Removed folder from watch: {}", path);
            Ok(())
        } else {
            Err("Folder not found in watch list".into())
        }
    }

    /// Get all watched folders
    pub fn get_watched_folders(&self) -> Vec<WatchedFolder> {
        let folders = self.watched_folders.lock().unwrap();
        folders.values().cloned().collect()
    }

    /// Get pending extraction requests (for "ask" mode)
    pub fn get_pending_requests(&self) -> Vec<ExtractionRequest> {
        let requests = self.pending_requests.lock().unwrap();
        requests.clone()
    }

    /// Handle file creation event
    pub fn handle_file_created(&self, file_path: &Path) {
        // Check if file is a zip archive
        if !is_zip_file(file_path) {
            return;
        }

        // Get parent directory
        let parent = match file_path.parent() {
            Some(p) => p.to_string_lossy().to_string(),
            None => return,
        };

        // Check if parent is in watched folders
        let folders = self.watched_folders.lock().unwrap();
        let watched_folder = match folders.get(&parent) {
            Some(f) if f.enabled => f.clone(),
            _ => return,
        };

        drop(folders); // Release lock

        let archive_path = file_path.to_string_lossy().to_string();
        let archive_name = file_path
            .file_stem()
            .unwrap()
            .to_string_lossy()
            .to_string();

        println!(
            "[Auto-Extract] Detected zip file: {} (mode: {:?})",
            archive_name, watched_folder.mode
        );

        match watched_folder.mode {
            ExtractMode::Auto => {
                // Auto extract immediately
                println!("[Auto-Extract] Auto-extracting: {}", archive_name);
                let _ = Self::extract_zip_archive(&archive_path, &parent);
            }
            ExtractMode::Ask => {
                // Check if request already exists for this archive
                let mut pending = self.pending_requests.lock().unwrap();
                let already_exists = pending.iter().any(|r| r.archive_path == archive_path);

                if already_exists {
                    println!("[Auto-Extract] Request already exists for: {}", archive_name);
                    return;
                }

                // Create extraction request
                let request = ExtractionRequest {
                    id: uuid::Uuid::new_v4().to_string(),
                    archive_path: archive_path.clone(),
                    folder_path: parent.clone(),
                    archive_name: archive_name.clone(),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                };

                // Add to pending requests
                pending.push(request.clone());
                drop(pending);

                // Send event to notify Electron
                println!("[Auto-Extract] Asking user for: {}", archive_name);
                let _ = self.event_tx.send(request);
            }
        }
    }

    /// Approve and extract a pending request
    pub fn approve_extraction(&self, request_id: &str) -> Result<ExtractionResult, Box<dyn Error>> {
        // Find and remove from pending
        let mut pending = self.pending_requests.lock().unwrap();
        let request_idx = pending
            .iter()
            .position(|r| r.id == request_id)
            .ok_or("Request not found")?;

        let request = pending.remove(request_idx);
        drop(pending);

        println!(
            "[Auto-Extract] User approved extraction: {}",
            request.archive_name
        );

        // Extract the archive
        Self::extract_zip_archive(&request.archive_path, &request.folder_path)
    }

    /// Reject a pending request
    pub fn reject_extraction(&self, request_id: &str) -> Result<(), Box<dyn Error>> {
        let mut pending = self.pending_requests.lock().unwrap();
        let request_idx = pending
            .iter()
            .position(|r| r.id == request_id)
            .ok_or("Request not found")?;

        let request = pending.remove(request_idx);
        println!(
            "[Auto-Extract] User rejected extraction: {}",
            request.archive_name
        );

        Ok(())
    }

    /// Extract a zip archive
    fn extract_zip_archive(
        archive_path: &str,
        parent_folder: &str,
    ) -> Result<ExtractionResult, Box<dyn Error>> {
        let archive_file = File::open(archive_path)?;
        let mut archive = ZipArchive::new(archive_file)?;

        // Create extraction folder
        let archive_name = Path::new(archive_path)
            .file_stem()
            .unwrap()
            .to_string_lossy()
            .to_string();

        let extract_to = Path::new(parent_folder).join(&archive_name);

        // Check if folder already exists
        if extract_to.exists() {
            return Err(format!("Folder already exists: {}", extract_to.display()).into());
        }

        fs::create_dir_all(&extract_to)?;

        let file_count = archive.len();
        println!(
            "[Auto-Extract] Extracting {} files to: {}",
            file_count,
            extract_to.display()
        );

        // Extract all files with security checks
        for i in 0..file_count {
            let mut file = archive.by_index(i)?;
            let file_path = match file.enclosed_name() {
                Some(path) => path,
                None => {
                    println!("[Auto-Extract] Skipping unsafe path in archive");
                    continue;
                }
            };

            let output_path = extract_to.join(file_path);

            // Security: Ensure path is within extraction directory
            if !output_path.starts_with(&extract_to) {
                println!("[Auto-Extract] SECURITY: Blocked path traversal attempt");
                continue;
            }

            if file.is_dir() {
                fs::create_dir_all(&output_path)?;
            } else {
                if let Some(parent) = output_path.parent() {
                    fs::create_dir_all(parent)?;
                }

                let mut output_file = File::create(&output_path)?;
                io::copy(&mut file, &mut output_file)?;

                // Set file permissions on Unix
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    if let Some(mode) = file.unix_mode() {
                        fs::set_permissions(&output_path, fs::Permissions::from_mode(mode))?;
                    }
                }
            }
        }

        println!("[Auto-Extract] ✅ Extraction complete: {}", archive_name);

        Ok(ExtractionResult {
            success: true,
            archive_path: archive_path.to_string(),
            extracted_to: extract_to.to_string_lossy().to_string(),
            files_extracted: file_count,
            error: None,
        })
    }

    /// Start file system watcher (event-driven, low CPU)
    /// Uses OS-level APIs: Windows (ReadDirectoryChangesW), Linux (inotify), macOS (FSEvents)
    pub fn start_watcher(self: Arc<Self>) -> Result<(), Box<dyn Error>> {
        let (event_tx, mut event_rx) = mpsc::unbounded_channel();
        let (cmd_tx, mut cmd_rx) = mpsc::unbounded_channel();

        // Store the command sender so add_folder/remove_folder can use it
        *self.watcher_tx.lock().unwrap() = Some(cmd_tx);

        // Create watcher with optimized config
        let config = Config::default()
            .with_poll_interval(std::time::Duration::from_secs(2)); // Fallback only, not used on Windows

        let mut watcher = RecommendedWatcher::new(
            move |res: Result<Event, notify::Error>| {
                if let Ok(event) = res {
                    let _ = event_tx.send(event);
                }
            },
            config,
        )?;

        // Watch initial folders
        let initial_folders = {
            let watched = self.watched_folders.lock().unwrap();
            watched
                .values()
                .filter(|f| f.enabled)
                .map(|f| f.path.clone())
                .collect::<Vec<_>>()
        };

        for folder in initial_folders {
            let path = Path::new(&folder);
            if path.exists() {
                if let Err(e) = watcher.watch(path, RecursiveMode::NonRecursive) {
                    eprintln!("[Auto-Extract] Failed to watch folder {}: {}", folder, e);
                } else {
                    println!("[Auto-Extract] Watching: {}", folder);
                }
            }
        }

        // Keep watcher alive and handle dynamic path additions
        let watcher_handle = Arc::new(Mutex::new(watcher));
        let watcher_clone = Arc::clone(&watcher_handle);

        // Spawn task to handle watch/unwatch commands
        tokio::spawn(async move {
            while let Some(cmd) = cmd_rx.recv().await {
                let mut watcher = watcher_clone.lock().unwrap();
                match cmd {
                    WatcherCommand::Watch(path_str) => {
                        let path = Path::new(&path_str);
                        if path.exists() {
                            if let Err(e) = watcher.watch(path, RecursiveMode::NonRecursive) {
                                eprintln!("[Auto-Extract] Failed to watch folder {}: {}", path_str, e);
                            } else {
                                println!("[Auto-Extract] ✅ Now watching: {}", path_str);
                            }
                        }
                    }
                    WatcherCommand::Unwatch(path_str) => {
                        let path = Path::new(&path_str);
                        if let Err(e) = watcher.unwatch(path) {
                            eprintln!("[Auto-Extract] Failed to unwatch folder {}: {}", path_str, e);
                        } else {
                            println!("[Auto-Extract] ❌ Stopped watching: {}", path_str);
                        }
                    }
                }
            }
        });

        // Process file events with debouncing
        let monitor = self.clone();
        let mut last_event_time: std::collections::HashMap<std::path::PathBuf, std::time::Instant> =
            std::collections::HashMap::new();

        tokio::spawn(async move {
            while let Some(event) = event_rx.recv().await {
                if let EventKind::Create(_) = event.kind {
                    for path in event.paths {
                        if path.is_file() {
                            // Debounce: Ignore events within 500ms of last event for same file
                            let now = std::time::Instant::now();
                            if let Some(last_time) = last_event_time.get(&path) {
                                if now.duration_since(*last_time).as_millis() < 500 {
                                    continue; // Skip duplicate event
                                }
                            }
                            last_event_time.insert(path.clone(), now);

                            // Handle file creation
                            monitor.handle_file_created(&path);
                        }
                    }
                }
            }
        });

        println!("[Auto-Extract] ✅ Event-driven file watcher started (low CPU)");
        Ok(())
    }
}

/// Check if file is a zip archive
fn is_zip_file(path: &Path) -> bool {
    if let Some(ext) = path.extension() {
        ext.to_string_lossy().to_lowercase() == "zip"
    } else {
        false
    }
}
