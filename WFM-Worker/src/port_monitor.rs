use serde::{Deserialize, Serialize};
use std::error::Error;

// ============================================================================
// DATA STRUCTURES
// ============================================================================

/// Complete port monitoring report
#[derive(Debug, Serialize, Deserialize)]
pub struct PortStatusReport {
    pub timestamp: String,
    pub tcp_ports: Vec<PortInfo>,
    pub udp_ports: Vec<PortInfo>,
    pub total_listening: usize,
    pub high_risk_count: usize,
    pub medium_risk_count: usize,
    pub errors: Vec<String>,
}

/// Kill safety assessment based on PLAN.md guidelines
#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum KillSafety {
    /// NEVER kill - System critical process
    NeverKill,
    /// Safe to kill - User application on loopback
    SafeToKill,
    /// Investigate first - Could be important (DB, Docker, etc.)
    InvestigateFirst,
    /// Don't kill - Ephemeral/browser connection
    DoNotKill,
}

/// Individual port information
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PortInfo {
    pub port: u16,
    pub protocol: String,
    pub local_address: String,
    pub state: String,
    pub process_id: u32,
    pub process_name: String,
    pub process_path: String,
    pub category: PortCategory,
    pub binding_type: BindingType,
    pub risk_level: RiskLevel,
    pub service_name: Option<String>,
    pub kill_safety: KillSafety,
    pub user_recommendation: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum PortCategory {
    System,      // 0-1023
    User,        // 1024-49151
    Ephemeral,   // 49152-65535
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum BindingType {
    Loopback,    // 127.0.0.1 / ::1
    Public,      // 0.0.0.0 / :: or specific IP
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum RiskLevel {
    Safe,        // Loopback binding
    Normal,      // Known service or ephemeral
    Medium,      // Known dev/db ports on public
    High,        // Unknown system port or suspicious
}

/// Main port monitor struct
pub struct PortMonitor {
    errors: Vec<String>,
}

// ============================================================================
// IMPLEMENTATION
// ============================================================================

impl PortMonitor {
    pub fn new() -> Result<Self, Box<dyn Error>> {
        Ok(PortMonitor {
            errors: Vec::new(),
        })
    }

    pub fn build_status_report(&mut self) -> Result<PortStatusReport, Box<dyn Error>> {
        #[cfg(target_os = "windows")]
        {
            let tcp_ports = self.get_tcp_listening_ports();
            let udp_ports = self.get_udp_listening_ports();

            let total_listening = tcp_ports.len() + udp_ports.len();
            let high_risk_count = tcp_ports.iter().chain(udp_ports.iter())
                .filter(|p| p.risk_level == RiskLevel::High)
                .count();
            let medium_risk_count = tcp_ports.iter().chain(udp_ports.iter())
                .filter(|p| p.risk_level == RiskLevel::Medium)
                .count();

            Ok(PortStatusReport {
                timestamp: chrono::Utc::now().to_rfc3339(),
                tcp_ports,
                udp_ports,
                total_listening,
                high_risk_count,
                medium_risk_count,
                errors: self.errors.clone(),
            })
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("Port monitoring is only supported on Windows".into())
        }
    }

    #[cfg(target_os = "windows")]
    fn get_tcp_listening_ports(&mut self) -> Vec<PortInfo> {
        use windows::Win32::NetworkManagement::IpHelper::*;
        use windows::Win32::Networking::WinSock::*;
        use windows::Win32::Foundation::NO_ERROR;

        let mut ports = Vec::new();

        unsafe {
            // First call to get required size
            let mut size: u32 = 0;
            let _ = GetExtendedTcpTable(
                None,
                &mut size,
                false,
                AF_INET.0 as u32,
                TCP_TABLE_OWNER_PID_LISTENER,
                0,
            );

            if size == 0 {
                self.errors.push("Failed to get TCP table size".to_string());
                return ports;
            }

            // Allocate buffer
            let mut buffer = vec![0u8; size as usize];

            // Get the actual table
            let result = GetExtendedTcpTable(
                Some(buffer.as_mut_ptr() as *mut _),
                &mut size,
                false,
                AF_INET.0 as u32,
                TCP_TABLE_OWNER_PID_LISTENER,
                0,
            );

            if result == NO_ERROR.0 {
                    let table = &*(buffer.as_ptr() as *const MIB_TCPTABLE_OWNER_PID);
                    let entries = std::slice::from_raw_parts(
                        table.table.as_ptr(),
                        table.dwNumEntries as usize,
                    );

                    for entry in entries {
                        // Convert port from network byte order
                        // Windows stores port in network byte order - need to swap bytes
                        let port = ((entry.dwLocalPort & 0xFF00) >> 8 | (entry.dwLocalPort & 0x00FF) << 8) as u16;

                        // Convert IP address
                        let ip_bytes = entry.dwLocalAddr.to_ne_bytes();
                        let local_addr = format!(
                            "{}.{}.{}.{}",
                            ip_bytes[0], ip_bytes[1], ip_bytes[2], ip_bytes[3]
                        );

                        // Get state
                        let state = if entry.dwState == MIB_TCP_STATE_LISTEN.0 as u32 {
                            "LISTENING"
                        } else {
                            continue; // Skip non-listening
                        };

                        let pid = entry.dwOwningPid;
                        let (process_name, process_path) = self.get_process_info(pid);

                        // Get port category
                        let category = Self::get_port_category(port);

                        // Get binding type
                        let binding_type = if local_addr == "127.0.0.1" || local_addr == "::1" {
                            BindingType::Loopback
                        } else {
                            BindingType::Public
                        };

                        // Get service name
                        let service_name = Self::get_service_name(port);

                        // Calculate risk level
                        let risk_level = Self::calculate_risk_level(
                            port,
                            &category,
                            &binding_type,
                            &process_name,
                            service_name.is_some(),
                        );

                        // Determine kill safety
                        let kill_safety = Self::assess_kill_safety(
                            &process_path,
                            &binding_type,
                            &category,
                            &state,
                            &process_name,
                            port,
                        );

                        // Generate user recommendation
                        let user_recommendation = Self::generate_recommendation(
                            &kill_safety,
                            &process_name,
                            &service_name,
                            &binding_type,
                        );

                        ports.push(PortInfo {
                            port,
                            protocol: "TCP".to_string(),
                            local_address: local_addr,
                            state: state.to_string(),
                            process_id: pid,
                            process_name,
                            process_path,
                            category,
                            binding_type,
                            risk_level,
                            service_name,
                            kill_safety,
                            user_recommendation,
                        });
                    }
                } else {
                    self.errors.push(format!("Failed to get TCP table: error code {}", result));
                }
        }

        ports
    }

    #[cfg(target_os = "windows")]
    fn get_udp_listening_ports(&mut self) -> Vec<PortInfo> {
        use windows::Win32::NetworkManagement::IpHelper::*;
        use windows::Win32::Networking::WinSock::*;
        use windows::Win32::Foundation::NO_ERROR;

        let mut ports = Vec::new();

        unsafe {
            // First call to get required size
            let mut size: u32 = 0;
            let _ = GetExtendedUdpTable(
                None,
                &mut size,
                false,
                AF_INET.0 as u32,
                UDP_TABLE_OWNER_PID,
                0,
            );

            if size == 0 {
                self.errors.push("Failed to get UDP table size".to_string());
                return ports;
            }

            // Allocate buffer
            let mut buffer = vec![0u8; size as usize];

            // Get the actual table
            let result = GetExtendedUdpTable(
                Some(buffer.as_mut_ptr() as *mut _),
                &mut size,
                false,
                AF_INET.0 as u32,
                UDP_TABLE_OWNER_PID,
                0,
            );

            if result == NO_ERROR.0 {
                    let table = &*(buffer.as_ptr() as *const MIB_UDPTABLE_OWNER_PID);
                    let entries = std::slice::from_raw_parts(
                        table.table.as_ptr(),
                        table.dwNumEntries as usize,
                    );

                    for entry in entries {
                        // Convert port from network byte order
                        // Windows stores port in network byte order - need to swap bytes
                        let port = ((entry.dwLocalPort & 0xFF00) >> 8 | (entry.dwLocalPort & 0x00FF) << 8) as u16;

                        // Convert IP address
                        let ip_bytes = entry.dwLocalAddr.to_ne_bytes();
                        let local_addr = format!(
                            "{}.{}.{}.{}",
                            ip_bytes[0], ip_bytes[1], ip_bytes[2], ip_bytes[3]
                        );

                        let pid = entry.dwOwningPid;
                        let (process_name, process_path) = self.get_process_info(pid);

                        // Get port category
                        let category = Self::get_port_category(port);

                        // Get binding type
                        let binding_type = if local_addr == "127.0.0.1" || local_addr == "::1" {
                            BindingType::Loopback
                        } else {
                            BindingType::Public
                        };

                        // Get service name
                        let service_name = Self::get_service_name(port);

                        // Calculate risk level
                        let risk_level = Self::calculate_risk_level(
                            port,
                            &category,
                            &binding_type,
                            &process_name,
                            service_name.is_some(),
                        );

                        let state = "BOUND".to_string();

                        // Determine kill safety
                        let kill_safety = Self::assess_kill_safety(
                            &process_path,
                            &binding_type,
                            &category,
                            &state,
                            &process_name,
                            port,
                        );

                        // Generate user recommendation
                        let user_recommendation = Self::generate_recommendation(
                            &kill_safety,
                            &process_name,
                            &service_name,
                            &binding_type,
                        );

                        ports.push(PortInfo {
                            port,
                            protocol: "UDP".to_string(),
                            local_address: local_addr,
                            state,
                            process_id: pid,
                            process_name,
                            process_path,
                            category,
                            binding_type,
                            risk_level,
                            service_name,
                            kill_safety,
                            user_recommendation,
                        });
                    }
                } else {
                    self.errors.push(format!("Failed to get UDP table: error code {}", result));
                }
        }

        ports
    }

    #[cfg(target_os = "windows")]
    fn get_process_info(&mut self, pid: u32) -> (String, String) {
        use windows::Win32::Foundation::*;
        use windows::Win32::System::Threading::*;
        use windows::core::PWSTR;

        if pid == 0 {
            return ("System".to_string(), "System".to_string());
        }

        unsafe {
            match OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                Ok(handle) => {
                    let mut buffer = vec![0u16; 260]; // MAX_PATH
                    let mut size = buffer.len() as u32;

                    match QueryFullProcessImageNameW(
                        handle,
                        PROCESS_NAME_FORMAT(0),
                        PWSTR(buffer.as_mut_ptr()),
                        &mut size,
                    ) {
                        Ok(_) => {
                            let _ = CloseHandle(handle);
                            let path = String::from_utf16_lossy(&buffer[..size as usize]);

                            // Extract filename from full path
                            let name = if let Some(n) = path.split('\\').last() {
                                n.to_string()
                            } else {
                                path.clone()
                            };

                            (name, path)
                        }
                        Err(_) => {
                            let _ = CloseHandle(handle);
                            ("Unknown".to_string(), "Unknown".to_string())
                        }
                    }
                }
                Err(_) => ("Unknown".to_string(), "Unknown".to_string()),
            }
        }
    }

    fn get_port_category(port: u16) -> PortCategory {
        match port {
            0..=1023 => PortCategory::System,
            1024..=49151 => PortCategory::User,
            _ => PortCategory::Ephemeral,
        }
    }

    fn calculate_risk_level(
        port: u16,
        category: &PortCategory,
        binding_type: &BindingType,
        process_name: &str,
        has_known_service: bool,
    ) -> RiskLevel {
        // Decision tree from PLAN.md

        // 1. Loopback binding = always safe
        if *binding_type == BindingType::Loopback {
            return RiskLevel::Safe;
        }

        // 2. System ports (0-1023)
        if *category == PortCategory::System {
            if has_known_service {
                return RiskLevel::Normal;
            } else {
                // Unknown system port on public = HIGH RISK
                return RiskLevel::High;
            }
        }

        // 3. Ephemeral ports (49152-65535) - NEVER risky by default
        if *category == PortCategory::Ephemeral {
            return RiskLevel::Normal;
        }

        // 4. User ports (1024-49151)
        if Self::is_known_dev_port(port) {
            return RiskLevel::Medium;
        } else if process_name == "Unknown" {
            return RiskLevel::High;
        } else {
            return RiskLevel::Normal;
        }
    }

    fn is_known_dev_port(port: u16) -> bool {
        matches!(
            port,
            3000..=3010 |   // Dev servers (React, Vite, Node, etc.)
            5000..=5010 |   // Flask, ASP.NET, etc.
            8000..=8100 |   // Django, alternative HTTP
            3306 |          // MySQL
            5432 |          // PostgreSQL
            27017 |         // MongoDB
            6379 |          // Redis
            9200 |          // Elasticsearch
            1433 |          // SQL Server
            5984 |          // CouchDB
            7474            // Neo4j
        )
    }

    fn get_service_name(port: u16) -> Option<String> {
        match port {
            // Web services
            80 => Some("HTTP".to_string()),
            443 => Some("HTTPS".to_string()),
            8080 => Some("HTTP Alt".to_string()),
            8443 => Some("HTTPS Alt".to_string()),

            // File transfer
            20 | 21 => Some("FTP".to_string()),
            22 => Some("SSH".to_string()),
            23 => Some("Telnet".to_string()),

            // Mail services
            25 => Some("SMTP".to_string()),
            110 => Some("POP3".to_string()),
            143 => Some("IMAP".to_string()),
            587 => Some("SMTP (TLS)".to_string()),
            993 => Some("IMAP (SSL)".to_string()),
            995 => Some("POP3 (SSL)".to_string()),

            // DNS
            53 => Some("DNS".to_string()),

            // Directory services
            389 => Some("LDAP".to_string()),
            636 => Some("LDAPS".to_string()),

            // Remote desktop
            3389 => Some("RDP".to_string()),
            5900 => Some("VNC".to_string()),

            // Databases
            3306 => Some("MySQL".to_string()),
            5432 => Some("PostgreSQL".to_string()),
            27017 => Some("MongoDB".to_string()),
            6379 => Some("Redis".to_string()),
            1433 => Some("SQL Server".to_string()),
            1521 => Some("Oracle".to_string()),
            5984 => Some("CouchDB".to_string()),
            7474 => Some("Neo4j".to_string()),
            9200 => Some("Elasticsearch".to_string()),

            // Windows services
            135 => Some("RPC".to_string()),
            137 => Some("NetBIOS".to_string()),
            138 => Some("NetBIOS".to_string()),
            139 => Some("NetBIOS".to_string()),
            445 => Some("SMB".to_string()),

            // Development
            3000 => Some("Node/React Dev".to_string()),
            5000 => Some("Flask".to_string()),
            5173 => Some("Vite".to_string()),
            8000 => Some("Django".to_string()),

            // Other common
            123 => Some("NTP".to_string()),
            161 => Some("SNMP".to_string()),
            162 => Some("SNMP Trap".to_string()),
            514 => Some("Syslog".to_string()),

            _ => None,
        }
    }

    /// Assess kill safety based on PLAN.md decision tree
    fn assess_kill_safety(
        process_path: &str,
        binding_type: &BindingType,
        category: &PortCategory,
        state: &str,
        process_name: &str,
        port: u16,
    ) -> KillSafety {
        // Step 1: Is it a SYSTEM binary? (PLAN.md Rule #1)
        if Self::is_system_binary(process_path) {
            return KillSafety::NeverKill;
        }

        // Step 2: Is it an ephemeral port that's not listening?
        if *category == PortCategory::Ephemeral && state != "LISTENING" {
            return KillSafety::DoNotKill; // Browser/temp connections
        }

        // Step 3: Known critical services that should never be killed
        if Self::is_critical_service(port, process_name) {
            return KillSafety::NeverKill;
        }

        // Step 4: Database or Docker = Investigate first
        if Self::is_infrastructure_service(port, process_name) {
            return KillSafety::InvestigateFirst;
        }

        // Step 5: Localhost only = Safe to kill (user recognizes it)
        if *binding_type == BindingType::Loopback {
            // Exception: Don't kill WFM-Worker itself
            if process_name.contains("WFM-Worker") {
                return KillSafety::NeverKill;
            }
            return KillSafety::SafeToKill;
        }

        // Step 6: Public binding + known dev server = Investigate
        if Self::is_known_dev_port(port) && *binding_type == BindingType::Public {
            return KillSafety::InvestigateFirst;
        }

        // Step 7: Unknown public listener = Investigate
        if *binding_type == BindingType::Public && state == "LISTENING" {
            return KillSafety::InvestigateFirst;
        }

        // Default: Safe for localhost, investigate for public
        if *binding_type == BindingType::Loopback {
            KillSafety::SafeToKill
        } else {
            KillSafety::InvestigateFirst
        }
    }

    /// Check if process is a system binary (PLAN.md decision tree)
    fn is_system_binary(path: &str) -> bool {
        let path_lower = path.to_lowercase();

        // Windows system paths
        if path_lower.contains("c:\\windows\\system32") ||
           path_lower.contains("c:\\windows\\syswow64") ||
           path_lower.contains("\\windows\\") && path_lower.contains("system") {
            return true;
        }

        // Unix/Linux system paths
        if path.starts_with("/usr/bin") ||
           path.starts_with("/usr/sbin") ||
           path.starts_with("/bin") ||
           path.starts_with("/sbin") ||
           path.starts_with("/System/Library") {
            return true;
        }

        false
    }

    /// Check if it's a critical Windows service
    fn is_critical_service(port: u16, process_name: &str) -> bool {
        let name_lower = process_name.to_lowercase();

        // Critical Windows services
        if name_lower.contains("svchost") ||
           name_lower.contains("lsass") ||
           name_lower.contains("csrss") ||
           name_lower.contains("winlogon") ||
           name_lower.contains("services.exe") ||
           name_lower == "system" {
            return true;
        }

        // Critical ports
        matches!(
            port,
            135 | 137 | 138 | 139 | 445 | // Windows networking
            53 | 67 | 68 | // DNS/DHCP
            389 | 636 | 3268 | 3269 // Active Directory
        )
    }

    /// Check if it's infrastructure (DB, Docker, etc.) - PLAN.md "Investigate First"
    fn is_infrastructure_service(port: u16, process_name: &str) -> bool {
        let name_lower = process_name.to_lowercase();

        // Docker, VM, containerization
        if name_lower.contains("docker") ||
           name_lower.contains("podman") ||
           name_lower.contains("virtualbox") ||
           name_lower.contains("vmware") {
            return true;
        }

        // Databases
        if name_lower.contains("mysql") ||
           name_lower.contains("postgres") ||
           name_lower.contains("mongo") ||
           name_lower.contains("redis") ||
           name_lower.contains("sql") {
            return true;
        }

        // Database ports
        matches!(
            port,
            3306 | 5432 | 27017 | 6379 | 1433 | 1521 | 5984 | 7474 | 9200
        )
    }

    /// Generate user-friendly recommendation (PLAN.md UX gold)
    fn generate_recommendation(
        kill_safety: &KillSafety,
        process_name: &str,
        service_name: &Option<String>,
        binding_type: &BindingType,
    ) -> String {
        match kill_safety {
            KillSafety::NeverKill => {
                if service_name.is_some() {
                    format!("SYSTEM CRITICAL - Never stop {}. Required for system operation.", process_name)
                } else {
                    format!("SYSTEM CRITICAL - Never stop {}. This is a Windows system process.", process_name)
                }
            }
            KillSafety::DoNotKill => {
                format!("Active connection from {}. Will close automatically when no longer needed.", process_name)
            }
            KillSafety::InvestigateFirst => {
                if let Some(service) = service_name {
                    format!("This is {} running on {}. Stopping it may affect dependent applications. Investigate impact first.", service, process_name)
                } else {
                    format!("This is a public-facing service ({}). Verify it's not needed before stopping.", process_name)
                }
            }
            KillSafety::SafeToKill => {
                if *binding_type == BindingType::Loopback {
                    if let Some(service) = service_name {
                        format!("Local development server ({}) running on {}. Safe to stop if you recognize it.", service, process_name)
                    } else {
                        format!("Local application ({}). Safe to stop if you recognize it.", process_name)
                    }
                } else {
                    format!("User application ({}). Verify it's yours before stopping.", process_name)
                }
            }
        }
    }

    /// Safely terminate a process by PID with safety validation
    #[cfg(target_os = "windows")]
    pub fn safe_kill_process(pid: u32) -> Result<String, Box<dyn Error>> {
        use windows::Win32::Foundation::*;
        use windows::Win32::System::Threading::*;
        use windows::core::PWSTR;

        if pid == 0 {
            return Err("Cannot kill system process (PID 0)".into());
        }

        // Get process info first
        let (process_name, process_path) = unsafe {
            match OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                Ok(handle) => {
                    let mut buffer = vec![0u16; 260];
                    let mut size = buffer.len() as u32;

                    match QueryFullProcessImageNameW(
                        handle,
                        PROCESS_NAME_FORMAT(0),
                        PWSTR(buffer.as_mut_ptr()),
                        &mut size,
                    ) {
                        Ok(_) => {
                            let _ = CloseHandle(handle);
                            let path = String::from_utf16_lossy(&buffer[..size as usize]);
                            let name = path.split('\\').last().unwrap_or("Unknown").to_string();
                            (name, path)
                        }
                        Err(_) => {
                            let _ = CloseHandle(handle);
                            return Err("Cannot query process information".into());
                        }
                    }
                }
                Err(_) => return Err("Cannot access process. The process may require administrator privileges to terminate, may have already exited, or is protected by Windows.".into()),
            }
        };

        // CRITICAL SAFETY CHECK: Never kill system binaries
        if Self::is_system_binary(&process_path) {
            return Err(format!(
                "BLOCKED: {} is a system process. Cannot terminate system binaries.",
                process_name
            ).into());
        }

        // CRITICAL SAFETY CHECK: Never kill critical services
        if Self::is_critical_service(0, &process_name) {
            return Err(format!(
                "BLOCKED: {} is a critical Windows service. Cannot terminate.",
                process_name
            ).into());
        }

        // SAFETY CHECK: Don't kill WFM-Worker itself
        if process_name.contains("WFM-Worker") {
            return Err("BLOCKED: Cannot terminate WFM-Worker itself.".into());
        }

        // Proceed with termination
        unsafe {
            match OpenProcess(PROCESS_TERMINATE, false, pid) {
                Ok(handle) => {
                    match TerminateProcess(handle, 1) {
                        Ok(_) => {
                            let _ = CloseHandle(handle);
                            Ok(format!("Successfully terminated {} (PID {})", process_name, pid))
                        }
                        Err(e) => {
                            let _ = CloseHandle(handle);
                            Err(format!("Failed to terminate process: {:?}", e).into())
                        }
                    }
                }
                Err(e) => Err(format!("Cannot open process for termination: {:?}", e).into()),
            }
        }
    }
}
