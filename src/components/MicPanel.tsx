/// <reference types="../global" />
import React from 'react';
import { Mic, MicOff, Volume2, VolumeX, Activity, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

interface MicPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function MicPanel({ isOpen, onClose }: MicPanelProps) {
  const [micStatus, setMicStatus] = React.useState<MicStatusReport | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      fetchMicStatus();
      const interval = setInterval(fetchMicStatus, 5000); // Update every 5 seconds
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const fetchMicStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.mic) {
        const result = await ipc.mic.getStatus();
        if (result.success && result.data) {
          setMicStatus(result.data);
        } else {
          setError(result.error || 'Failed to fetch mic status');
        }
      }
    } catch (err) {
      console.error('Failed to fetch mic status:', err);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const getMicIcon = () => {
    if (!micStatus) return <Mic size={20} />;
    return micStatus.mic.is_muted ? <MicOff size={20} className="text-red-400" /> : <Mic size={20} className="text-green-400" />;
  };

  const getVolumeIcon = () => {
    if (!micStatus) return <Volume2 size={16} />;
    return micStatus.mic.is_muted ? <VolumeX size={16} className="text-red-400" /> : <Volume2 size={16} />;
  };

  const getStatusColor = () => {
    if (!micStatus) return '#6b7280';
    if (micStatus.errors.length > 0) return '#f87171';
    if (micStatus.mic.is_muted) return '#fbbf24'; // Yellow for muted
    if (micStatus.mic.volume_level === 0) return '#fbbf24'; // Yellow for no volume
    if (micStatus.mic.is_ready) return '#4ade80'; // Green for ready
    return '#d8e2dc';
  };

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
          width: '380px',
          backgroundColor: '#1a1818',
          borderColor: '#d8e2dc20',
          color: '#d8e2dc',
        }}
      >
        {/* Header */}
        <div className="p-4 border-b flex-shrink-0" style={{ borderColor: '#d8e2dc20' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getMicIcon()}
              <h2 className="text-lg font-semibold">Microphone Status</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/10 rounded transition-colors"
            >
              <XCircle size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto flex-1">
          {loading && !micStatus && (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: '#d8e2dc' }} />
            </div>
          )}

          {error && !micStatus && (
            <div className="flex items-center gap-2 p-4 rounded bg-red-500/10 border border-red-500/20 text-red-400">
              <AlertTriangle size={20} />
              <span>{error}</span>
            </div>
          )}

          {micStatus && (
            <div className="space-y-4">
              {/* Device Info */}
              <div className="p-3 rounded border" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
                <h3 className="text-sm font-semibold mb-2 opacity-70">Device</h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Name:</span>
                    <span className="text-sm font-medium">{micStatus.mic.default_device}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Status:</span>
                    <span className="flex items-center gap-1 text-sm" style={{ color: getStatusColor() }}>
                      {micStatus.mic.is_ready ? <CheckCircle size={14} /> : <XCircle size={14} />}
                      {micStatus.mic.is_muted ? 'Muted' : micStatus.mic.volume_level === 0 ? 'No Volume' : micStatus.mic.is_ready ? 'Ready' : 'Not Ready'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">In Use:</span>
                    <span className={`flex items-center gap-1 text-sm font-semibold ${micStatus.mic.is_in_use ? 'text-blue-400' : 'text-gray-400'}`}>
                      {micStatus.mic.is_in_use ? (
                        <>
                          <Activity size={14} className="animate-pulse" />
                          Active
                        </>
                      ) : (
                        'Idle'
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Audio Levels */}
              <div className="p-3 rounded border" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
                <h3 className="text-sm font-semibold mb-3 opacity-70">Audio Levels</h3>
                <div className="space-y-3">
                  {/* Volume */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        {getVolumeIcon()}
                        <span className="text-sm opacity-70">Volume:</span>
                      </div>
                      <span className="text-sm font-medium">{Math.round(micStatus.mic.volume_level)}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${micStatus.mic.volume_level}%`,
                          backgroundColor: micStatus.mic.is_muted ? '#f87171' : '#4ade80',
                        }}
                      />
                    </div>
                  </div>

                  {/* Signal Level */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <Activity size={16} />
                        <span className="text-sm opacity-70">Signal:</span>
                      </div>
                      <span className="text-sm font-medium">{Math.round(micStatus.mic.signal_level * 100)}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${micStatus.mic.signal_level * 100}%`,
                          backgroundColor: '#3b82f6',
                        }}
                      />
                    </div>
                  </div>

                  {/* Mute Status */}
                  <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: '#d8e2dc10' }}>
                    <span className="text-sm opacity-70">Muted:</span>
                    <span className={`text-sm font-medium ${micStatus.mic.is_muted ? 'text-red-400' : 'text-green-400'}`}>
                      {micStatus.mic.is_muted ? 'Yes' : 'No'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Conflicts */}
              {micStatus.conflicts.apps_using_mic.length > 0 && (
                <div className="p-3 rounded border" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
                  <h3 className="text-sm font-semibold mb-2 opacity-70">Active Applications</h3>
                  <div className="space-y-1">
                    {micStatus.conflicts.apps_using_mic.map((app: string, idx: number) => (
                      <div key={idx} className="text-sm opacity-70">{app}</div>
                    ))}
                  </div>
                  {micStatus.conflicts.exclusive_lock && (
                    <div className="mt-2 text-xs text-yellow-400 flex items-center gap-1">
                      <AlertTriangle size={12} />
                      Exclusive lock detected
                    </div>
                  )}
                </div>
              )}

              {/* Driver Info */}
              <div className="p-3 rounded border" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
                <h3 className="text-sm font-semibold mb-2 opacity-70">Driver</h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Name:</span>
                    <span className="text-sm font-medium truncate" style={{ maxWidth: '200px' }}>{micStatus.driver_status.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Version:</span>
                    <span className="text-sm font-medium">{micStatus.driver_status.version}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Status:</span>
                    <span className={`text-sm font-medium ${micStatus.driver_status.status === 'OK' ? 'text-green-400' : 'text-yellow-400'}`}>
                      {micStatus.driver_status.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Errors */}
              {micStatus.errors.length > 0 && (
                <div className="p-3 rounded border border-red-500/20 bg-red-500/10">
                  <h3 className="text-sm font-semibold mb-2 text-red-400">Errors</h3>
                  <div className="space-y-1">
                    {micStatus.errors.map((error: string, idx: number) => (
                      <div key={idx} className="text-xs text-red-400">{error}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Timestamp */}
              <div className="text-xs opacity-50 text-center pt-2">
                Last updated: {new Date(micStatus.timestamp).toLocaleTimeString()}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t flex-shrink-0" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
          <button
            onClick={fetchMicStatus}
            disabled={loading}
            className="w-full py-2 px-4 rounded border transition-colors disabled:opacity-50"
            style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff10' }}
          >
            {loading ? 'Refreshing...' : 'Refresh Status'}
          </button>
        </div>
      </div>
    </>
  );
}
