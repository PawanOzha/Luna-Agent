use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::error::Error;
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};
use std::thread;

// File index: lowercase filename -> FileInfo for fast case-insensitive search
pub type FileIndex = HashMap<String, Vec<FileInfo>>;

/// Main file search monitor with background indexing
pub struct FileSearchMonitor {
    errors: Vec<String>,
    index: Arc<Mutex<FileIndex>>,
    stats: Arc<Mutex<IndexStats>>,
}

/// Individual file information
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FileInfo {
    pub path: String,           // Full path: "C:\Users\...\file.txt"
    pub name: String,           // File name: "file.txt"
    pub size_bytes: u64,        // File size in bytes
    pub modified: i64,          // Unix timestamp (seconds since epoch)
    pub file_type: String,      // Extension or "Folder"
    pub parent_dir: String,     // Parent directory path
}

/// Search results report
#[derive(Debug, Serialize, Deserialize)]
pub struct FileSearchReport {
    pub timestamp: String,
    pub results: Vec<FileInfo>,
    pub total_matches: usize,
    pub search_time_ms: u64,
    pub errors: Vec<String>,
}

/// Index statistics for monitoring
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct IndexStats {
    pub total_files: usize,
    pub total_size_bytes: u64,
    pub last_index_time: String,
    pub index_duration_ms: u64,
    pub is_indexing: bool,
    pub indexed_drives: Vec<String>,
}

/// Index status report
#[derive(Debug, Serialize, Deserialize)]
pub struct IndexStatusReport {
    pub timestamp: String,
    pub stats: IndexStats,
    pub errors: Vec<String>,
}

impl FileSearchMonitor {
    /// Create a new file search monitor
    pub fn new(index: Arc<Mutex<FileIndex>>, stats: Arc<Mutex<IndexStats>>) -> Self {
        FileSearchMonitor {
            errors: Vec::new(),
            index,
            stats,
        }
    }

    /// Build status report with current index statistics
    pub fn build_status_report(&mut self) -> Result<IndexStatusReport, Box<dyn Error>> {
        let stats = self.stats.lock().unwrap().clone();

        Ok(IndexStatusReport {
            timestamp: chrono::Utc::now().to_rfc3339(),
            stats,
            errors: self.errors.clone(),
        })
    }

    /// Search files by name (case-insensitive substring match)
    pub fn search_files(&mut self, query: &str, limit: usize) -> Result<FileSearchReport, Box<dyn Error>> {
        let start_time = SystemTime::now();
        let query_lower = query.to_lowercase();

        let index = self.index.lock().unwrap();
        let mut results: Vec<FileInfo> = Vec::new();

        // Search through all keys that contain the query
        for (key, files) in index.iter() {
            if key.contains(&query_lower) {
                results.extend(files.clone());
            }
        }

        // Sort by relevance
        results.sort_by(|a, b| {
            let a_name_lower = a.name.to_lowercase();
            let b_name_lower = b.name.to_lowercase();

            // Exact match first
            let a_exact = a_name_lower == query_lower;
            let b_exact = b_name_lower == query_lower;
            if a_exact != b_exact {
                return b_exact.cmp(&a_exact);
            }

            // Starts with query second
            let a_starts = a_name_lower.starts_with(&query_lower);
            let b_starts = b_name_lower.starts_with(&query_lower);
            if a_starts != b_starts {
                return b_starts.cmp(&a_starts);
            }

            // Shorter names third (more specific)
            a.name.len().cmp(&b.name.len())
        });

        let total_matches = results.len();
        results.truncate(limit);

        let search_time = start_time.elapsed().unwrap();

        Ok(FileSearchReport {
            timestamp: chrono::Utc::now().to_rfc3339(),
            results,
            total_matches,
            search_time_ms: search_time.as_millis() as u64,
            errors: self.errors.clone(),
        })
    }

