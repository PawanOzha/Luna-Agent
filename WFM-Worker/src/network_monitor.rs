use serde::{Deserialize, Serialize};
use std::error::Error;

// ============================================================================
// DATA STRUCTURES
// ============================================================================

/// Complete network monitoring report
#[derive(Debug, Serialize, Deserialize)]
pub struct NetworkStatusReport {
    pub timestamp: String,
    pub network_interfaces: Vec<NetworkInterface>,
    pub wifi_networks: Vec<WiFiNetwork>,
    pub bluetooth_devices: Vec<BluetoothDevice>,
    pub admin_required: bool,
    pub errors: Vec<String>,
}

/// Network interface information
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NetworkInterface {
    pub name: String,
    pub friendly_name: String,
    pub interface_type: String,
    pub status: String,
    pub ipv4_addresses: Vec<String>,
    pub ipv6_addresses: Vec<String>,
    pub mac_address: String,
    pub mtu: u32,
    pub speed_mbps: u64,
    pub bytes_sent: u64,
    pub bytes_received: u64,
    pub is_connected: bool,
}

/// WiFi network profile
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WiFiNetwork {
    pub ssid: String,
    pub password: Option<String>,
    pub auth_type: String,
    pub encryption_type: String,
    pub connection_mode: String,
    pub is_current: bool,
    pub signal_quality: Option<u32>,
}

/// Bluetooth device information
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BluetoothDevice {
    pub name: String,
    pub address: String,
    pub device_type: String,
    pub is_connected: bool,
    pub is_paired: bool,
    pub signal_strength: Option<i32>,
    pub battery_level: Option<u8>,
    pub last_seen: String,
    pub is_authenticated: bool,
}

/// Main network monitor struct
pub struct NetworkMonitor {
    errors: Vec<String>,
    is_admin: bool,
}

// ============================================================================
// IMPLEMENTATION
// ============================================================================

impl NetworkMonitor {
    /// Create a new network monitor instance
    pub fn new() -> Result<Self, Box<dyn Error>> {
        let is_admin = Self::is_running_as_admin();

        Ok(NetworkMonitor {
            errors: Vec::new(),
            is_admin,
        })
    }

    /// Build complete network status report
    pub fn build_status_report(&mut self) -> Result<NetworkStatusReport, Box<dyn Error>> {
        #[cfg(target_os = "windows")]
        {
            let network_interfaces = self.get_network_interfaces();
            let wifi_networks = self.get_wifi_networks();
            let bluetooth_devices = self.get_bluetooth_devices();

            // Check if admin was required but not available
            let admin_required = !self.is_admin && wifi_networks.iter().any(|n| n.password.is_none());

            Ok(NetworkStatusReport {
                timestamp: chrono::Utc::now().to_rfc3339(),
                network_interfaces,
                wifi_networks,
                bluetooth_devices,
                admin_required,
                errors: self.errors.clone(),
            })
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("Network monitoring is only supported on Windows".into())
        }
    }

    /// Check if running as administrator
    #[cfg(target_os = "windows")]
    fn is_running_as_admin() -> bool {
        use windows::Win32::Security::{TOKEN_ELEVATION, TOKEN_QUERY, GetTokenInformation, TokenElevation};
        use windows::Win32::Foundation::{HANDLE, CloseHandle};
        use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

        unsafe {
            let mut token: HANDLE = HANDLE(std::ptr::null_mut());
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_ok() {
                let mut elevation = TOKEN_ELEVATION::default();
                let mut size: u32 = std::mem::size_of::<TOKEN_ELEVATION>() as u32;

                if GetTokenInformation(
                    token,
                    TokenElevation,
                    Some(&mut elevation as *mut _ as *mut _),
                    size,
                    &mut size
                ).is_ok() {
                    let _ = CloseHandle(token);
                    return elevation.TokenIsElevated != 0;
                }
                let _ = CloseHandle(token);
            }
            false
        }
    }

    #[cfg(not(target_os = "windows"))]
    fn is_running_as_admin() -> bool {
        false
    }

