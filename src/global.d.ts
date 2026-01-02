declare global {
  interface Window {
    ipcRenderer: {
      windowControls: {
        minimize: () => void
        maximize: () => void
        close: () => void
        isMaximized: () => Promise<boolean>
      }
      battery: {
        getPercentage: () => Promise<{ success: boolean; percentage: number | null; error?: string }>
        getInfo: () => Promise<{ success: boolean; data: any; error?: string }>
      }
      mic: {
        getStatus: () => Promise<{
          success: boolean;
          data: MicStatusReport | null;
          error?: string
        }>
      }
      audioOutput: {
        getStatus: () => Promise<{
          success: boolean;
          data: AudioOutputReport | null;
          error?: string
        }>
      }
      process: {
        getStatus: () => Promise<{
          success: boolean;
          data: ProcessStatusReport | null;
          error?: string
        }>
      }
      portMonitor: {
        getStatus: () => Promise<{
          success: boolean;
          data: PortStatusReport | null;
          error?: string
        }>
        killProcess: (pid: number) => Promise<{
          success: boolean;
          message?: string;
          error?: string;
          pid: number;
        }>
      }
      network: {
        getStatus: () => Promise<{
          success: boolean;
          data: NetworkStatusReport | null;
          error?: string
        }>
      }
      fileSearch: {
        search: (query: string) => Promise<{
          success: boolean;
          data: FileSearchReport | null;
          error?: string
        }>
        getIndexStatus: () => Promise<{
          success: boolean;
          data: IndexStatusReport | null;
          error?: string
        }>
        triggerReindex: () => Promise<{
          success: boolean;
          data?: any;
          error?: string
        }>
        openFile: (path: string) => Promise<{
          success: boolean;
          error?: string
        }>
        showInExplorer: (path: string) => Promise<{
          success: boolean;
          error?: string
        }>
      }
      autoExtract: {
        addFolder: (folderPath: string, mode: 'ask' | 'auto') => Promise<{
          success: boolean;
          data?: any;
          error?: string
        }>
        removeFolder: (folderPath: string) => Promise<{
          success: boolean;
          data?: any;
          error?: string
        }>
        getList: () => Promise<{
          success: boolean;
          data: { folders: WatchedFolder[] };
          error?: string
        }>
        getPending: () => Promise<{
          success: boolean;
          data: { requests: ExtractionRequest[] };
          error?: string
        }>
        approve: (requestId: string) => Promise<{
          success: boolean;
          data?: ExtractionResult;
          error?: string
        }>
        reject: (requestId: string) => Promise<{
          success: boolean;
          data?: any;
          error?: string
        }>
      }
      ai: {
        chat: (message: string) => Promise<{
          success: boolean;
          response: string | null;
          error?: string
        }>
      }
      database: {
        getConversations: () => Promise<{
          success: boolean;
          data?: Conversation[];
          error?: string
        }>
        createConversation: (title: string, model: string) => Promise<{
          success: boolean;
          data?: number;
          error?: string
        }>
        deleteConversation: (conversationId: number) => Promise<{
          success: boolean;
          data?: any;
          error?: string
        }>
        getMessages: (conversationId: number) => Promise<{
          success: boolean;
          data?: Message[];
          error?: string
        }>
        addMessage: (messageData: MessageInput) => Promise<{
          success: boolean;
          data?: number;
          error?: string
        }>
        logEvent: (eventType: string, eventCategory?: string, eventData?: any) => Promise<{
          success: boolean;
          data?: number;
          error?: string
        }>
        getStats: () => Promise<{
          success: boolean;
          data?: DatabaseStats;
          error?: string
        }>
      }
      terminal: {
        execute: (command: string, currentDir?: string) => Promise<{
          success: boolean;
          output: string;
          currentDir: string;
          error?: string
        }>
        start: () => Promise<{ success: boolean; error?: string }>
        write: (data: string) => void
        resize: (cols: number, rows: number) => void
        stop: () => void
      }
      on: (channel: string, listener: (event: any, ...args: any[]) => void) => void
      off: (channel: string, listener: (...args: any[]) => void) => void
      send: (channel: string, ...args: any[]) => void
      invoke: (channel: string, ...args: any[]) => Promise<any>
    }
  }
}

// Microphone status types
interface MicStatusReport {
  timestamp: string;
  mic: MicInfo;
  permissions: PermissionsInfo;
  conflicts: ConflictsInfo;
  driver_status: DriverInfo;
  errors: string[];
}

interface MicInfo {
  default_device: string;
  is_muted: boolean;
  volume_level: number;
  signal_level: number;
  is_ready: boolean; // Ready = unmuted + volume > 0 (not necessarily in use by an app)
  is_in_use: boolean; // True if audio apps are actively using the microphone
}

interface PermissionsInfo {
  global: boolean;
  app_access: Record<string, boolean>;
}

interface ConflictsInfo {
  exclusive_lock: boolean;
  apps_using_mic: string[];
}