    /// Start background indexing thread
    pub fn start_background_indexing(index: Arc<Mutex<FileIndex>>, stats: Arc<Mutex<IndexStats>>) {
        thread::spawn(move || {
            loop {
                // Set indexing flag
                {
                    let mut s = stats.lock().unwrap();
                    s.is_indexing = true;
                }

                println!("[File Index] Starting file system indexing...");
                let start_time = SystemTime::now();

                let drives = get_fixed_drives();
                let mut new_index: FileIndex = HashMap::new();
                let mut total_size = 0u64;
                let mut total_files = 0usize;

                // Index each drive
                for drive in &drives {
                    println!("[File Index] Indexing drive: {}", drive);
                    index_directory(Path::new(&drive), &mut new_index, &mut total_size, &mut total_files);
                }

                let duration = start_time.elapsed().unwrap();

                // Atomic swap of index
                {
                    let mut idx = index.lock().unwrap();
                    *idx = new_index;
                }

                // Update stats
                {
                    let mut s = stats.lock().unwrap();
                    s.total_files = total_files;
                    s.total_size_bytes = total_size;
                    s.last_index_time = chrono::Utc::now().to_rfc3339();
                    s.index_duration_ms = duration.as_millis() as u64;
                    s.is_indexing = false;
                    s.indexed_drives = drives.clone();
                }

                println!("[File Index] ✅ Indexing complete: {} files, {} MB, took {} ms",
                    total_files,
                    total_size / 1024 / 1024,
                    duration.as_millis()
                );

                // Sleep for 30 minutes before next index
                thread::sleep(Duration::from_secs(1800));
            }
        });
    }

    /// Trigger immediate re-indexing (for manual refresh)
    pub fn trigger_reindex(index: Arc<Mutex<FileIndex>>, stats: Arc<Mutex<IndexStats>>) {
        thread::spawn(move || {
            // Set indexing flag
            {
                let mut s = stats.lock().unwrap();
                s.is_indexing = true;
            }

            println!("[File Index] Manual re-index triggered");
            let start_time = SystemTime::now();

            let drives = get_fixed_drives();
            let mut new_index: FileIndex = HashMap::new();
            let mut total_size = 0u64;
            let mut total_files = 0usize;

            // Index each drive
            for drive in &drives {
                println!("[File Index] Indexing drive: {}", drive);
                index_directory(Path::new(&drive), &mut new_index, &mut total_size, &mut total_files);
            }

            let duration = start_time.elapsed().unwrap();

            // Atomic swap of index
            {
                let mut idx = index.lock().unwrap();
                *idx = new_index;
            }

            // Update stats
            {
                let mut s = stats.lock().unwrap();
                s.total_files = total_files;
                s.total_size_bytes = total_size;
                s.last_index_time = chrono::Utc::now().to_rfc3339();
                s.index_duration_ms = duration.as_millis() as u64;
                s.is_indexing = false;
                s.indexed_drives = drives.clone();
            }

            println!("[File Index] ✅ Re-indexing complete: {} files", total_files);
        });
    }
}

/// Get user-specific directories for fast indexing (Desktop, Documents, Downloads, current project)
/// This is MUCH faster than indexing entire drives - indexes in seconds instead of minutes
#[cfg(target_os = "windows")]
fn get_fixed_drives() -> Vec<String> {
    let mut paths = Vec::new();

    // Get current executable directory (where the app is running)
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            paths.push(exe_dir.to_string_lossy().to_string());
        }
    }

    // Get user profile directory - Index only Desktop for FAST startup (3-10 seconds)
    // Users can manually trigger full re-index from UI if they want Documents/Downloads
    if let Ok(user_profile) = std::env::var("USERPROFILE") {
        // Add only Desktop folders for fast indexing
        paths.push(format!("{}\\Desktop", user_profile));

        // Add OneDrive Desktop if it exists
        let onedrive_desktop = format!("{}\\OneDrive\\Desktop", user_profile);
        if Path::new(&onedrive_desktop).exists() {
            paths.push(onedrive_desktop);
        }
    }

    // Filter out paths that don't exist
    paths.retain(|p| Path::new(p).exists());

    // If no paths found, fall back to C:\Users
    if paths.is_empty() {
        paths.push("C:\\Users".to_string());
    }

    println!("[File Index] Indexing paths: {:?}", paths);
    paths
}

#[cfg(not(target_os = "windows"))]
fn get_fixed_drives() -> Vec<String> {
    // On non-Windows platforms, just return root
    vec!["/".to_string()]
}