    /// Get network interfaces information
    #[cfg(target_os = "windows")]
    fn get_network_interfaces(&mut self) -> Vec<NetworkInterface> {
        use windows::Win32::NetworkManagement::IpHelper::*;
        use windows::Win32::NetworkManagement::Ndis::*;
        use windows::Win32::Networking::WinSock::*;

        let mut interfaces = Vec::new();

        unsafe {
            // Get adapters addresses
            let family = AF_UNSPEC.0 as u32;
            let flags = GAA_FLAG_INCLUDE_PREFIX;

            // First call to get buffer size
            let mut buffer_size: u32 = 15000;
            let mut buffer = vec![0u8; buffer_size as usize];

            let result = GetAdaptersAddresses(
                family,
                flags,
                None,
                Some(buffer.as_mut_ptr() as *mut _),
                &mut buffer_size,
            );

            if result != 0 {
                self.errors.push(format!("Failed to get network adapters: error code {}", result));
                return interfaces;
            }

            // Parse adapter list
            let mut current = buffer.as_ptr() as *const IP_ADAPTER_ADDRESSES_LH;

            while !current.is_null() {
                let adapter = &*current;

                // Get adapter name
                let name = if !adapter.AdapterName.is_null() {
                    std::ffi::CStr::from_ptr(adapter.AdapterName.0 as *const i8)
                        .to_string_lossy()
                        .to_string()
                } else {
                    "Unknown".to_string()
                };

                // Get friendly name
                let friendly_name = if !adapter.FriendlyName.is_null() {
                    // Safely count null-terminated wide string length
                    let mut len = 0;
                    while len < 256 && *adapter.FriendlyName.0.offset(len as isize) != 0 {
                        len += 1;
                    }
                    let wide_str = std::slice::from_raw_parts(
                        adapter.FriendlyName.0,
                        len,
                    );
                    String::from_utf16_lossy(wide_str)
                } else {
                    name.clone()
                };

                // Map interface type
                let interface_type = match adapter.IfType {
                    IF_TYPE_ETHERNET_CSMACD => "LAN",
                    IF_TYPE_IEEE80211 => "WLAN",
                    IF_TYPE_SOFTWARE_LOOPBACK => "Loopback",
                    IF_TYPE_PPP => "PPP",
                    IF_TYPE_TUNNEL => "Tunnel",
                    _ => "Other",
                }.to_string();

                // Map operational status
                let status = match adapter.OperStatus {
                    IfOperStatusUp => "Up",
                    IfOperStatusDown => "Down",
                    IfOperStatusTesting => "Testing",
                    IfOperStatusUnknown => "Unknown",
                    IfOperStatusDormant => "Dormant",
                    IfOperStatusNotPresent => "NotPresent",
                    IfOperStatusLowerLayerDown => "LowerLayerDown",
                    _ => "Unknown",
                }.to_string();

                let is_connected = adapter.OperStatus == IfOperStatusUp;

                // Get MAC address
                let mac_address = if adapter.PhysicalAddressLength > 0 {
                    let mac_bytes = &adapter.PhysicalAddress[..adapter.PhysicalAddressLength as usize];
                    mac_bytes.iter()
                        .map(|b| format!("{:02X}", b))
                        .collect::<Vec<_>>()
                        .join("-")
                } else {
                    "N/A".to_string()
                };

                // Get IP addresses
                let mut ipv4_addresses = Vec::new();
                let mut ipv6_addresses = Vec::new();

                let mut unicast = adapter.FirstUnicastAddress;
                while !unicast.is_null() {
                    let addr = &*unicast;

                    if !addr.Address.lpSockaddr.is_null() {
                        let sockaddr = &*addr.Address.lpSockaddr;

                        match sockaddr.sa_family {
                            AF_INET => {
                                let sockaddr_in = &*(addr.Address.lpSockaddr as *const SOCKADDR_IN);
                                let ip_bytes = sockaddr_in.sin_addr.S_un.S_un_b;
                                ipv4_addresses.push(format!("{}.{}.{}.{}",
                                    ip_bytes.s_b1, ip_bytes.s_b2, ip_bytes.s_b3, ip_bytes.s_b4));
                            }
                            AF_INET6 => {
                                let sockaddr_in6 = &*(addr.Address.lpSockaddr as *const SOCKADDR_IN6);
                                let ip_bytes = sockaddr_in6.sin6_addr.u.Byte;
                                let ip_str = format!("{:02x}{:02x}:{:02x}{:02x}:{:02x}{:02x}:{:02x}{:02x}:{:02x}{:02x}:{:02x}{:02x}:{:02x}{:02x}:{:02x}{:02x}",
                                    ip_bytes[0], ip_bytes[1], ip_bytes[2], ip_bytes[3],
                                    ip_bytes[4], ip_bytes[5], ip_bytes[6], ip_bytes[7],
                                    ip_bytes[8], ip_bytes[9], ip_bytes[10], ip_bytes[11],
                                    ip_bytes[12], ip_bytes[13], ip_bytes[14], ip_bytes[15]);
                                ipv6_addresses.push(ip_str);
                            }
                            _ => {}
                        }
                    }

                    unicast = (*unicast).Next;
                }

                // Get statistics using GetIfTable2
                let (bytes_sent, bytes_received, speed_mbps) = self.get_interface_stats(adapter.Anonymous1.Anonymous.IfIndex);

                interfaces.push(NetworkInterface {
                    name,
                    friendly_name,
                    interface_type,
                    status,
                    ipv4_addresses,
                    ipv6_addresses,
                    mac_address,
                    mtu: adapter.Mtu,
                    speed_mbps,
                    bytes_sent,
                    bytes_received,
                    is_connected,
                });

                current = adapter.Next;
            }
        }

        interfaces
    }

