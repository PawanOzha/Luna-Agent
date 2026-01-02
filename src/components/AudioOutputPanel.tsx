/// <reference types="../global" />
import React from 'react';
import { Volume2, VolumeX, Activity, AlertTriangle, CheckCircle, XCircle, Headphones } from 'lucide-react';

interface AudioOutputPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AudioOutputPanel({ isOpen, onClose }: AudioOutputPanelProps) {
  const [audioStatus, setAudioStatus] = React.useState<AudioOutputReport | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      fetchAudioStatus();
      const interval = setInterval(fetchAudioStatus, 1000); // Update every 1 second for real-time
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const fetchAudioStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.audioOutput) {
        const result = await ipc.audioOutput.getStatus();
        if (result.success && result.data) {
          setAudioStatus(result.data);
        } else {
          setError(result.error || 'Failed to fetch audio output status');
        }
      }
    } catch (err) {
      console.error('Failed to fetch audio output status:', err);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const getVolumeIcon = () => {
    if (!audioStatus) return <Volume2 size={20} />;
    return audioStatus.output.is_muted ? <VolumeX size={20} className="text-red-400" /> : <Volume2 size={20} className="text-green-400" />;
  };

  const getStatusColor = () => {
    if (!audioStatus) return '#6b7280';
    if (audioStatus.errors.length > 0) return '#f87171';
    if (audioStatus.output.is_muted) return '#fbbf24';
    if (audioStatus.output.volume_level === 0) return '#fbbf24';
    if (audioStatus.output.is_active) return '#4ade80';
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
        {/* Custom Scrollbar Styles */}
        <style>{`
          .custom-scrollbar::-webkit-scrollbar {
            width: 8px;
          }
          .custom-scrollbar::-webkit-scrollbar-track {
            background: transparent;
            margin: 8px 0;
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

          .title-scrollable {
            max-height: 2.5em;
            overflow-y: auto;
            overflow-x: hidden;
            word-wrap: break-word;
            line-height: 1.25em;
          }

          .title-scrollable::-webkit-scrollbar {
            width: 4px;
          }
          .title-scrollable::-webkit-scrollbar-track {
            background: transparent;
          }
          .title-scrollable::-webkit-scrollbar-thumb {
            background: #d8e2dc30;
            border-radius: 2px;
          }
          .title-scrollable::-webkit-scrollbar-thumb:hover {
            background: #d8e2dc50;
          }
        `}</style>
        {/* Header */}
        <div className="p-4 border-b flex-shrink-0" style={{ borderColor: '#d8e2dc20' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Headphones size={20} />
              <h2 className="text-lg font-semibold">System Audio Output</h2>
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
        <div className="p-4 overflow-y-auto custom-scrollbar flex-1">
          {loading && !audioStatus && (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: '#d8e2dc' }} />
            </div>
          )}

          {error && !audioStatus && (
            <div className="flex items-center gap-2 p-4 rounded bg-red-500/10 border border-red-500/20 text-red-400">
              <AlertTriangle size={20} />
              <span>{error}</span>
            </div>
          )}

          {audioStatus && (
            <div className="space-y-4">
              {/* Device Info */}
              <div className="p-3 rounded border" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
                <h3 className="text-sm font-semibold mb-2 opacity-70">Output Device</h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Name:</span>
                    <span className="text-sm font-medium">{audioStatus.output.default_device}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Status:</span>
                    <span className="flex items-center gap-1 text-sm" style={{ color: getStatusColor() }}>
                      {audioStatus.output.is_active ? <CheckCircle size={14} /> : <XCircle size={14} />}
                      {audioStatus.output.is_muted ? 'Muted' : audioStatus.output.is_active ? 'Playing Audio' : 'Idle'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm opacity-70">Activity:</span>
                    <span className={`flex items-center gap-1 text-sm font-semibold ${audioStatus.output.is_active ? 'text-green-400' : 'text-gray-400'}`}>
                      {audioStatus.output.is_active ? (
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
                        <span className="text-sm opacity-70">Master Volume:</span>
                      </div>
                      <span className="text-sm font-medium">{Math.round(audioStatus.output.volume_level)}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${audioStatus.output.volume_level}%`,
                          backgroundColor: audioStatus.output.is_muted ? '#f87171' : '#4ade80',
                        }}
                      />
                    </div>
                  </div>

                  {/* Peak Level (Real-time) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <Activity size={16} className={audioStatus.output.is_active ? 'text-green-400 animate-pulse' : ''} />
                        <span className="text-sm opacity-70">Peak Level:</span>
                      </div>
                      <span className="text-sm font-medium">{Math.round(audioStatus.output.peak_level * 100)}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${audioStatus.output.peak_level * 100}%`,
                          backgroundColor: audioStatus.output.peak_level > 0.7 ? '#f87171' : audioStatus.output.peak_level > 0.3 ? '#fbbf24' : '#4ade80',
                        }}
                      />
                    </div>
                  </div>

                  {/* Mute Status */}
                  <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: '#d8e2dc10' }}>
                    <span className="text-sm opacity-70">Muted:</span>
                    <span className={`text-sm font-medium ${audioStatus.output.is_muted ? 'text-red-400' : 'text-green-400'}`}>
                      {audioStatus.output.is_muted ? 'Yes' : 'No'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Applications */}
              {audioStatus.active_apps.length > 0 ? (
                <div className="p-3 rounded border" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
                  <h3 className="text-sm font-semibold mb-3 opacity-70">Applications Playing Audio</h3>
                  <div className="space-y-3">
                    {audioStatus.active_apps.map((app: AudioAppInfo, idx: number) => (
                      <div key={idx} className="p-2 rounded" style={{ backgroundColor: '#ffffff08' }}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex flex-col flex-1 mr-2 min-w-0">
                            <span className="text-sm font-medium">{app.name}</span>
                            {app.window_title && (
                              <div className="text-xs opacity-70 mt-1 title-scrollable pr-1">
                                {app.window_title}
                              </div>
                            )}
                            <span className="text-xs opacity-50 mt-1">
                              PID: {app.process_id}
                            </span>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded whitespace-nowrap ${app.is_playing ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}`}>
                            {app.is_playing ? 'Playing' : 'Idle'}
                          </span>
                        </div>

                        {/* App Volume */}
                        <div className="mb-2">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs opacity-70">Volume:</span>
                            <span className="text-xs font-medium">{Math.round(app.volume)}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${app.volume}%`,
                                backgroundColor: '#3b82f6',
                              }}
                            />
                          </div>
                        </div>

                        {/* App Peak Level */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs opacity-70">Peak:</span>
                            <span className="text-xs font-medium">{Math.round(app.peak_level * 100)}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${app.peak_level * 100}%`,
                                backgroundColor: app.peak_level > 0.5 ? '#10b981' : '#6366f1',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded border border-dashed" style={{ borderColor: '#d8e2dc20' }}>
                  <p className="text-sm text-center opacity-50">No applications currently playing audio</p>
                </div>
              )}

              {/* Errors */}
              {audioStatus.errors.length > 0 && (
                <div className="p-3 rounded border border-red-500/20 bg-red-500/10">
                  <h3 className="text-sm font-semibold mb-2 text-red-400">Errors</h3>
                  <div className="space-y-1">
                    {audioStatus.errors.map((error: string, idx: number) => (
                      <div key={idx} className="text-xs text-red-400">{error}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Timestamp */}
              <div className="text-xs opacity-50 text-center pt-2">
                Last updated: {new Date(audioStatus.timestamp).toLocaleTimeString()}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t flex-shrink-0" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
          <button
            onClick={fetchAudioStatus}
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
