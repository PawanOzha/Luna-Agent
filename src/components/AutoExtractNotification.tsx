/// <reference types="../global" />
import React from 'react';
import { FileArchive, Check, X } from 'lucide-react';

export default function AutoExtractNotification() {
  const [pendingRequests, setPendingRequests] = React.useState<ExtractionRequest[]>([]);

  // Load pending extraction requests (no polling - system notifications handle this now)
  // This component serves as a fallback UI if user dismisses system notifications
  React.useEffect(() => {
    const checkPending = async () => {
      try {
        const ipc = (window as any).ipcRenderer;
        const result = await ipc.autoExtract.getPending();
        if (result.success && result.data.requests) {
          setPendingRequests(result.data.requests);
        }
      } catch (err) {
        console.error('Failed to check pending extractions:', err);
      }
    };

    // Check once on mount
    checkPending();

    // Listen for worker connection to refresh
    const handleWorkerConnected = () => {
      checkPending();
    };

    const ipc = (window as any).ipcRenderer;
    if (ipc) {
      ipc.on('worker-connected', handleWorkerConnected);
      return () => {
        ipc.off('worker-connected', handleWorkerConnected);
      };
    }
  }, []);

  const handleApprove = async (requestId: string) => {
    try {
      const ipc = (window as any).ipcRenderer;
      const result = await ipc.autoExtract.approve(requestId);
      if (result.success) {
        console.log('Extraction approved:', result.data);
        // Remove from pending
        setPendingRequests(prev => prev.filter(r => r.id !== requestId));
      } else {
        console.error('Extraction failed:', result.error);
      }
    } catch (err) {
      console.error('Failed to approve extraction:', err);
    }
  };

  const handleReject = async (requestId: string) => {
    try {
      const ipc = (window as any).ipcRenderer;
      const result = await ipc.autoExtract.reject(requestId);
      if (result.success) {
        console.log('Extraction rejected');
        // Remove from pending
        setPendingRequests(prev => prev.filter(r => r.id !== requestId));
      }
    } catch (err) {
      console.error('Failed to reject extraction:', err);
    }
  };

  if (pendingRequests.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-[100] space-y-2">
      {pendingRequests.map((request) => (
        <div
          key={request.id}
          className="w-96 rounded-lg border shadow-lg overflow-hidden animate-slideIn"
          style={{
            backgroundColor: '#1a1818',
            borderColor: '#d8e2dc20',
            color: '#d8e2dc',
          }}
        >
          <style>{`
            @keyframes slideIn {
              from {
                transform: translateX(100%);
                opacity: 0;
              }
              to {
                transform: translateX(0);
                opacity: 1;
              }
            }
            .animate-slideIn {
              animation: slideIn 0.3s ease-out;
            }
          `}</style>

          <div className="p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded" style={{ backgroundColor: '#d8e2dc20' }}>
                <FileArchive size={24} className="text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm">Extract Archive?</div>
                <div className="text-xs opacity-70 mt-1 truncate" title={request.archive_name}>
                  {request.archive_name}.zip
                </div>
                <div className="text-xs opacity-50 mt-0.5 truncate" title={request.folder_path}>
                  {request.folder_path}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-4">
              <button
                onClick={() => handleApprove(request.id)}
                className="flex-1 px-3 py-2 rounded text-sm font-medium transition-all hover:bg-green-500/20 border"
                style={{ borderColor: '#22c55e40', backgroundColor: '#22c55e10' }}
              >
                <div className="flex items-center justify-center gap-2">
                  <Check size={16} className="text-green-400" />
                  <span>Extract</span>
                </div>
              </button>

              <button
                onClick={() => handleReject(request.id)}
                className="flex-1 px-3 py-2 rounded text-sm font-medium transition-all hover:bg-red-500/20 border"
                style={{ borderColor: '#ef444440', backgroundColor: '#ef444410' }}
              >
                <div className="flex items-center justify-center gap-2">
                  <X size={16} className="text-red-400" />
                  <span>Reject</span>
                </div>
              </button>
            </div>
          </div>

          <div className="px-4 py-2 text-xs opacity-50" style={{ backgroundColor: '#ffffff05' }}>
            Auto-extract folder detected .zip file
          </div>
        </div>
      ))}
    </div>
  );
}
