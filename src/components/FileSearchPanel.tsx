/// <reference types="../global" />
import React from 'react';
import { Search, XCircle, File, HardDrive, Clock, AlertTriangle, RefreshCw, ExternalLink, FolderOpen, Folder } from 'lucide-react';

interface FileSearchPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type FilterType = 'all' | 'files' | 'folders';

export default function FileSearchPanel({ isOpen, onClose }: FileSearchPanelProps) {
  const [query, setQuery] = React.useState<string>('');
  const [results, setResults] = React.useState<FileSearchReport | null>(null);
  const [indexStatus, setIndexStatus] = React.useState<IndexStatusReport | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<FilterType>('all');
  const [showModeDialog, setShowModeDialog] = React.useState<boolean>(false);
  const [selectedFolder, setSelectedFolder] = React.useState<string | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Focus search input when panel opens
  React.useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  // Fetch index status on open
  React.useEffect(() => {
    if (isOpen) {
      fetchIndexStatus();
      const interval = setInterval(fetchIndexStatus, 10000); // Update every 10s
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  // Debounced search
  React.useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }

    const timeout = setTimeout(() => {
      performSearch(query);
    }, 300); // 300ms debounce

    return () => clearTimeout(timeout);
  }, [query]);

  const fetchIndexStatus = async () => {
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.fileSearch) {
        const result = await ipc.fileSearch.getIndexStatus();
        if (result.success && result.data) {
          setIndexStatus(result.data);
        }
      }
    } catch (err) {
      console.error('Failed to fetch index status:', err);
    }
  };

  const performSearch = async (searchQuery: string) => {
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const ipc = (window as any).ipcRenderer;
      if (ipc && ipc.fileSearch) {
        const result = await ipc.fileSearch.search(searchQuery);
        if (result.success && result.data) {
          setResults(result.data);
        } else {
          setError(result.error || 'Search failed');
        }
      }
    } catch (err) {
      console.error('Failed to search:', err);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenFile = async (path: string) => {
    try {
      const ipc = (window as any).ipcRenderer;
      await ipc.fileSearch.openFile(path);
    } catch (err) {
      console.error('Failed to open file:', err);
    }
  };

  const handleShowInExplorer = async (path: string) => {
    try {
      const ipc = (window as any).ipcRenderer;
      await ipc.fileSearch.showInExplorer(path);
    } catch (err) {
      console.error('Failed to show in explorer:', err);
    }
  };

  const handleReindex = async () => {
    try {
      const ipc = (window as any).ipcRenderer;
      const result = await ipc.fileSearch.triggerReindex();
      if (result.success) {
        fetchIndexStatus();
      }
    } catch (err) {
      console.error('Failed to trigger reindex:', err);
    }
  };

  const handleEnableAutoExtract = (folderPath: string) => {
    setSelectedFolder(folderPath);
    setShowModeDialog(true);
  };

  const handleConfirmMode = async (mode: 'ask' | 'auto') => {
    if (!selectedFolder) return;

    try {
      const ipc = (window as any).ipcRenderer;
      const result = await ipc.autoExtract.addFolder(selectedFolder, mode);
      if (result.success) {
        console.log(`✅ Auto-extract ${mode} mode enabled for:`, selectedFolder);
        console.log('📢 System notifications will show for new ZIP files');
        // Note: Electron main process now handles:
        // - Scanning for existing ZIPs in the folder
        // - Starting periodic notification checking
        // - Showing system notifications for pending extractions
      } else {
        console.error('Failed to enable auto-extract:', result.error);
      }
    } catch (err) {
      console.error('Failed to enable auto-extract:', err);
    } finally {
      setShowModeDialog(false);
      setSelectedFolder(null);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp * 1000).toLocaleDateString();
  };

  const getFileIcon = (fileType: string) => {
    if (fileType === 'Folder') {
      return <Folder size={16} className="text-yellow-400" />;
    }
    return <File size={16} className="text-blue-400" />;
  };

  // Filter results based on selected filter
  const filteredResults = React.useMemo(() => {
    if (!results) return null;

    let filtered = results.results;
    if (filter === 'files') {
      filtered = results.results.filter(f => f.file_type !== 'Folder');
    } else if (filter === 'folders') {
      filtered = results.results.filter(f => f.file_type === 'Folder');
    }

    return {
      ...results,
      results: filtered,
      total_matches: filtered.length
    };
  }, [results, filter]);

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
        {/* Custom Scrollbar Styles */}
        <style>{`
          .file-search-scrollbar::-webkit-scrollbar {
            width: 8px;
          }
          .file-search-scrollbar::-webkit-scrollbar-track {
            background: transparent;
            margin: 8px 0;
          }
          .file-search-scrollbar::-webkit-scrollbar-thumb {
            background: #d8e2dc40;
            border-radius: 4px;
            border: 2px solid transparent;
            background-clip: padding-box;
          }
          .file-search-scrollbar::-webkit-scrollbar-thumb:hover {
            background: #d8e2dc60;
            background-clip: padding-box;
          }
        `}</style>

        {/* Header */}
        <div className="p-4 border-b flex-shrink-0" style={{ borderColor: '#d8e2dc20' }}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Search size={20} className="text-blue-400" />
              <h2 className="text-lg font-semibold">File Search</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/10 rounded transition-colors"
            >
              <XCircle size={20} />
            </button>
          </div>

          {/* Search Input */}
          <div className="relative">
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search files and folders by name..."
              className="w-full px-3 py-2 pr-10 rounded border bg-transparent outline-none"
              style={{
                borderColor: '#d8e2dc40',
                color: '#d8e2dc',
              }}
            />
            {loading && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2" style={{ borderColor: '#d8e2dc' }} />
              </div>
            )}
          </div>

          {/* Filter Buttons */}
          <div className="flex items-center gap-2 mt-3">
            <span className="text-xs opacity-70">Show:</span>
            <div className="flex gap-1">
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1 rounded text-xs transition-all ${
                  filter === 'all'
                    ? 'bg-blue-500/20 border border-blue-500/50 text-blue-400'
                    : 'bg-white/5 border border-transparent hover:bg-white/10'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilter('files')}
                className={`px-3 py-1 rounded text-xs transition-all flex items-center gap-1 ${
                  filter === 'files'
                    ? 'bg-blue-500/20 border border-blue-500/50 text-blue-400'
                    : 'bg-white/5 border border-transparent hover:bg-white/10'
                }`}
              >
                <File size={12} />
                Files
              </button>
              <button
                onClick={() => setFilter('folders')}
                className={`px-3 py-1 rounded text-xs transition-all flex items-center gap-1 ${
                  filter === 'folders'
                    ? 'bg-blue-500/20 border border-blue-500/50 text-blue-400'
                    : 'bg-white/5 border border-transparent hover:bg-white/10'
                }`}
              >
                <Folder size={12} />
                Folders
              </button>
            </div>
          </div>

          {/* Index Status */}
          {indexStatus && (
            <div className="mt-3 p-2 rounded text-xs" style={{ backgroundColor: '#ffffff05' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HardDrive size={12} className="text-green-400" />
                  <span className="opacity-70">
                    {indexStatus.stats.total_files.toLocaleString()} files indexed
                  </span>
                </div>
                {indexStatus.stats.is_indexing ? (
                  <span className="flex items-center gap-1 text-yellow-400">
                    <RefreshCw size={12} className="animate-spin" />
                    Indexing...
                  </span>
                ) : (
                  <button
                    onClick={handleReindex}
                    className="p-1 hover:bg-white/10 rounded transition-colors"
                    title="Trigger re-index"
                  >
                    <RefreshCw size={12} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="p-4 overflow-y-auto file-search-scrollbar flex-1">
          {!query.trim() && !results && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Search size={48} className="opacity-20 mb-4" />
              <p className="opacity-70 text-sm">Start typing to search files and folders</p>
              <p className="opacity-50 text-xs mt-2">
                {indexStatus && `${indexStatus.stats.total_files.toLocaleString()} items ready to search`}
              </p>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-4 rounded bg-red-500/10 border border-red-500/20 text-red-400">
              <AlertTriangle size={20} />
              <span>{error}</span>
            </div>
          )}

          {filteredResults && (
            <div className="space-y-2">
              {/* Search Stats */}
              <div className="text-xs opacity-70 mb-3">
                Found {filteredResults.total_matches.toLocaleString()} results in {filteredResults.search_time_ms}ms
                {filter !== 'all' && (
                  <span className="ml-2 text-blue-400">
                    (filtered: {filter})
                  </span>
                )}
              </div>

              {/* Results List */}
              {filteredResults.results.map((file, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded border transition-colors hover:bg-white/5 cursor-pointer group"
                  style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff03' }}
                  onDoubleClick={() => {
                    if (file.file_type === 'Folder') {
                      handleShowInExplorer(file.path);
                    } else {
                      handleOpenFile(file.path);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (file.file_type === 'Folder') {
                      handleEnableAutoExtract(file.path);
                    } else {
                      handleShowInExplorer(file.path);
                    }
                  }}
                >
                  <div className="flex items-start gap-2">
                    {getFileIcon(file.file_type)}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{file.name}</div>
                      <div className="text-xs opacity-50 truncate mt-0.5" title={file.path}>
                        {file.parent_dir}
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-xs opacity-70">
                        {file.file_type !== 'Folder' && (
                          <>
                            <span>{formatFileSize(file.size_bytes)}</span>
                            <span className="opacity-50">|</span>
                          </>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock size={10} />
                          {formatDate(file.modified)}
                        </span>
                        {file.file_type && (
                          <>
                            <span className="opacity-50">|</span>
                            <span className="uppercase">{file.file_type}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (file.file_type === 'Folder') {
                            handleShowInExplorer(file.path);
                          } else {
                            handleOpenFile(file.path);
                          }
                        }}
                        className="p-1 hover:bg-white/10 rounded transition-colors"
                        title={file.file_type === 'Folder' ? 'Open folder' : 'Open file'}
                      >
                        <ExternalLink size={14} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShowInExplorer(file.path);
                        }}
                        className="p-1 hover:bg-white/10 rounded transition-colors"
                        title="Show in Explorer"
                      >
                        <FolderOpen size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {filteredResults.results.length === 0 && (
                <div className="p-8 text-center text-sm opacity-50">
                  No {filter === 'all' ? 'items' : filter} found matching "{query}"
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t flex-shrink-0 text-xs opacity-70" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
          <div className="flex items-center justify-between">
            <span>Double-click to open, right-click folder for auto-extract</span>
            {filteredResults && (
              <span>{filteredResults.search_time_ms}ms</span>
            )}
          </div>
        </div>
      </div>

      {/* Mode Selection Dialog */}
      {showModeDialog && (
        <>
          <div
            className="fixed inset-0 z-[60]"
            style={{ backgroundColor: '#00000080' }}
            onClick={() => setShowModeDialog(false)}
          />
          <div
            className="fixed z-[70] rounded-lg border overflow-hidden"
            style={{
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '420px',
              backgroundColor: '#1a1818',
              borderColor: '#d8e2dc20',
              color: '#d8e2dc',
            }}
          >
            <div className="p-4 border-b" style={{ borderColor: '#d8e2dc20' }}>
              <h3 className="text-lg font-semibold">⚡ Enable Auto-Extract</h3>
              <p className="text-sm opacity-70 mt-1">
                Choose how to handle .zip files in this folder
              </p>
            </div>

            <div className="p-4 space-y-3">
              <button
                onClick={() => handleConfirmMode('auto')}
                className="w-full p-4 rounded border text-left transition-all hover:bg-white/5"
                style={{ borderColor: '#d8e2dc40', backgroundColor: '#ffffff03' }}
              >
                <div className="flex items-start gap-3">
                  <div className="text-2xl">⚡</div>
                  <div className="flex-1">
                    <div className="font-semibold">Auto Extract</div>
                    <div className="text-xs opacity-70 mt-1">
                      Automatically extract .zip files without asking. Fast and hands-free.
                    </div>
                  </div>
                </div>
              </button>

              <button
                onClick={() => handleConfirmMode('ask')}
                className="w-full p-4 rounded border text-left transition-all hover:bg-white/5"
                style={{ borderColor: '#d8e2dc40', backgroundColor: '#ffffff03' }}
              >
                <div className="flex items-start gap-3">
                  <div className="text-2xl">❓</div>
                  <div className="flex-1">
                    <div className="font-semibold">Ask First</div>
                    <div className="text-xs opacity-70 mt-1">
                      Show notification asking for confirmation before extracting. More control.
                    </div>
                  </div>
                </div>
              </button>
            </div>

            <div className="p-3 border-t flex justify-end" style={{ borderColor: '#d8e2dc20', backgroundColor: '#ffffff05' }}>
              <button
                onClick={() => setShowModeDialog(false)}
                className="px-4 py-2 rounded text-sm hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
