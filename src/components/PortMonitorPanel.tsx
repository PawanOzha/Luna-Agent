/// <reference types="../global" />
import React from 'react';
import { Network, XCircle, AlertTriangle, Shield, ShieldAlert, ShieldCheck, Lock, X, Info, Loader2 } from 'lucide-react';

interface PortMonitorPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PortMonitorPanel({ isOpen, onClose }: PortMonitorPanelProps) {
  const [portStatus, setPortStatus] = React.useState<PortStatusReport | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [showOnlyPublic, setShowOnlyPublic] = React.useState<boolean>(false);
  const [killingPid, setKillingPid] = React.useState<number | null>(null);
  const [expandedInfo, setExpandedInfo] = React.useState<number | null>(null);
  const [confirmDialog, setConfirmDialog] = React.useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmText?: string;
    cancelText?: string;
    type?: 'warning' | 'error' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    onCancel: () => {},
  });
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const savedScrollPosition = React.useRef<number>(0);
  const isUserScrolling = React.useRef<boolean>(false);
  const scrollTimeout = React.useRef<NodeJS.Timeout | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      fetchPortStatus();
      const interval = setInterval(fetchPortStatus, 3000); // Update every 3 seconds
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  // Track user scroll events
  const handleScroll = () => {
    isUserScrolling.current = true;

    // Clear existing timeout
    if (scrollTimeout.current) {
      clearTimeout(scrollTimeout.current);
    }

    // Save current scroll position
    if (scrollContainerRef.current) {
      savedScrollPosition.current = scrollContainerRef.current.scrollTop;
    }

    // Reset user scrolling flag after 100ms of no scrolling
    scrollTimeout.current = setTimeout(() => {
      isUserScrolling.current = false;
    }, 100);
  };

  const fetchPortStatus = async () => {
    // Save scroll position before updating (only if user is not actively scrolling)
    if (scrollContainerRef.current && !isUserScrolling.current) {
      savedScrollPosition.current = scrollContainerRef.current.scrollTop;
    }

    setLoading(true);
    setError(null);
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.portMonitor) {
        const result = await ipc.portMonitor.getStatus();
        if (result.success && result.data) {
          setPortStatus(result.data);
        } else {
          setError(result.error || 'Failed to fetch port status');
        }
      }
    } catch (err) {
      console.error('Failed to fetch port status:', err);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // Restore scroll position after render using RAF for smoother restoration
  // BUT do NOT restore if there's an active search/filter (should start from top)
  React.useEffect(() => {
    const hasActiveFilter = searchQuery.trim() !== '' || showOnlyPublic;

    if (portStatus && scrollContainerRef.current && savedScrollPosition.current > 0 && !hasActiveFilter) {
      // Use requestAnimationFrame for smooth, synchronous scroll restoration
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = savedScrollPosition.current;
        }
      });
    }
  }, [portStatus, searchQuery, showOnlyPublic]);

  // Reset scroll position when search query or filter changes
  React.useEffect(() => {
    if (scrollContainerRef.current) {
      // Use RAF to ensure this happens after any other scroll operations
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
          savedScrollPosition.current = 0;
        }
      });
    }
  }, [searchQuery, showOnlyPublic]);

  if (!isOpen) return null;

  const handleKillProcess = async (pid: number, processName: string, killSafety: KillSafety) => {
    // Confirm for SafeToKill, block for others
    if (killSafety === 'NeverKill') {
      setConfirmDialog({
        isOpen: true,
        title: 'Cannot Terminate Process',
        message: 'This process cannot be terminated. It is a system critical process.',
        type: 'error',
        confirmText: 'OK',
        onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
        onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
      });
      return;
    }

    if (killSafety === 'DoNotKill') {
      setConfirmDialog({
        isOpen: true,
        title: 'Process Should Not Be Terminated',
        message: 'This process should not be terminated. It will close automatically when no longer needed.',
        type: 'warning',
        confirmText: 'OK',
        onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
        onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
      });
      return;
    }

    const executeKill = async () => {
      setKillingPid(pid);
      try {
        const ipc = (window as any).ipcRenderer;
        if (ipc && ipc.portMonitor && ipc.portMonitor.killProcess) {
          const result = await ipc.portMonitor.killProcess(pid);
          if (result.success) {
            setConfirmDialog({
              isOpen: true,
              title: 'Success',
              message: result.message,
              type: 'info',
              confirmText: 'OK',
              onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
              onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
            });
            // Refresh port status after killing
            await fetchPortStatus();
          } else {
            setConfirmDialog({
              isOpen: true,
              title: 'Failed',
              message: result.error,
              type: 'error',
              confirmText: 'OK',
              onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
              onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
            });
          }
        } else {
          setConfirmDialog({
            isOpen: true,
            title: 'Not Available',
            message: 'Kill process function is not available. Please ensure the backend is updated.',
            type: 'error',
            confirmText: 'OK',
            onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
            onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
          });
        }
      } catch (err) {
        console.error('Failed to kill process:', err);
        setConfirmDialog({
          isOpen: true,
          title: 'Error',
          message: (err as Error).message,
          type: 'error',
          confirmText: 'OK',
          onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
          onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
        });
      } finally {
        setKillingPid(null);
      }
    };

    if (killSafety === 'InvestigateFirst') {
      setConfirmDialog({
        isOpen: true,
        title: 'Terminate Process',
        message: `Warning: Terminating ${processName} may affect dependent applications. Are you sure you want to continue?`,
        type: 'warning',
        confirmText: 'Terminate',
        cancelText: 'Cancel',
        onConfirm: () => {
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
          executeKill();
        },
        onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
      });
    } else {
      setConfirmDialog({
        isOpen: true,
        title: 'Terminate Process',
        message: `Terminate ${processName} (PID ${pid})?`,
        type: 'warning',
        confirmText: 'Terminate',
        cancelText: 'Cancel',
        onConfirm: () => {
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
          executeKill();
        },
        onCancel: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
      });
    }
  };

  const getKillSafetyColor = (safety: KillSafety): string => {
    switch (safety) {
      case 'SafeToKill': return '#4ade80';
      case 'InvestigateFirst': return '#fbbf24';
      case 'DoNotKill': return '#fb923c';
      case 'NeverKill': return '#f87171';
      default:
        console.warn('Unknown kill safety:', safety);
        return '#d8e2dc';
    }
  };

  const getKillSafetyIcon = (safety: KillSafety) => {
    switch (safety) {
      case 'SafeToKill': return <ShieldCheck size={14} style={{ color: '#4ade80' }} />;
      case 'InvestigateFirst': return <ShieldAlert size={14} style={{ color: '#fbbf24' }} />;
      case 'DoNotKill': return <AlertTriangle size={14} style={{ color: '#fb923c' }} />;
      case 'NeverKill': return <XCircle size={14} style={{ color: '#f87171' }} />;
      default:
        console.warn('Unknown kill safety:', safety);
        return <Shield size={14} style={{ color: '#d8e2dc' }} />;
    }
  };

  const getRiskColor = (risk: RiskLevel): string => {
    switch (risk) {
      case 'Safe': return '#4ade80';
      case 'Normal': return '#d8e2dc';
      case 'Medium': return '#fbbf24';
      case 'High': return '#f87171';
      default:
        console.warn('Unknown risk level:', risk);
        return '#d8e2dc';
    }
  };

  const getRiskIcon = (risk: RiskLevel) => {
    switch (risk) {
      case 'Safe': return <ShieldCheck size={16} style={{ color: '#4ade80' }} />;
      case 'Normal': return <Shield size={16} style={{ color: '#d8e2dc' }} />;
      case 'Medium': return <ShieldAlert size={16} style={{ color: '#fbbf24' }} />;
      case 'High': return <AlertTriangle size={16} style={{ color: '#f87171' }} />;
      default:
        console.warn('Unknown risk level:', risk);
        return <Shield size={16} style={{ color: '#d8e2dc' }} />;
    }
  };

  const getCategoryColor = (category: PortCategory): string => {
    switch (category) {
      case 'System': return '#3b82f6';
      case 'User': return '#8b5cf6';
      case 'Ephemeral': return '#6b7280';
      default:
        console.warn('Unknown category:', category);
        return '#6b7280';
    }
  };

  const getAllPorts = (): PortInfo[] => {
    if (!portStatus) return [];
    let ports = [...portStatus.tcp_ports, ...portStatus.udp_ports];

    // Filter by public only
    if (showOnlyPublic) {
      ports = ports.filter(p => p.binding_type === 'Public');
    }

    // Filter by search query with exact match priority
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      const isNumericQuery = /^\d+$/.test(query);

      ports = ports.filter(p => {
        // Exact port number match (highest priority)
        if (isNumericQuery && p.port.toString() === query) return true;
        // Port number contains query
        if (p.port.toString().includes(query)) return true;
        // Exact process name match
        if (p.process_name.toLowerCase() === query) return true;
        // Process name contains query
        if (p.process_name.toLowerCase().includes(query)) return true;
        // Exact service name match
        if (p.service_name && p.service_name.toLowerCase() === query) return true;
        // Service name contains query
        if (p.service_name && p.service_name.toLowerCase().includes(query)) return true;
        // Local address matches
        if (p.local_address.toLowerCase().includes(query)) return true;
        // Process path contains query
        if (p.process_path.toLowerCase().includes(query)) return true;
        return false;
      });

      // Sort with exact matches FIRST, then by relevance
      ports.sort((a, b) => {
        // Calculate match scores (higher = better match)
        const getMatchScore = (port: PortInfo): number => {
          let score = 0;

          // Exact port number match = highest priority (1000 points)
          if (isNumericQuery && port.port.toString() === query) {
            score += 1000;
          }
          // Port contains query (100 points)
          else if (port.port.toString().includes(query)) {
            score += 100;
          }

          // Exact process name match (500 points)
          if (port.process_name.toLowerCase() === query) {
            score += 500;
          }
          // Process name contains query (50 points)
          else if (port.process_name.toLowerCase().includes(query)) {
            score += 50;
          }

          // Exact service name match (300 points)
          if (port.service_name && port.service_name.toLowerCase() === query) {
            score += 300;
          }
          // Service name contains query (30 points)
          else if (port.service_name && port.service_name.toLowerCase().includes(query)) {
            score += 30;
          }

          return score;
        };

        const scoreA = getMatchScore(a);
        const scoreB = getMatchScore(b);

        // Sort by score (descending - higher scores first)
        if (scoreA !== scoreB) {
          return scoreB - scoreA;
        }

        // If same score, sort by port number (ascending)
        return a.port - b.port;
      });
    } else {
      // Sort by port number in ascending order when no search
      ports.sort((a, b) => a.port - b.port);
    }

    return ports;
  };

  const renderPort = (port: PortInfo, index: number) => {
    const isExpanded = expandedInfo === port.process_id;
    const isKilling = killingPid === port.process_id;

    return (
      <div
        key={`${port.protocol}-${port.port}-${port.process_id}-${port.local_address}-${index}`}
        className="p-3 rounded border transition-colors"
        style={{
          borderColor: getRiskColor(port.risk_level) + '40',
          backgroundColor: '#ffffff03'
        }}
      >
        {/* Port Header */}
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            {getRiskIcon(port.risk_level)}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg">{port.port}</span>
                <span className="text-xs px-1.5 py-0.5 rounded" style={{
                  backgroundColor: port.protocol === 'TCP' ? '#3b82f620' : '#8b5cf620',
                  color: port.protocol === 'TCP' ? '#3b82f6' : '#8b5cf6'
                }}>
                  {port.protocol}
                </span>
                {port.service_name && (
                  <span className="text-xs opacity-70">({port.service_name})</span>
                )}
              </div>
              <div className="text-xs opacity-50 mt-0.5">
                {port.local_address}:{port.port}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {port.binding_type === 'Loopback' && (
              <div title="Loopback only">
                <Lock size={14} style={{ color: '#4ade80' }} />
              </div>
            )}
            <button
              onClick={() => setExpandedInfo(isExpanded ? null : port.process_id)}
              className="p-1 hover:bg-white/10 rounded transition-colors"
              title="Toggle recommendation"
            >
              <Info size={14} />
            </button>
          </div>
        </div>

        {/* Port Details */}
        <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
          <div>
            <span className="opacity-70">Process:</span>
            <div className="font-medium truncate">{port.process_name}</div>
          </div>
          <div>
            <span className="opacity-70">PID:</span>
            <div className="font-medium">{port.process_id}</div>
          </div>
          <div>
            <span className="opacity-70">Category:</span>
            <div className="font-medium" style={{ color: getCategoryColor(port.category) }}>
              {port.category}
            </div>
          </div>
          <div>
            <span className="opacity-70">State:</span>
            <div className="font-medium">{port.state}</div>
          </div>
        </div>

        {/* User Recommendation (Expandable) */}
        {isExpanded && port.user_recommendation && (
          <div className="mt-2 p-2 rounded text-xs" style={{ backgroundColor: '#3b82f610', borderLeft: '2px solid #3b82f6' }}>
            <div className="flex items-start gap-2">
              <Info size={14} className="mt-0.5 flex-shrink-0" style={{ color: '#3b82f6' }} />
              <div className="opacity-90">{port.user_recommendation}</div>
            </div>
          </div>
        )}

        {/* Kill Safety and Action */}
        <div className="mt-2 pt-2 border-t" style={{ borderColor: '#d8e2dc10' }}>
          <div className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-1.5">
              {getKillSafetyIcon(port.kill_safety)}
              <span className="opacity-70">Kill Safety:</span>
              <span className="font-medium" style={{ color: getKillSafetyColor(port.kill_safety) }}>
                {port.kill_safety}
              </span>
            </div>
            <button
              onClick={() => handleKillProcess(port.process_id, port.process_name, port.kill_safety)}
              disabled={isKilling || port.kill_safety === 'NeverKill'}
              className="px-2 py-1 rounded border transition-colors disabled:opacity-30 hover:bg-white/5 flex items-center gap-1"
              style={{
                borderColor: port.kill_safety === 'NeverKill' ? '#f8717140' : '#d8e2dc20',
                cursor: port.kill_safety === 'NeverKill' || isKilling ? 'not-allowed' : 'pointer'
              }}
              title={port.kill_safety === 'NeverKill' ? 'Cannot kill system process' : 'Terminate process'}
            >
              {isKilling ? (
                <>
                  <Loader2 size={12} className="animate-spin" />
                  <span>Killing...</span>
                </>
              ) : (
                <>
                  <X size={12} />
                  <span>Kill</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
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
        {/* Scrollbar styles */}
        <style>{`
          .port-scrollbar::-webkit-scrollbar { width: 8px; }
          .port-scrollbar::-webkit-scrollbar-track {
            background: transparent; margin: 8px 0;
          }
          .port-scrollbar::-webkit-scrollbar-thumb {
            background: #d8e2dc40; border-radius: 4px;
            border: 2px solid transparent; background-clip: padding-box;
          }
          .port-scrollbar::-webkit-scrollbar-thumb:hover {
            background: #d8e2dc60; background-clip: padding-box;
          }
        `}</style>

        {/* Header */}
        <div className="p-4 border-b flex-shrink-0" style={{ borderColor: '#d8e2dc20' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Network size={20} style={{ color: '#3b82f6' }} />
              <h2 className="text-lg font-semibold">Port Monitor</h2>
            </div>
            <button onClick={onClose} className="p-1 hover:bg-white/10 rounded transition-colors">
              <XCircle size={20} />
            </button>
          </div>

          {/* Summary Stats */}
          {portStatus && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div className="p-2 rounded" style={{ backgroundColor: '#ffffff05' }}>
                <div className="opacity-70">Total Listening</div>
                <div className="text-lg font-bold">{portStatus.total_listening}</div>
              </div>
              <div className="p-2 rounded" style={{ backgroundColor: '#fbbf2410' }}>
                <div className="opacity-70">Medium Risk</div>
                <div className="text-lg font-bold" style={{ color: '#fbbf24' }}>{portStatus.medium_risk_count}</div>
              </div>
              <div className="p-2 rounded" style={{ backgroundColor: '#f8717110' }}>
                <div className="opacity-70">High Risk</div>
                <div className="text-lg font-bold" style={{ color: '#f87171' }}>{portStatus.high_risk_count}</div>
              </div>
            </div>
          )}

          {/* Controls */}
          <div className="mt-3 flex items-center gap-2">
            <div className="flex-1 relative">
              <input
                type="text"
                placeholder="Search by port, process, or service..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="w-full px-3 py-1.5 rounded border text-xs"
                style={{
                  backgroundColor: searchQuery ? '#3b82f610' : '#ffffff10',
                  borderColor: searchQuery ? '#3b82f640' : '#d8e2dc20',
                  color: '#d8e2dc',
                  outline: 'none'
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-white/10 rounded"
                  title="Clear search"
                >
                  <X size={12} style={{ color: '#d8e2dc' }} />
                </button>
              )}
            </div>
            <label className="flex items-center gap-1.5 text-xs cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={showOnlyPublic}
                onChange={(e) => setShowOnlyPublic(e.target.checked)}
                className="rounded"
              />
              Public only
            </label>
          </div>
        </div>

        {/* Content */}
        <div ref={scrollContainerRef} onScroll={handleScroll} className="p-4 overflow-y-auto port-scrollbar flex-1">
          {loading && !portStatus && (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2"
                   style={{ borderColor: '#d8e2dc' }} />
            </div>
          )}

          {error && !portStatus && (
            <div className="flex items-center gap-2 p-4 rounded border"
                 style={{ backgroundColor: '#f8717110', borderColor: '#f8717120', color: '#f87171' }}>
              <AlertTriangle size={20} />
              <span>{error}</span>
            </div>
          )}

          {portStatus && (() => {
            const allPorts = getAllPorts();
            const totalPorts = portStatus.tcp_ports.length + portStatus.udp_ports.length;

            return (
              <div className="space-y-2">
                {/* Search results indicator */}
                {(searchQuery.trim() || showOnlyPublic) && (
                  <div className="text-xs opacity-70 pb-2">
                    Showing {allPorts.length} of {totalPorts} ports
                    {searchQuery.trim() && ` matching "${searchQuery}"`}
                  </div>
                )}

                {allPorts.length > 0 ? (
                  allPorts.map((port, index) => renderPort(port, index))
                ) : (
                  <div className="p-8 text-center text-sm opacity-50">
                    {searchQuery.trim() ? `No ports found matching "${searchQuery}"` :
                     showOnlyPublic ? 'No public ports found' : 'No listening ports found'}
                  </div>
                )}

                {/* Errors */}
                {portStatus.errors.length > 0 && (
                  <div className="p-3 rounded border" style={{ borderColor: '#f8717120', backgroundColor: '#f8717110' }}>
                    <h3 className="text-sm font-semibold mb-2" style={{ color: '#f87171' }}>Errors</h3>
                    <div className="space-y-1">
                      {portStatus.errors.map((error: string, idx: number) => (
                        <div key={idx} className="text-xs" style={{ color: '#f87171' }}>{error}</div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timestamp */}
                <div className="text-xs opacity-50 text-center pt-2">
                  Last updated: {new Date(portStatus.timestamp).toLocaleTimeString()}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Footer */}
        <div className="p-3 border-t flex-shrink-0"
             style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
          <button
            onClick={fetchPortStatus}
            disabled={loading}
            className="w-full py-2 px-4 rounded border transition-colors disabled:opacity-50 hover:bg-white/5"
            style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff10' }}
          >
            {loading ? 'Refreshing...' : 'Refresh Now'}
          </button>
        </div>
      </div>

      {/* Custom Confirmation Dialog */}
      {confirmDialog.isOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center"
          style={{ backgroundColor: '#00000080' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              confirmDialog.onCancel();
            }
          }}
        >
          <div
            className="relative rounded-lg border p-6 max-w-md w-full mx-4"
            style={{
              backgroundColor: '#1a1818',
              borderColor: confirmDialog.type === 'error' ? '#f8717140' :
                          confirmDialog.type === 'warning' ? '#fbbf2440' : '#d8e2dc20',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
              color: '#d8e2dc',
            }}
          >
            {/* Icon and Title */}
            <div className="flex items-start gap-3 mb-4">
              <div className="flex-shrink-0 mt-0.5">
                {confirmDialog.type === 'error' && <XCircle size={24} style={{ color: '#f87171' }} />}
                {confirmDialog.type === 'warning' && <AlertTriangle size={24} style={{ color: '#fbbf24' }} />}
                {confirmDialog.type === 'info' && <Info size={24} style={{ color: '#4ade80' }} />}
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold" style={{ color: '#d8e2dc' }}>
                  {confirmDialog.title}
                </h3>
              </div>
            </div>

            {/* Message */}
            <div className="mb-6 pl-9">
              <p className="text-sm" style={{ color: '#d8e2dc', opacity: 0.8, lineHeight: '1.5' }}>
                {confirmDialog.message}
              </p>
            </div>

            {/* Buttons */}
            <div className="flex gap-3 justify-end">
              {confirmDialog.cancelText && (
                <button
                  onClick={confirmDialog.onCancel}
                  className="px-4 py-2 rounded border transition-colors hover:bg-white/5"
                  style={{
                    borderColor: '#d8e2dc20',
                    backgroundColor: '#ffffff05',
                    color: '#d8e2dc'
                  }}
                >
                  {confirmDialog.cancelText}
                </button>
              )}
              <button
                onClick={confirmDialog.onConfirm}
                className="px-4 py-2 rounded border transition-colors hover:opacity-90"
                style={{
                  borderColor: confirmDialog.type === 'error' ? '#f8717140' :
                              confirmDialog.type === 'warning' ? '#fbbf2440' : '#4ade8040',
                  backgroundColor: confirmDialog.type === 'error' ? '#f8717110' :
                                  confirmDialog.type === 'warning' ? '#fbbf2410' : '#4ade8010',
                  color: confirmDialog.type === 'error' ? '#f87171' :
                        confirmDialog.type === 'warning' ? '#fbbf24' : '#4ade80'
                }}
              >
                {confirmDialog.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