    #[cfg(not(target_os = "windows"))]
    fn get_network_interfaces(&mut self) -> Vec<NetworkInterface> {
        Vec::new()
    }

    /// Get interface statistics
    #[cfg(target_os = "windows")]
    fn get_interface_stats(&mut self, if_index: u32) -> (u64, u64, u64) {
        use windows::Win32::NetworkManagement::IpHelper::*;

        unsafe {
            let mut table: *mut MIB_IF_TABLE2 = std::ptr::null_mut();

            if GetIfTable2(&mut table).is_ok() && !table.is_null() {
                let table_ref = &*table;

                // Use pointer arithmetic instead of array indexing for flexible array member
                let table_ptr = &table_ref.Table[0] as *const MIB_IF_ROW2;

                for i in 0..table_ref.NumEntries {
                    let row = &*table_ptr.offset(i as isize);

                    if row.InterfaceIndex == if_index {
                        let bytes_sent = row.OutOctets;
                        let bytes_received = row.InOctets;
                        let speed_mbps = row.TransmitLinkSpeed / 1_000_000;

                        FreeMibTable(table as *const _);
                        return (bytes_sent, bytes_received, speed_mbps);
                    }
                }

                FreeMibTable(table as *const _);
            }
        }

        (0, 0, 0)
    }

    /// Get WiFi networks using netsh
    #[cfg(target_os = "windows")]
    fn get_wifi_networks(&mut self) -> Vec<WiFiNetwork> {
        use std::process::Command;
        use regex::Regex;

        let mut networks = Vec::new();

        // Get list of WiFi profiles
        let profiles_output = match Command::new("netsh")
            .args(&["wlan", "show", "profiles"])
            .output()
        {
            Ok(output) => String::from_utf8_lossy(&output.stdout).to_string(),
            Err(e) => {
                self.errors.push(format!("Failed to execute netsh command: {}", e));
                return networks;
            }
        };

        // Check if WiFi is available
        if profiles_output.contains("AutoConfig") && profiles_output.contains("not running") {
            self.errors.push("WiFi AutoConfig service is not running".to_string());
            return networks;
        }

        if profiles_output.contains("no wireless") || profiles_output.contains("There is no wireless interface") {
            self.errors.push("No WiFi adapter found".to_string());
            return networks;
        }

        // Parse profile names
        let profile_regex = Regex::new(r"All User Profile\s*:\s*(.+)").unwrap();
        let profile_names: Vec<String> = profile_regex
            .captures_iter(&profiles_output)
            .filter_map(|cap| cap.get(1).map(|m| m.as_str().trim().to_string()))
            .collect();

        // Get current connection
        let current_ssid = self.get_current_wifi_ssid();
        let signal_quality = self.get_current_wifi_signal();

        // Get details for each profile (limit to 10 for performance)
        let profile_count = profile_names.len();
        for (idx, ssid) in profile_names.iter().enumerate() {
            // Limit to first 10 profiles to prevent timeout
            if idx >= 10 {
                self.errors.push(format!("Showing first 10 of {} WiFi profiles (limited for performance)", profile_count));
                break;
            }

            match self.get_wifi_profile_details(&ssid, &current_ssid, signal_quality) {
                Ok(network) => networks.push(network),
                Err(e) => {
                    self.errors.push(format!("Failed to get details for '{}': {}", ssid, e));
                }
            }
        }

        networks
    }

    #[cfg(not(target_os = "windows"))]
    fn get_wifi_networks(&mut self) -> Vec<WiFiNetwork> {
        Vec::new()
    }

