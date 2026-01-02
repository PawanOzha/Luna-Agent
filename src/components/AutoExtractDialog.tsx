/// <reference types="../global" />
import React from 'react';
import { FileArchive, Check, X, FolderOpen } from 'lucide-react';

export default function AutoExtractDialog() {
  const [currentRequest, setCurrentRequest] = React.useState<ExtractionRequest | null>(null);
  const [processing, setProcessing] = React.useState<boolean>(false);

  // Listen for extraction dialog events from main process
  React.useEffect(() => {
    const ipc = (window as any).ipcRenderer;
    if (!ipc) return;

    const handleShowDialog = (_event: any, request: ExtractionRequest) => {
      console.log('[Auto-Extract] Showing dialog for:', request.archive_name);
      setCurrentRequest(request);
      setProcessing(false);
    };

    ipc.on('auto-extract:show-dialog', handleShowDialog);

    return () => {
      ipc.off('auto-extract:show-dialog', handleShowDialog);
    };
  }, []);

  const handleApprove = async () => {
    if (!currentRequest || processing) return;

    setProcessing(true);
    try {
      const ipc = (window as any).ipcRenderer;
      const result = await ipc.autoExtract.approveFromDialog(currentRequest.id);

      if (result.success) {
        console.log('[Auto-Extract] Extraction approved and completed');
        setCurrentRequest(null);
      } else {
        console.error('[Auto-Extract] Extraction failed:', result.error);
        alert(`Extraction failed: ${result.error}`);
      }
    } catch (err) {
      console.error('[Auto-Extract] Failed to approve extraction:', err);
      alert(`Failed to approve extraction: ${(err as Error).message}`);
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!currentRequest || processing) return;

    setProcessing(true);
    try {
      const ipc = (window as any).ipcRenderer;
      await ipc.autoExtract.rejectFromDialog(currentRequest.id);
      console.log('[Auto-Extract] Extraction rejected');
      setCurrentRequest(null);
    } catch (err) {
      console.error('[Auto-Extract] Failed to reject extraction:', err);
    } finally {
      setProcessing(false);
    }
  };

  if (!currentRequest) {
    return null;
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[100]"
        style={{ backgroundColor: '#00000080' }}
      />

      {/* Dialog */}
      <div
        className="fixed z-[101] rounded-lg border overflow-hidden"
        style={{
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '480px',
          backgroundColor: '#1a1818',
          borderColor: '#d8e2dc20',
          color: '#d8e2dc',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
        }}
      >
        {/* Header */}
        <div className="p-6 border-b" style={{ borderColor: '#d8e2dc10' }}>
          <div className="flex items-start gap-4">
            <div
              className="p-3 rounded-lg"
              style={{ backgroundColor: '#3b82f620' }}
            >
              <FileArchive size={32} className="text-blue-400" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-semibold mb-1">⚡ Extract Archive?</h2>
              <p className="text-sm opacity-70">
                A .zip file was detected in your auto-extract folder
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Archive Info */}
          <div
            className="p-4 rounded-lg border"
            style={{ backgroundColor: '#ffffff05', borderColor: '#d8e2dc10' }}
          >
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <FileArchive size={16} className="text-blue-400 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs opacity-50 uppercase tracking-wide mb-0.5">
                    Archive File
                  </div>
                  <div className="font-medium truncate" title={currentRequest.archive_name}>
                    {currentRequest.archive_name}.zip
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <FolderOpen size={16} className="text-yellow-400 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs opacity-50 uppercase tracking-wide mb-0.5">
                    Extract Location
                  </div>
                  <div className="text-sm opacity-80 truncate" title={currentRequest.folder_path}>
                    {currentRequest.folder_path}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Warning */}
          <div
            className="p-3 rounded text-xs"
            style={{ backgroundColor: '#d8e2dc10', color: '#d8e2dc' }}
          >
            <div className="flex items-start gap-2">
              <div className="opacity-70">ℹ️</div>
              <div className="opacity-70">
                The archive will be extracted to a new folder with the same name in the location above.
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-6 pt-0 flex items-center gap-3">
          <button
            onClick={handleReject}
            disabled={processing}
            className="flex-1 px-4 py-3 rounded-lg font-medium transition-all border"
            style={{
              borderColor: '#d8e2dc20',
              backgroundColor: '#ffffff05',
              opacity: processing ? 0.5 : 1,
              cursor: processing ? 'not-allowed' : 'pointer',
            }}
          >
            <div className="flex items-center justify-center gap-2">
              <X size={18} />
              <span>Reject</span>
            </div>
          </button>

          <button
            onClick={handleApprove}
            disabled={processing}
            className="flex-1 px-4 py-3 rounded-lg font-medium transition-all border"
            style={{
              borderColor: '#22c55e40',
              backgroundColor: '#22c55e20',
              opacity: processing ? 0.5 : 1,
              cursor: processing ? 'not-allowed' : 'pointer',
            }}
          >
            <div className="flex items-center justify-center gap-2">
              <Check size={18} className="text-green-400" />
              <span>{processing ? 'Extracting...' : 'Extract'}</span>
            </div>
          </button>
        </div>
      </div>
    </>
  );
}
