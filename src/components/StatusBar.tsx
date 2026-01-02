import React from 'react';
import { Activity, Battery, BatteryCharging, BatteryWarning, Mic, Wifi, WifiOff, Volume2, Network, Search } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';

interface StatusBarProps {
  messageCount: number;
  onMicClick: () => void;
  onAudioClick: () => void;
  onProcessClick: () => void;
  onPortClick: () => void;
  onNetworkClick: () => void;
  onFileSearchClick: () => void;
}

export default function StatusBar({ messageCount, onMicClick, onAudioClick, onProcessClick, onPortClick, onNetworkClick, onFileSearchClick }: StatusBarProps) {
  const { devMode } = useSettings();
  const [batteryPercentage, setBatteryPercentage] = React.useState<number | null>(null);
  const [batteryError, setBatteryError] = React.useState<boolean>(false);
  const [workerConnected, setWorkerConnected] = React.useState<boolean>(false);
  const [showDevModeAlert, setShowDevModeAlert] = React.useState<boolean>(false);

  // Handle clicks with dev mode check
  const handleToolClick = (callback: () => void, toolName: string) => {
    if (!devMode) {
      setShowDevModeAlert(true);
      setTimeout(() => setShowDevModeAlert(false), 3000);
      return;
    }
    callback();
  };

  React.useEffect(() => {
    // Fetch battery percentage initially
    fetchBatteryPercentage();

    // Update battery percentage every 30 seconds
    const interval = setInterval(fetchBatteryPercentage, 30000);

    return () => clearInterval(interval);
  }, []);

  const fetchBatteryPercentage = async () => {
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.battery) {
        const result = await ipc.battery.getPercentage();
        if (result.success && result.percentage !== null) {
          setBatteryPercentage(Math.round(result.percentage));
          setBatteryError(false);
          setWorkerConnected(true);
        } else {
          setBatteryError(true);
          // Check if error is due to worker disconnection
          if (result.error && result.error.includes('not connected')) {
            setWorkerConnected(false);
          }
        }
      }
    } catch (error) {
      console.error('Failed to fetch battery percentage:', error);
      setBatteryError(true);
      setWorkerConnected(false);
    }
  };

  const getBatteryIcon = () => {
    if (batteryError || batteryPercentage === null) {
      return <BatteryWarning size={14} className="opacity-50" />;
    }
    if (batteryPercentage < 20) {
      return <BatteryWarning size={14} className="text-red-400" />;
    }
    if (batteryPercentage >= 95) {
      return <BatteryCharging size={14} className="text-green-400" />;
    }
    return <Battery size={14} />;
  };

  const getBatteryColor = () => {
    if (batteryError || batteryPercentage === null) return '#6b7280';
    if (batteryPercentage < 20) return '#f87171';
    if (batteryPercentage < 50) return '#fbbf24';
    return '#d8e2dc';
  };

  return (
    <div
      className="h-6 flex items-center justify-between px-4 text-xs border-t"
      style={{ backgroundColor: '#1a1818', borderColor: '#d8e2dc20', color: '#d8e2dc' }}
    >
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          {workerConnected ? (
            <Wifi size={14} className="text-green-400" />
          ) : (
            <WifiOff size={14} className="text-red-400" />
          )}
          <span className={workerConnected ? 'text-green-400' : 'text-red-400'} style={{ fontSize: '11px' }}>
            {workerConnected ? 'Worker Connected' : 'Worker Disconnected'}
          </span>
        </div>
        <span className="opacity-50">|</span>
        <span className="opacity-70">{messageCount} messages</span>
      </div>
      <div className="flex items-center gap-4">
        <button
          onClick={() => handleToolClick(onMicClick, 'Microphone')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
          style={{ opacity: devMode ? 1 : 0.5 }}
          title={devMode ? "Microphone Status" : "Enable Dev Mode to access"}
        >
          <Mic size={14} />
          <span className="font-medium text-xs">Mic</span>
        </button>
        <span className="opacity-50">|</span>
        <button
          onClick={() => handleToolClick(onAudioClick, 'Audio')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
          style={{ opacity: devMode ? 1 : 0.5 }}
          title={devMode ? "System Audio Output" : "Enable Dev Mode to access"}
        >
          <Volume2 size={14} />
          <span className="font-medium text-xs">Audio</span>
        </button>
        <span className="opacity-50">|</span>
        <button
          onClick={() => handleToolClick(onProcessClick, 'Process')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
          style={{ opacity: devMode ? 1 : 0.5 }}
          title={devMode ? "Process Monitor" : "Enable Dev Mode to access"}
        >
          <Activity size={14} />
          <span className="font-medium text-xs">Process</span>
        </button>
        <span className="opacity-50">|</span>
        <button
          onClick={() => handleToolClick(onPortClick, 'Ports')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
          style={{ opacity: devMode ? 1 : 0.5 }}
          title={devMode ? "Port Monitor" : "Enable Dev Mode to access"}
        >
          <Network size={14} />
          <span className="font-medium text-xs">Ports</span>
        </button>
        <span className="opacity-50">|</span>
        <button
          onClick={() => handleToolClick(onNetworkClick, 'Network')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
          style={{ opacity: devMode ? 1 : 0.5 }}
          title={devMode ? "Network Monitor" : "Enable Dev Mode to access"}
        >
          <Wifi size={14} />
          <span className="font-medium text-xs">Network</span>
        </button>
        <span className="opacity-50">|</span>
        <button
          onClick={() => handleToolClick(onFileSearchClick, 'Search')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
          style={{ opacity: devMode ? 1 : 0.5 }}
          title={devMode ? "File Search" : "Enable Dev Mode to access"}
        >
          <Search size={14} />
          <span className="font-medium text-xs">Search</span>
        </button>
        <span className="opacity-50">|</span>
        <div className="flex items-center gap-1.5" style={{ color: getBatteryColor() }}>
          {getBatteryIcon()}
          <span className="font-medium">
            {batteryError ? 'N/A' : batteryPercentage !== null ? `${batteryPercentage}%` : '...'}
          </span>
        </div>
        <span className="opacity-50">|</span>
        <span className="opacity-70">UTF-8</span>
        <span className="opacity-50">|</span>
        <span className="opacity-70">Chat UI v1.0</span>
      </div>

      {/* Dev Mode Alert */}
      {showDevModeAlert && (
        <div
          className="absolute left-1/2 bottom-full mb-2 transform -translate-x-1/2 px-4 py-2 rounded-lg shadow-lg animate-slideUp"
          style={{
            backgroundColor: '#ef444420',
            borderColor: '#ef4444',
            border: '1px solid',
            color: '#fca5a5',
            zIndex: 1000
          }}
        >
          <div className="flex items-center gap-2 text-sm">
            <span>🔒</span>
            <span>Enable <strong>Developer Mode</strong> in Settings to access monitoring tools</span>
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translate(-50%, 10px);
          }
          to {
            opacity: 1;
            transform: translate(-50%, 0);
          }
        }
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}
