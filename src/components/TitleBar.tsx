import React from 'react';
import { Minus, Maximize2, Minimize2, X } from 'lucide-react';

export default function TitleBar() {
  const [isMaximized, setIsMaximized] = React.useState(false);
  const ipc = (window as any).ipcRenderer;

  React.useEffect(() => {
    const checkMaximized = async () => {
      const maximized = await ipc.windowControls.isMaximized();
      setIsMaximized(maximized);
    };
    checkMaximized();
  }, [ipc]);

  const handleMinimize = () => {
    ipc.windowControls.minimize();
  };

  const handleMaximize = async () => {
    await ipc.windowControls.maximize();
    const maximized = await ipc.windowControls.isMaximized();
    setIsMaximized(maximized);
  };

  const handleClose = () => {
    ipc.windowControls.close();
  };

  return (
    <div
      className="h-8 flex items-center justify-between px-4 select-none border-b"
      style={{
        backgroundColor: '#1a1818',
        borderColor: '#d8e2dc20',
        WebkitAppRegion: 'drag'
      } as React.CSSProperties}
    >
      <div className="text-xs opacity-70" style={{ color: '#d8e2dc' }}>
        Chat Application
      </div>

      <div
        className="flex items-center gap-2"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <button
          onClick={handleMinimize}
          className="px-2 py-1 hover:bg-gray-700 rounded transition-colors"
          title="Minimize"
        >
          <Minus size={14} style={{ color: '#d8e2dc' }} />
        </button>

        <button
          onClick={handleMaximize}
          className="px-2 py-1 hover:bg-gray-700 rounded transition-colors"
          title={isMaximized ? "Restore" : "Maximize"}
        >
          {isMaximized ? (
            <Minimize2 size={14} style={{ color: '#d8e2dc' }} />
          ) : (
            <Maximize2 size={14} style={{ color: '#d8e2dc' }} />
          )}
        </button>

        <button
          onClick={handleClose}
          className="px-2 py-1 hover:bg-red-600 rounded transition-colors"
          title="Close"
        >
          <X size={14} style={{ color: '#d8e2dc' }} />
        </button>
      </div>
    </div>
  );
}