    /// Get current WiFi SSID
    #[cfg(target_os = "windows")]
    fn get_current_wifi_ssid(&mut self) -> Option<String> {
        use std::process::Command;
        use regex::Regex;

        let output = Command::new("netsh")
            .args(&["wlan", "show", "interfaces"])
            .output()
            .ok()?;

        let output_str = String::from_utf8_lossy(&output.stdout);
        let ssid_regex = Regex::new(r"SSID\s*:\s*(.+)").unwrap();

        ssid_regex
            .captures(&output_str)
            .and_then(|cap| cap.get(1).map(|m| m.as_str().trim().to_string()))
    }

    /// Get current WiFi signal quality
    #[cfg(target_os = "windows")]
    fn get_current_wifi_signal(&mut self) -> Option<u32> {
        use std::process::Command;
        use regex::Regex;

        let output = Command::new("netsh")
            .args(&["wlan", "show", "interfaces"])
            .output()
            .ok()?;

        let output_str = String::from_utf8_lossy(&output.stdout);
        let signal_regex = Regex::new(r"Signal\s*:\s*(\d+)%").unwrap();

        signal_regex
            .captures(&output_str)
            .and_then(|cap| cap.get(1))
            .and_then(|m| m.as_str().parse::<u32>().ok())
    }

    /// Get WiFi profile details
    #[cfg(target_os = "windows")]
    fn get_wifi_profile_details(
        &mut self,
        ssid: &str,
        current_ssid: &Option<String>,
        signal_quality: Option<u32>,
    ) -> Result<WiFiNetwork, Box<dyn Error>> {
        use std::process::Command;
        use regex::Regex;

        let output = Command::new("netsh")
            .args(&["wlan", "show", "profile", &format!("name={}", ssid), "key=clear"])
            .output()?;

        let output_str = String::from_utf8_lossy(&output.stdout);

        // Parse authentication type
        let auth_regex = Regex::new(r"Authentication\s*:\s*(.+)").unwrap();
        let auth_type = auth_regex
            .captures(&output_str)
            .and_then(|cap| cap.get(1).map(|m| m.as_str().trim().to_string()))
            .unwrap_or_else(|| "Unknown".to_string());

        // Parse encryption type
        let cipher_regex = Regex::new(r"Cipher\s*:\s*(.+)").unwrap();
        let encryption_type = cipher_regex
            .captures(&output_str)
            .and_then(|cap| cap.get(1).map(|m| m.as_str().trim().to_string()))
            .unwrap_or_else(|| "Unknown".to_string());

        // Parse connection mode
        let mode_regex = Regex::new(r"Connection mode\s*:\s*(.+)").unwrap();
        let connection_mode = mode_regex
            .captures(&output_str)
            .and_then(|cap| cap.get(1).map(|m| m.as_str().trim().to_string()))
            .unwrap_or_else(|| "Auto".to_string());

        // Parse password (may require admin)
        let password_regex = Regex::new(r"Key Content\s*:\s*(.+)").unwrap();
        let password = password_regex
            .captures(&output_str)
            .and_then(|cap| cap.get(1).map(|m| m.as_str().trim().to_string()));

        // Check if this is the current network
        let is_current = current_ssid.as_ref().map_or(false, |current| current == ssid);

        Ok(WiFiNetwork {
            ssid: ssid.to_string(),
            password,
            auth_type,
            encryption_type,
            connection_mode,
            is_current,
            signal_quality: if is_current { signal_quality } else { None },
        })
    }

    /// Get Bluetooth devices
    #[cfg(target_os = "windows")]
    fn get_bluetooth_devices(&mut self) -> Vec<BluetoothDevice> {
        use windows::Win32::Devices::Bluetooth::*;
        use windows::Win32::System::Com::*;
        use windows::Win32::Foundation::*;

        let mut devices = Vec::new();

        unsafe {
            // Initialize COM
            if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
                self.errors.push("Failed to initialize COM for Bluetooth".to_string());
                return devices;
            }

            // Set up search parameters
            let mut search_params = BLUETOOTH_DEVICE_SEARCH_PARAMS {
                dwSize: std::mem::size_of::<BLUETOOTH_DEVICE_SEARCH_PARAMS>() as u32,
                fReturnAuthenticated: TRUE,
                fReturnRemembered: TRUE,
                fReturnConnected: TRUE,
                fReturnUnknown: FALSE,
                fIssueInquiry: FALSE,
                cTimeoutMultiplier: 1,
                hRadio: HANDLE(std::ptr::null_mut()),
            };

            let mut device_info = BLUETOOTH_DEVICE_INFO {
                dwSize: std::mem::size_of::<BLUETOOTH_DEVICE_INFO>() as u32,
                ..Default::default()
            };

            // Find first device
            let find_handle = match BluetoothFindFirstDevice(&search_params, &mut device_info) {
                Ok(handle) => handle,
                Err(_) => {
                    // No devices or Bluetooth not available
                    let error = std::io::Error::last_os_error();
                    if error.raw_os_error() != Some(259) { // ERROR_NO_MORE_ITEMS
                        self.errors.push(format!("Bluetooth enumeration failed: {}", error));
                    }
                    CoUninitialize();
                    return devices;
                }
            };

            // Process first device
            if let Some(device) = self.parse_bluetooth_device(&device_info) {
                devices.push(device);
            }

            // Find remaining devices
            loop {
                device_info = BLUETOOTH_DEVICE_INFO {
                    dwSize: std::mem::size_of::<BLUETOOTH_DEVICE_INFO>() as u32,
                    ..Default::default()
                };

                if BluetoothFindNextDevice(find_handle, &mut device_info).is_err() {
                    break;
                }

                if let Some(device) = self.parse_bluetooth_device(&device_info) {
                    devices.push(device);
                }
            }

            let _ = BluetoothFindDeviceClose(find_handle);
            CoUninitialize();
        }