interface DriverInfo {
  name: string;
  version: string;
  status: string;
}

// Audio output types
interface AudioOutputReport {
  timestamp: string;
  output: AudioOutputInfo;
  active_apps: AudioAppInfo[];
  errors: string[];
}

interface AudioOutputInfo {
  default_device: string;
  is_muted: boolean;
  volume_level: number;
  peak_level: number;
  is_active: boolean;
}

interface AudioAppInfo {
  name: string;
  volume: number;
  is_playing: boolean;
  peak_level: number;
  process_id: number;
  window_title: string;
}

// Process monitoring types
interface ProcessStatusReport {
  timestamp: string;
  processes: ProcessInfo[];
  total_count: number;
  errors: string[];
}

interface ProcessInfo {
  pid: number;
  name: string;
  cpu_percent: number;
  memory_mb: number;
  memory_percent: number;
  network_bytes_sent: number;
  network_bytes_recv: number;
}

// Port monitoring types
interface PortStatusReport {
  timestamp: string;
  tcp_ports: PortInfo[];
  udp_ports: PortInfo[];
  total_listening: number;
  high_risk_count: number;
  medium_risk_count: number;
  errors: string[];
}

interface PortInfo {
  port: number;
  protocol: string;
  local_address: string;
  state: string;
  process_id: number;
  process_name: string;
  process_path: string;
  category: PortCategory;
  binding_type: BindingType;
  risk_level: RiskLevel;
  service_name: string | null;
  kill_safety: KillSafety;
  user_recommendation: string;
}

type PortCategory = 'System' | 'User' | 'Ephemeral';
type BindingType = 'Loopback' | 'Public';
type RiskLevel = 'Safe' | 'Normal' | 'Medium' | 'High';
type KillSafety = 'NeverKill' | 'SafeToKill' | 'InvestigateFirst' | 'DoNotKill';

// File search types
interface FileSearchReport {
  timestamp: string;
  results: FileInfo[];
  total_matches: number;
  search_time_ms: number;
  errors: string[];
}

interface FileInfo {
  path: string;
  name: string;
  size_bytes: number;
  modified: number; // Unix timestamp
  file_type: string;
  parent_dir: string;
}

interface IndexStatusReport {
  timestamp: string;
  stats: IndexStats;
  errors: string[];
}

interface IndexStats {
  total_files: number;
  total_size_bytes: number;
  last_index_time: string;
  index_duration_ms: number;
  is_indexing: boolean;
  indexed_drives: string[];
}

// Auto-extract types
interface WatchedFolder {
  path: string;
  mode: 'ask' | 'auto';
  enabled: boolean;
}

interface ExtractionRequest {
  id: string;
  archive_path: string;
  folder_path: string;
  archive_name: string;
  timestamp: string;
}

interface ExtractionResult {
  success: boolean;
  archive_path: string;
  extracted_to: string;
  files_extracted: number;
  error?: string;
}

// Network monitoring types
interface NetworkStatusReport {
  timestamp: string;
  network_interfaces: NetworkInterface[];
  wifi_networks: WiFiNetwork[];
  bluetooth_devices: BluetoothDevice[];
  admin_required: boolean;
  errors: string[];
}

interface NetworkInterface {
  name: string;
  friendly_name: string;
  interface_type: string; // "LAN" | "WLAN" | "Loopback" | etc.
  status: string; // "Up" | "Down" | "Dormant"
  ipv4_addresses: string[];
  ipv6_addresses: string[];
  mac_address: string;
  mtu: number;
  speed_mbps: number;
  bytes_sent: number;
  bytes_received: number;
  is_connected: boolean;
}

interface WiFiNetwork {
  ssid: string;
  password: string | null; // null if admin required
  auth_type: string; // "WPA2-Personal", "Open", etc.
  encryption_type: string; // "AES", "TKIP", etc.
  connection_mode: string; // "Auto", "Manual"
  is_current: boolean;
  signal_quality: number | null; // 0-100, only for current network
}

interface BluetoothDevice {
  name: string;
  address: string; // XX:XX:XX:XX:XX:XX
  device_type: string; // "Audio", "Mouse", "Keyboard", etc.
  is_connected: boolean;
  is_paired: boolean;
  signal_strength: number | null; // RSSI in dBm (negative)
  battery_level: number | null; // 0-100, may not be available
  last_seen: string;
  is_authenticated: boolean;
}

// Database types
interface Conversation {
  id: number;
  user_id: number;
  title: string;
  model: string;
  system_prompt: string | null;
  created_at: string;
  updated_at: string;
  message_count: number;
  is_archived: boolean;
  is_pinned: boolean;
}

interface Message {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model: string | null;
  tokens_used: number;
  created_at: string;
  metadata: string | null;
}

interface MessageInput {
  conversation_id: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  tokens_used?: number;
  metadata?: string;
}

interface DatabaseStats {
  total_conversations: number;
  total_messages: number;
  total_events: number;
}