/// Check if path should be skipped (system directories, etc.)
/// Only skip truly unnecessary directories for faster indexing
fn should_skip_path(path: &Path) -> bool {
    let path_str = path.to_string_lossy().to_lowercase();

    // Skip only essential directories (node_modules, .git, system folders)
    // This is minimal to keep indexing fast while showing most files
    let skip_patterns = [
        "\\windows\\",
        "\\program files\\",
        "\\$recycle.bin",
        "\\system volume information",
        "\\programdata\\",
        "\\appdata\\local\\temp",
        "\\appdata\\local\\microsoft",
        "\\appdata\\roaming\\microsoft",
        "node_modules\\",  // Skip node_modules subdirectories
        "\\.git\\",        // Skip .git subdirectories (but allow .gitignore etc)
        "\\target\\debug", // Skip Rust debug builds
        "\\target\\release", // Skip Rust release builds (but index target root)
    ];

    skip_patterns.iter().any(|pattern| path_str.contains(pattern))
}

/// Recursively index a directory
fn index_directory(path: &Path, index: &mut FileIndex, total_size: &mut u64, total_files: &mut usize) {
    // Skip system/hidden directories
    if should_skip_path(path) {
        return;
    }

    match fs::read_dir(path) {
        Ok(entries) => {
            for entry in entries.flatten() {
                let entry_path = entry.path();

                // Don't skip hidden files anymore - users need to find .env, .gitignore, etc.
                // #[cfg(target_os = "windows")]
                // {
                //     if is_hidden_file(&entry_path) {
                //         continue;
                //     }
                // }

                if entry_path.is_dir() {
                    // Index the folder itself first
                    if let Ok(metadata) = fs::metadata(&entry_path) {
                        let folder_name = entry_path
                            .file_name()
                            .unwrap()
                            .to_string_lossy()
                            .to_string();

                        let folder_info = FileInfo {
                            path: entry_path.to_string_lossy().to_string(),
                            name: folder_name.clone(),
                            size_bytes: 0, // Folders don't have size in this context
                            modified: metadata
                                .modified()
                                .unwrap()
                                .duration_since(SystemTime::UNIX_EPOCH)
                                .unwrap()
                                .as_secs() as i64,
                            file_type: "Folder".to_string(),
                            parent_dir: entry_path
                                .parent()
                                .map(|p| p.to_string_lossy().to_string())
                                .unwrap_or_default(),
                        };

                        // Insert folder with lowercase key for case-insensitive search
                        let key = folder_name.to_lowercase();
                        index.entry(key).or_insert_with(Vec::new).push(folder_info);
                        *total_files += 1; // Count folders too
                    }

                    // Then recurse into subdirectories
                    index_directory(&entry_path, index, total_size, total_files);
                } else if entry_path.is_file() {
                    // Index file
                    if let Ok(metadata) = fs::metadata(&entry_path) {
                        let size = metadata.len();
                        *total_size += size;
                        *total_files += 1;

                        let file_name = entry_path
                            .file_name()
                            .unwrap()
                            .to_string_lossy()
                            .to_string();

                        let file_info = FileInfo {
                            path: entry_path.to_string_lossy().to_string(),
                            name: file_name.clone(),
                            size_bytes: size,
                            modified: metadata
                                .modified()
                                .unwrap()
                                .duration_since(SystemTime::UNIX_EPOCH)
                                .unwrap()
                                .as_secs() as i64,
                            file_type: entry_path
                                .extension()
                                .map(|e| e.to_string_lossy().to_string())
                                .unwrap_or_else(|| "File".to_string()),
                            parent_dir: entry_path
                                .parent()
                                .map(|p| p.to_string_lossy().to_string())
                                .unwrap_or_default(),
                        };

                        // Insert with lowercase key for case-insensitive search
                        let key = file_name.to_lowercase();
                        index.entry(key).or_insert_with(Vec::new).push(file_info);
                    }
                }
            }
        }
        Err(_) => {
            // Silently skip permission errors
        }
    }
}

/// Check if file is hidden (Windows only)
#[cfg(target_os = "windows")]
fn is_hidden_file(path: &Path) -> bool {
    use windows::Win32::Storage::FileSystem::GetFileAttributesW;
    use std::os::windows::ffi::OsStrExt;

    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(Some(0))
        .collect();

    unsafe {
        let attrs = GetFileAttributesW(windows::core::PCWSTR(wide.as_ptr()));
        if attrs == u32::MAX {
            // Error getting attributes, assume not hidden
            return false;
        }
        // FILE_ATTRIBUTE_HIDDEN = 0x2
        (attrs & 0x2) != 0
    }
}
