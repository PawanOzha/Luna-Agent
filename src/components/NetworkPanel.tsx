/// <reference types="../global" />
import React from 'react';
import { Network, Wifi, Bluetooth, ChevronDown, ChevronUp, Eye, EyeOff,
         Shield, XCircle, RefreshCw, Signal, Activity } from 'lucide-react';

interface NetworkPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function NetworkPanel({ isOpen, onClose }: NetworkPanelProps) {
  const [networkStatus, setNetworkStatus] = React.useState<NetworkStatusReport | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);

  // Expandable section state
  const [interfacesExpanded, setInterfacesExpanded] = React.useState<boolean>(true);
  const [wifiExpanded, setWifiExpanded] = React.useState<boolean>(true);
  const [bluetoothExpanded, setBluetoothExpanded] = React.useState<boolean>(true);

  // Password visibility state (Map<ssid, boolean>)
  const [passwordsVisible, setPasswordsVisible] = React.useState<Map<string, boolean>>(new Map());

  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const savedScrollPosition = React.useRef<number>(0);

  // Polling logic (5 seconds)
  React.useEffect(() => {
    if (isOpen) {
      fetchNetworkStatus();
      const interval = setInterval(fetchNetworkStatus, 5000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  // Clear password visibility map when panel closes (memory management)
  React.useEffect(() => {
    if (!isOpen) {
      setPasswordsVisible(new Map());
    }
  }, [isOpen]);

  // Save scroll position before update
  React.useEffect(() => {
    if (scrollContainerRef.current) {
      savedScrollPosition.current = scrollContainerRef.current.scrollTop;
    }
  }, [networkStatus]);

  // Restore scroll position after update
  React.useEffect(() => {
    if (scrollContainerRef.current && savedScrollPosition.current > 0) {
      const timeoutId = setTimeout(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = savedScrollPosition.current;
        }
      }, 10);
      return () => clearTimeout(timeoutId);
    }
  }, [networkStatus]);

  const fetchNetworkStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.network) {
        const result = await ipc.network.getStatus();
        if (result.success && result.data) {
          setNetworkStatus(result.data);
        } else {
          setError(result.error || 'Failed to fetch network status');
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const togglePasswordVisibility = (ssid: string) => {
    const newMap = new Map(passwordsVisible);
    newMap.set(ssid, !newMap.get(ssid));
    setPasswordsVisible(newMap);
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatLastSeen = (lastSeen: string): string => {
    try {
      const date = new Date(lastSeen);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString();
    } catch {
      return lastSeen;
    }
  };

  // Render network interface card
  const renderInterfaceCard = (iface: NetworkInterface, idx: number) => (
    <div key={idx} className="p-3 rounded border" style={{
      borderColor: iface.is_connected ? '#4ade8020' : '#d8e2dc20',
      backgroundColor: iface.is_connected ? '#4ade8005' : '#ffffff03'
    }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: iface.is_connected ? '#4ade80' : '#6b7280' }}
          />
          <span className="font-semibold">{iface.friendly_name}</span>
        </div>
        <span
          className="text-xs px-2 py-0.5 rounded"
          style={{
            backgroundColor: iface.interface_type === 'WLAN' ? '#3b82f620' :
                            iface.interface_type === 'LAN' ? '#8b5cf620' : '#6b728020',
            color: iface.interface_type === 'WLAN' ? '#3b82f6' :
                   iface.interface_type === 'LAN' ? '#8b5cf6' : '#6b7280'
          }}
        >
          {iface.interface_type}
        </span>
      </div>

      {/* Details */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="opacity-70">Status:</span>
          <div className="font-medium" style={{
            color: iface.status === 'Up' ? '#4ade80' : '#f87171'
          }}>
            {iface.status}
          </div>
        </div>
        <div>
          <span className="opacity-70">MAC Address:</span>
          <div className="font-mono text-xs">{iface.mac_address}</div>
        </div>

        {iface.ipv4_addresses.length > 0 && (
          <div className="col-span-2">
            <span className="opacity-70">IPv4:</span>
            <div className="font-mono text-xs">{iface.ipv4_addresses.join(', ')}</div>
          </div>
        )}

        {iface.ipv6_addresses.length > 0 && (
          <div className="col-span-2">
            <span className="opacity-70">IPv6:</span>
            <div className="font-mono text-xs break-all">{iface.ipv6_addresses[0]}</div>
          </div>
        )}

        <div>
          <span className="opacity-70">MTU:</span>
          <div className="font-medium">{iface.mtu}</div>
        </div>

        {iface.speed_mbps > 0 && (
          <div>
            <span className="opacity-70">Speed:</span>
            <div className="font-medium">{iface.speed_mbps} Mbps</div>
          </div>
        )}

        {iface.bytes_sent > 0 && (
          <div>
            <span className="opacity-70">Sent:</span>
            <div className="font-medium">{formatBytes(iface.bytes_sent)}</div>
          </div>
        )}

        {iface.bytes_received > 0 && (
          <div>
            <span className="opacity-70">Received:</span>
            <div className="font-medium">{formatBytes(iface.bytes_received)}</div>
          </div>
        )}
      </div>
    </div>
  );

  // Render WiFi network card
  const renderWiFiCard = (network: WiFiNetwork, idx: number) => {
    const isPasswordVisible = passwordsVisible.get(network.ssid) || false;

    return (
      <div key={idx} className="p-3 rounded border" style={{
        borderColor: network.is_current ? '#4ade8040' : '#d8e2dc20',
        backgroundColor: network.is_current ? '#4ade8005' : '#ffffff03'
      }}>
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Wifi size={16} style={{ color: network.is_current ? '#4ade80' : '#d8e2dc' }} />
            <span className="font-semibold">{network.ssid}</span>
            {network.is_current && (
              <span className="text-xs px-2 py-0.5 rounded" style={{
                backgroundColor: '#4ade8020',
                color: '#4ade80'
              }}>
                Connected
              </span>
            )}
          </div>
          {network.signal_quality !== null && (
            <div className="flex items-center gap-1">
              <Signal size={14} style={{ color: '#4ade80' }} />
              <span className="text-xs">{network.signal_quality}%</span>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="opacity-70">Security:</span>
            <div className="font-medium">{network.auth_type}</div>
          </div>
          <div>
            <span className="opacity-70">Encryption:</span>
            <div className="font-medium">{network.encryption_type}</div>
          </div>

          {/* Password row */}
          <div className="col-span-2">
            <div className="flex items-center justify-between mb-1">
              <span className="opacity-70">Password:</span>
              {network.password !== null && (
                <button
                  onClick={() => togglePasswordVisibility(network.ssid)}
                  className="p-1 hover:bg-white/10 rounded transition-colors"
                  title={isPasswordVisible ? 'Hide password' : 'Show password'}
                >
                  {isPasswordVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              )}
            </div>
            <div className="font-mono text-xs">
              {network.password !== null ? (
                isPasswordVisible ? network.password : '••••••••'
              ) : (
                <span className="opacity-50 italic">Admin required</span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render Bluetooth device card
  const renderBluetoothCard = (device: BluetoothDevice, idx: number) => (
    <div key={idx} className="p-3 rounded border" style={{
      borderColor: device.is_connected ? '#3b82f640' : '#d8e2dc20',
      backgroundColor: device.is_connected ? '#3b82f605' : '#ffffff03'
    }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Bluetooth size={16} style={{ color: device.is_connected ? '#3b82f6' : '#d8e2dc' }} />
          <span className="font-semibold">{device.name}</span>
        </div>
        <div className="flex items-center gap-2">
          {device.is_connected && (
            <span className="text-xs px-2 py-0.5 rounded" style={{
              backgroundColor: '#3b82f620',
              color: '#3b82f6'
            }}>
              Connected
            </span>
          )}
          {device.is_paired && !device.is_connected && (
            <span className="text-xs px-2 py-0.5 rounded" style={{
              backgroundColor: '#6b728020',
              color: '#6b7280'
            }}>
              Paired
            </span>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="opacity-70">Type:</span>
          <div className="font-medium">{device.device_type}</div>
        </div>
        <div>
          <span className="opacity-70">Address:</span>
          <div className="font-mono text-xs">{device.address}</div>
        </div>

        {device.signal_strength !== null && (
          <div>
            <span className="opacity-70">Signal:</span>
            <div className="font-medium">{device.signal_strength} dBm</div>
          </div>
        )}

        {device.battery_level !== null && (
          <div>
            <span className="opacity-70">Battery:</span>
            <div className="font-medium">{device.battery_level}%</div>
          </div>
        )}

        <div className="col-span-2">
          <span className="opacity-70">Last Seen:</span>
          <div className="font-medium text-xs">
            {formatLastSeen(device.last_seen)}
          </div>
        </div>

        {device.is_authenticated && (
          <div className="col-span-2">
            <span className="text-xs" style={{ color: '#4ade80' }}>
              ✓ Authenticated
            </span>
          </div>
        )}
      </div>
    </div>
  );

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        style={{ backgroundColor: '#00000080' }}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className="fixed right-4 z-50 rounded-lg border overflow-hidden flex flex-col"
        style={{
          top: '48px',
          bottom: '32px',
          width: '480px',
          backgroundColor: '#1a1818',
          borderColor: '#d8e2dc20',
          color: '#d8e2dc',
        }}
      >
        {/* Header */}
        <div className="p-4 border-b" style={{ borderColor: '#d8e2dc20' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Network size={20} style={{ color: '#3b82f6' }} />
              <h2 className="text-lg font-semibold">Network Monitor</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/10 rounded transition-colors"
              title="Close panel"
            >
              <XCircle size={20} />
            </button>
          </div>

          {/* Admin warning */}
          {networkStatus?.admin_required && (
            <div className="mt-3 p-2 rounded text-xs" style={{
              backgroundColor: '#fbbf2410',
              borderLeft: '2px solid #fbbf24'
            }}>
              <div className="flex items-center gap-2">
                <Shield size={14} style={{ color: '#fbbf24' }} />
                <span>Run as Administrator to view WiFi passwords</span>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable content */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          {error && (
            <div className="mb-4 p-3 rounded border" style={{
              borderColor: '#f8717120',
              backgroundColor: '#f8717110'
            }}>
              <h3 className="text-sm font-semibold mb-1" style={{ color: '#f87171' }}>
                Error
              </h3>
              <p className="text-xs" style={{ color: '#f87171' }}>
                {error}
              </p>
            </div>
          )}

          {!networkStatus && !loading && !error && (
            <div className="text-center text-sm opacity-70 mt-8">
              Click "Refresh Now" to load network status
            </div>
          )}

          {networkStatus && (
            <>
              {/* Network Interfaces Section */}
              <ExpandableSection
                title="Network Interfaces"
                icon={<Network size={16} />}
                count={networkStatus.network_interfaces.length}
                expanded={interfacesExpanded}
                onToggle={() => setInterfacesExpanded(!interfacesExpanded)}
              >
                {networkStatus.network_interfaces.length > 0 ? (
                  networkStatus.network_interfaces.map((iface, idx) => (
                    <div key={idx} className="mb-2">
                      {renderInterfaceCard(iface, idx)}
                    </div>
                  ))
                ) : (
                  <div className="text-sm opacity-70 text-center py-4">
                    No network interfaces found
                  </div>
                )}
              </ExpandableSection>

              {/* WiFi Networks Section */}
              <ExpandableSection
                title="WiFi Networks"
                icon={<Wifi size={16} />}
                count={networkStatus.wifi_networks.length}
                expanded={wifiExpanded}
                onToggle={() => setWifiExpanded(!wifiExpanded)}
              >
                {networkStatus.wifi_networks.length > 0 ? (
                  networkStatus.wifi_networks.map((network, idx) => (
                    <div key={idx} className="mb-2">
                      {renderWiFiCard(network, idx)}
                    </div>
                  ))
                ) : (
                  <div className="text-sm opacity-70 text-center py-4">
                    No WiFi networks found
                  </div>
                )}
              </ExpandableSection>

              {/* Bluetooth Devices Section */}
              <ExpandableSection
                title="Bluetooth Devices"
                icon={<Bluetooth size={16} />}
                count={networkStatus.bluetooth_devices.length}
                expanded={bluetoothExpanded}
                onToggle={() => setBluetoothExpanded(!bluetoothExpanded)}
              >
                {networkStatus.bluetooth_devices.length > 0 ? (
                  networkStatus.bluetooth_devices.map((device, idx) => (
                    <div key={idx} className="mb-2">
                      {renderBluetoothCard(device, idx)}
                    </div>
                  ))
                ) : (
                  <div className="text-sm opacity-70 text-center py-4">
                    No Bluetooth devices found
                  </div>
                )}
              </ExpandableSection>

              {/* Errors section */}
              {networkStatus.errors && networkStatus.errors.length > 0 && (
                <div className="mt-4 p-3 rounded border" style={{
                  borderColor: '#f8717120',
                  backgroundColor: '#f8717110'
                }}>
                  <h3 className="text-sm font-semibold mb-2" style={{ color: '#f87171' }}>
                    Errors
                  </h3>
                  {networkStatus.errors.map((err, idx) => (
                    <div key={idx} className="text-xs mb-1" style={{ color: '#f87171' }}>
                      • {err}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
          <button
            onClick={fetchNetworkStatus}
            disabled={loading}
            className="w-full py-2 px-4 rounded border transition-colors disabled:opacity-50 hover:bg-white/5 flex items-center justify-center gap-2"
            style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff10' }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing...' : 'Refresh Now'}
          </button>

          {networkStatus && (
            <div className="text-xs opacity-50 text-center mt-2">
              Last updated: {new Date(networkStatus.timestamp).toLocaleTimeString()}
            </div>
          )}
        </div>
      </div>

      {/* Custom scrollbar styles */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #d8e2dc40;
          border-radius: 4px;
          border: 2px solid transparent;
          background-clip: padding-box;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #d8e2dc60;
          background-clip: padding-box;
        }
      `}</style>
    </>
  );
}

// Expandable section component
interface ExpandableSectionProps {
  title: string;
  icon: React.ReactNode;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function ExpandableSection({ title, icon, count, expanded, onToggle, children }: ExpandableSectionProps) {
  return (
    <div className="mb-4">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-3 rounded border transition-colors hover:bg-white/5"
        style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="font-semibold">{title}</span>
          <span className="text-xs opacity-70">({count})</span>
        </div>
        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {expanded && (
        <div className="mt-2">
          {children}
        </div>
      )}
    </div>
  );
}
