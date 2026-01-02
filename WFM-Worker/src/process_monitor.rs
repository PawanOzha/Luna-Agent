use serde::{Deserialize, Serialize};
use std::error::Error;
use sysinfo::System;
use std::time::Duration;

/// Complete process monitoring report
#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessStatusReport {
    pub timestamp: String,
    pub processes: Vec<ProcessInfo>,
    pub total_count: usize,
    pub errors: Vec<String>,
}

/// Individual process information
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub cpu_percent: f32,        // CPU usage as percentage (0-100)
    pub memory_mb: f64,           // Memory usage in MB
    pub memory_percent: f32,      // Memory as % of total RAM
    pub network_bytes_sent: u64,  // Total bytes sent (cumulative) - 0 for MVP
    pub network_bytes_recv: u64,  // Total bytes received (cumulative) - 0 for MVP
}

/// Main process monitor struct
pub struct ProcessMonitor {
    errors: Vec<String>,
    sys: System,
}

impl ProcessMonitor {
    /// Create a new process monitor
    pub fn new() -> Result<Self, Box<dyn Error>> {
        Ok(ProcessMonitor {
            errors: Vec::new(),
            sys: System::new_all(),
        })
    }

    /// Build a complete status report with top 20 processes sorted by CPU usage
    pub fn build_status_report(&mut self) -> Result<ProcessStatusReport, Box<dyn Error>> {
        #[cfg(target_os = "windows")]
        {
            // First refresh to initialize data
            self.sys.refresh_all();

            // Small delay for accurate CPU calculation
            std::thread::sleep(Duration::from_millis(200));

            // Second refresh for accurate CPU usage
            self.sys.refresh_processes();

            // Collect all process info
            let mut processes = self.collect_process_info();
            let total_count = processes.len();

            // Sort by CPU usage (descending)
            processes.sort_by(|a, b| {
                b.cpu_percent.partial_cmp(&a.cpu_percent).unwrap_or(std::cmp::Ordering::Equal)
            });

            // Take top 20
            processes.truncate(20);

            Ok(ProcessStatusReport {
                timestamp: chrono::Utc::now().to_rfc3339(),
                processes,
                total_count,
                errors: self.errors.clone(),
            })
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("Process monitoring is only supported on Windows".into())
        }
    }

    #[cfg(target_os = "windows")]
    fn collect_process_info(&mut self) -> Vec<ProcessInfo> {
        let mut process_list = Vec::new();

        for (pid, process) in self.sys.processes() {
            // Get basic info from sysinfo
            let name = process.name().to_string();
            let cpu_percent = process.cpu_usage();
            let memory_bytes = process.memory();
            let memory_mb = memory_bytes as f64 / (1024.0 * 1024.0);

            // Calculate memory percentage
            let total_memory = self.sys.total_memory();
            let memory_percent = if total_memory > 0 {
                (memory_bytes as f64 / total_memory as f64) * 100.0
            } else {
                0.0
            };

            // Get network usage (MVP: returns 0,0)
            // Future enhancement: Use Windows API GetExtendedTcpTable/GetExtendedUdpTable
            let (network_bytes_sent, network_bytes_recv) = (0, 0);

            process_list.push(ProcessInfo {
                pid: pid.as_u32(),
                name,
                cpu_percent,
                memory_mb,
                memory_percent: memory_percent as f32,
                network_bytes_sent,
                network_bytes_recv,
            });
        }

        process_list
    }

    #[cfg(target_os = "windows")]
    fn get_process_network_usage(&mut self, _pid: u32) -> (u64, u64) {
        // MVP: Return 0,0
        // Full implementation would use GetExtendedTcpTable/GetExtendedUdpTable
        // from Windows API to map network connections to PIDs
        // This is complex and will be added in phase 2
        (0, 0)
    }
}