        if devices.is_empty() && self.errors.is_empty() {
            self.errors.push("No Bluetooth devices found (or Bluetooth is disabled)".to_string());
        }

        devices
    }

    #[cfg(not(target_os = "windows"))]
    fn get_bluetooth_devices(&mut self) -> Vec<BluetoothDevice> {
        Vec::new()
    }

    /// Parse Bluetooth device info
    #[cfg(target_os = "windows")]
    fn parse_bluetooth_device(&self, device_info: &windows::Win32::Devices::Bluetooth::BLUETOOTH_DEVICE_INFO) -> Option<BluetoothDevice> {
        use windows::Win32::Foundation::SYSTEMTIME;

        unsafe {
            // Get device name
            let name_bytes: Vec<u16> = device_info.szName
                .iter()
                .take_while(|&&c| c != 0)
                .copied()
                .collect();

            let name = if !name_bytes.is_empty() {
                String::from_utf16_lossy(&name_bytes)
            } else {
                "Unknown Device".to_string()
            };

            // Get MAC address
            let addr = device_info.Address.Anonymous.rgBytes;
            let address = format!(
                "{:02X}:{:02X}:{:02X}:{:02X}:{:02X}:{:02X}",
                addr[5], addr[4], addr[3], addr[2], addr[1], addr[0]
            );

            // Classify device type from class of device
            let device_type = Self::classify_bluetooth_device(device_info.ulClassofDevice);

            // Connection status
            let is_connected = device_info.fConnected.as_bool();
            let is_paired = device_info.fRemembered.as_bool();
            let is_authenticated = device_info.fAuthenticated.as_bool();

            // Signal strength (RSSI) - only available for connected devices
            // Note: Windows API doesn't easily expose RSSI, set to None
            let signal_strength = None;

            // Battery level - not available through this API
            let battery_level = None;

            // Last seen time
            let last_seen = Self::systemtime_to_rfc3339(&device_info.stLastSeen);

            Some(BluetoothDevice {
                name,
                address,
                device_type,
                is_connected,
                is_paired,
                signal_strength,
                battery_level,
                last_seen,
                is_authenticated,
            })
        }
    }

    /// Classify Bluetooth device from class of device
    fn classify_bluetooth_device(class_of_device: u32) -> String {
        // Major device class is bits 8-12
        let major_class = (class_of_device >> 8) & 0x1F;

        match major_class {
            0x01 => "Computer",
            0x02 => "Phone",
            0x03 => "LAN/Network",
            0x04 => "Audio", // Headphones, speakers, headsets
            0x05 => "Peripheral", // Mouse, keyboard
            0x06 => "Imaging", // Printer, scanner
            0x07 => "Wearable",
            0x08 => "Toy",
            0x09 => "Health",
            _ => "Unknown",
        }.to_string()
    }

    /// Convert SYSTEMTIME to RFC3339 string
    #[cfg(target_os = "windows")]
    fn systemtime_to_rfc3339(st: &windows::Win32::Foundation::SYSTEMTIME) -> String {
        use chrono::{DateTime, Utc, TimeZone};

        // Convert SYSTEMTIME to chrono DateTime
        let dt = Utc.with_ymd_and_hms(
            st.wYear as i32,
            st.wMonth as u32,
            st.wDay as u32,
            st.wHour as u32,
            st.wMinute as u32,
            st.wSecond as u32,
        );

        match dt.single() {
            Some(dt) => dt.to_rfc3339(),
            None => Utc::now().to_rfc3339(),
        }
    }
}
