/// <reference types="../global" />
import React from 'react';
import { Activity, XCircle, AlertTriangle, Cpu, MemoryStick, Network, Pin, PinOff } from 'lucide-react';

interface ProcessPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ProcessPanel({ isOpen, onClose }: ProcessPanelProps) {
  const [processStatus, setProcessStatus] = React.useState<ProcessStatusReport | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pinnedPids, setPinnedPids] = React.useState<Set<number>>(() => {
    // Load pinned PIDs from localStorage
    const saved = localStorage.getItem('pinnedProcesses');
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });

  React.useEffect(() => {
    if (isOpen) {
      fetchProcessStatus();
      const interval = setInterval(fetchProcessStatus, 2000); // Update every 2 seconds
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const fetchProcessStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.process) {
        const result = await ipc.process.getStatus();
        if (result.success && result.data) {
          setProcessStatus(result.data);
        } else {
          setError(result.error || 'Failed to fetch process status');
        }
      }
    } catch (err) {
      console.error('Failed to fetch process status:', err);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  const getCpuColor = (cpuPercent: number): string => {
    if (cpuPercent > 50) return '#f87171'; // Red
    if (cpuPercent > 20) return '#fbbf24'; // Yellow
    return '#4ade80'; // Green
  };

  const togglePin = (pid: number) => {
    setPinnedPids(prev => {
      const newPinned = new Set(prev);
      if (newPinned.has(pid)) {
        newPinned.delete(pid);
      } else {
        newPinned.add(pid);
      }
      // Save to localStorage
      localStorage.setItem('pinnedProcesses', JSON.stringify([...newPinned]));
      return newPinned;
    });
  };

  // Split processes into pinned and unpinned
  const getPinnedAndUnpinnedProcesses = () => {
    if (!processStatus) return { pinned: [], unpinned: [] };

    const pinned: ProcessInfo[] = [];
    const unpinned: ProcessInfo[] = [];

    processStatus.processes.forEach(proc => {
      if (pinnedPids.has(proc.pid)) {
        pinned.push(proc);
      } else {
        unpinned.push(proc);
      }
    });

    return { pinned, unpinned };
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
          width: '480px',
          backgroundColor: '#1a1818',
          borderColor: '#d8e2dc20',
          color: '#d8e2dc',
        }}
      >
        {/* Custom Scrollbar Styles */}
        <style>{`
          .process-scrollbar::-webkit-scrollbar {
            width: 8px;
          }
          .process-scrollbar::-webkit-scrollbar-track {
            background: transparent;
            margin: 8px 0;
          }
          .process-scrollbar::-webkit-scrollbar-thumb {
            background: #d8e2dc40;
            border-radius: 4px;
            border: 2px solid transparent;
            background-clip: padding-box;
          }
          .process-scrollbar::-webkit-scrollbar-thumb:hover {
            background: #d8e2dc60;
            background-clip: padding-box;
          }
        `}</style>

        {/* Header */}
        <div className="p-4 border-b flex-shrink-0" style={{ borderColor: '#d8e2dc20' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity size={20} className="text-blue-400" />
              <h2 className="text-lg font-semibold">Process Monitor</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/10 rounded transition-colors"
            >
              <XCircle size={20} />
            </button>
          </div>
          {processStatus && (
            <div className="mt-2 text-sm opacity-70 flex items-center justify-between">
              <span>Showing top 20 of {processStatus.total_count} processes</span>
              {pinnedPids.size > 0 && (
                <span className="text-yellow-400 flex items-center gap-1">
                  <Pin size={12} fill="#fbbf24" />
                  {pinnedPids.size} pinned
                </span>
              )}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto process-scrollbar flex-1">
          {loading && !processStatus && (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: '#d8e2dc' }} />
            </div>
          )}

          {error && !processStatus && (
            <div className="flex items-center gap-2 p-4 rounded bg-red-500/10 border border-red-500/20 text-red-400">
              <AlertTriangle size={20} />
              <span>{error}</span>
            </div>
          )}

          {processStatus && (() => {
            const { pinned, unpinned } = getPinnedAndUnpinnedProcesses();

            const renderProcess = (proc: ProcessInfo, isPinned: boolean) => (
              <div
                key={proc.pid}
                className="p-3 rounded border transition-colors hover:bg-white/5"
                style={{
                  borderColor: isPinned ? '#fbbf2440' : '#d8e2dc20',
                  backgroundColor: isPinned ? '#fbbf2408' : '#ffffff03'
                }}
              >
                {/* Process Header */}
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <button
                      onClick={() => togglePin(proc.pid)}
                      className="p-1 hover:bg-white/10 rounded transition-colors flex-shrink-0"
                      title={isPinned ? 'Unpin process' : 'Pin process to top'}
                    >
                      {isPinned ? (
                        <Pin size={14} className="text-yellow-400" fill="#fbbf24" />
                      ) : (
                        <PinOff size={14} className="opacity-50 hover:opacity-100" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{proc.name}</div>
                      <div className="text-xs opacity-50 mt-0.5">PID: {proc.pid}</div>
                    </div>
                  </div>
                  <div
                    className="text-lg font-bold ml-2 flex-shrink-0"
                    style={{ color: getCpuColor(proc.cpu_percent) }}
                  >
                    {proc.cpu_percent.toFixed(1)}%
                  </div>
                </div>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {/* CPU Usage */}
                    <div className="flex items-center gap-2">
                      <Cpu size={14} className="text-blue-400 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs opacity-70">CPU</div>
                        <div className="w-full h-1.5 rounded-full mt-1" style={{ backgroundColor: '#ffffff10' }}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(proc.cpu_percent, 100)}%`,
                              backgroundColor: getCpuColor(proc.cpu_percent),
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Memory Usage */}
                    <div className="flex items-center gap-2">
                      <MemoryStick size={14} className="text-purple-400 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs opacity-70">
                          Memory: {proc.memory_mb.toFixed(1)} MB
                        </div>
                        <div className="w-full h-1.5 rounded-full mt-1" style={{ backgroundColor: '#ffffff10' }}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(proc.memory_percent, 100)}%`,
                              backgroundColor: '#a855f7',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Network Sent (if non-zero) */}
                    {proc.network_bytes_sent > 0 && (
                      <div className="flex items-center gap-2">
                        <Network size={14} className="text-green-400 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs opacity-70">
                            Sent: {formatBytes(proc.network_bytes_sent)}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Network Received (if non-zero) */}
                    {proc.network_bytes_recv > 0 && (
                      <div className="flex items-center gap-2">
                        <Network size={14} className="text-yellow-400 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs opacity-70">
                            Recv: {formatBytes(proc.network_bytes_recv)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );

            return (
              <div className="space-y-3">
                {/* Pinned Processes Section */}
                {pinned.length > 0 && (
                  <>
                    <div className="flex items-center gap-2 text-xs font-semibold opacity-70 sticky top-0 bg-opacity-90 backdrop-blur-sm py-2" style={{ backgroundColor: '#1a1818ee' }}>
                      <Pin size={12} className="text-yellow-400" fill="#fbbf24" />
                      <span className="text-yellow-400">PINNED PROCESSES ({pinned.length})</span>
                    </div>
                    {pinned.map(proc => renderProcess(proc, true))}
                  </>
                )}

                {/* Regular Processes Section */}
                {unpinned.length > 0 && (
                  <>
                    {pinned.length > 0 && (
                      <div className="flex items-center gap-2 text-xs font-semibold opacity-70 sticky top-0 bg-opacity-90 backdrop-blur-sm py-2" style={{ backgroundColor: '#1a1818ee' }}>
                        <Activity size={12} className="text-blue-400" />
                        <span>TOP PROCESSES BY CPU ({unpinned.length})</span>
                      </div>
                    )}
                    {unpinned.map(proc => renderProcess(proc, false))}
                  </>
                )}

                {/* No processes */}
                {processStatus.processes.length === 0 && (
                  <div className="p-8 text-center text-sm opacity-50">
                    No processes found
                  </div>
                )}

              {/* Errors */}
              {processStatus.errors.length > 0 && (
                <div className="p-3 rounded border border-red-500/20 bg-red-500/10">
                  <h3 className="text-sm font-semibold mb-2 text-red-400">Errors</h3>
                  <div className="space-y-1">
                    {processStatus.errors.map((error: string, idx: number) => (
                      <div key={idx} className="text-xs text-red-400">{error}</div>
                    ))}
                  </div>
                </div>
              )}

                {/* Timestamp */}
                <div className="text-xs opacity-50 text-center pt-2">
                  Last updated: {new Date(processStatus.timestamp).toLocaleTimeString()}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Footer */}
        <div className="p-3 border-t flex-shrink-0" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
          <button
            onClick={fetchProcessStatus}
            disabled={loading}
            className="w-full py-2 px-4 rounded border transition-colors disabled:opacity-50 hover:bg-white/5"
            style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff10' }}
          >
            {loading ? 'Refreshing...' : 'Refresh Now'}
          </button>
        </div>
      </div>
    </>
  );
}
