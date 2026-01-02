import { useEffect, useRef, useState } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

interface TerminalProps {
  onClose?: () => void;
  isTmux?: boolean;
  isFullScreen?: boolean;
  showBorder?: boolean;
}

interface TerminalPane {
  id: string;
  terminalRef: HTMLDivElement | null;
  xtermInstance: XTerm | null;
  fitAddon: FitAddon | null;
}

// Second Terminal Pane Component - Shares same session (mirrored view)
function Terminal2ndPane({ isTmux, mainTermRef }: { isTmux: boolean; mainTermRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div
      className="flex items-center justify-center h-full"
      style={{
        backgroundColor: '#000000',
        color: '#00ff00',
        padding: '20px',
        textAlign: 'center'
      }}
    >
      <div>
        <div style={{ fontSize: '48px', marginBottom: '20px' }}>━━ ┃┃</div>
        <div style={{ fontSize: '18px', marginBottom: '10px', fontWeight: 'bold' }}>
          Multiple Terminal Sessions
        </div>
        <div style={{ fontSize: '14px', color: '#808080', maxWidth: '400px', lineHeight: '1.6' }}>
          Split panes require backend support for multiple terminal sessions.
          <br /><br />
          Currently, you can use a single full-screen terminal.
          <br /><br />
          To enable multiple sessions, the Electron backend needs to be updated to support multiple node-pty instances.
        </div>
        <div style={{ fontSize: '12px', color: '#005f00', marginTop: '20px' }}>
          Click the split buttons again to return to single pane
        </div>
      </div>
    </div>
  );
}

export default function Terminal({ onClose, isTmux = false, isFullScreen = false, showBorder = true }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shellName, setShellName] = useState<string>(isTmux ? 'PowerShell' : 'Terminal');
  const [currentTime, setCurrentTime] = useState<string>(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const [splitLayout, setSplitLayout] = useState<'single' | 'horizontal' | 'vertical'>('single');
  const [panes, setPanes] = useState<TerminalPane[]>([]);
  const isInitializedRef = useRef(false); // Track if terminal has been initialized
  const isMountedRef = useRef(true); // Track if component is mounted
  const tmuxStartedRef = useRef(false); // Track if tmux has been started
  const commandBufferRef = useRef<string>(''); // Buffer for detecting commands

  // Update clock every second for TMUX status bar
  useEffect(() => {
    if (isTmux) {
      const timer = setInterval(() => {
        setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [isTmux]);

  // Handle split pane controls - Toggle between single and split
  const handleSplitHorizontal = () => {
    if (isTmux) {
      setSplitLayout(splitLayout === 'horizontal' ? 'single' : 'horizontal');
    }
  };

  const handleSplitVertical = () => {
    if (isTmux) {
      setSplitLayout(splitLayout === 'vertical' ? 'single' : 'vertical');
    }
  };

  useEffect(() => {
    // Prevent double-initialization in React StrictMode
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;
    isMountedRef.current = true;

    if (!terminalRef.current) return;

    // Create terminal instance with TMUX-style theme if needed
    const term = new XTerm({
      cursorBlink: true,
      fontSize: isFullScreen ? 15 : 14,
      fontFamily: 'Consolas, "Courier New", monospace',
      theme: isTmux ? {
        // TMUX-style dark theme
        background: '#000000',
        foreground: '#ffffff',
        cursor: '#00ff00',
        cursorAccent: '#000000',
        black: '#000000',
        red: '#ff0000',
        green: '#00ff00',
        yellow: '#ffff00',
        blue: '#0000ff',
        magenta: '#ff00ff',
        cyan: '#00ffff',
        white: '#ffffff',
        brightBlack: '#808080',
        brightRed: '#ff8080',
        brightGreen: '#80ff80',
        brightYellow: '#ffff80',
        brightBlue: '#8080ff',
        brightMagenta: '#ff80ff',
        brightCyan: '#80ffff',
        brightWhite: '#ffffff'
      } : {
        // Regular terminal theme
        background: '#0c0c0c',
        foreground: '#cccccc',
        cursor: '#ffffff',
        black: '#0c0c0c',
        red: '#c50f1f',
        green: '#13a10e',
        yellow: '#c19c00',
        blue: '#0037da',
        magenta: '#881798',
        cyan: '#3a96dd',
        white: '#cccccc',
        brightBlack: '#767676',
        brightRed: '#e74856',
        brightGreen: '#16c60c',
        brightYellow: '#f9f1a5',
        brightBlue: '#3b78ff',
        brightMagenta: '#b4009e',
        brightCyan: '#61d6d6',
        brightWhite: '#f2f2f2'
      },
      rows: isFullScreen ? 40 : 30,
      cols: isFullScreen ? 120 : 80,
      // Disable local echo to prevent duplicate text - the shell will echo
      disableStdin: false,
      convertEol: true,
      // Scrollback settings for proper clear screen behavior
      scrollback: 10000,
      // Allow window title changes
      allowWindowTitleChange: true,
      // Enable smooth scrolling
      smoothScrollDuration: 100
    });

    // Create fit addon
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    // Open terminal in the container
    term.open(terminalRef.current);
    fitAddon.fit();

    // Save refs
    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Listen for terminal output
    const handleData = (_event: any, data: string) => {
      if (isMountedRef.current) {
        term.write(data);

        // Detect clear screen sequences and clear scrollback
        // PowerShell 'cls' sends: ESC[2J (clear screen) + ESC[H (cursor home)
        if (data.includes('\x1b[2J') || data.includes('\x1b[3J')) {
          // Clear the scrollback buffer for a proper clear
          term.clear();
          // Scroll to the bottom
          term.scrollToBottom();
        }

        // TMUX-style interface is built-in, no need to execute external tmux command
      }
    };

    // Listen for terminal errors
    const handleError = (_event: any, message: string) => {
      if (isMountedRef.current) {
        term.writeln(`\r\n\x1b[1;31m${message}\x1b[0m\r\n`);
        setError(message);
      }
    };

    // Listen for terminal exit - auto-close terminal on exit
    const handleExit = (_event: any, { exitCode, signal }: any) => {
      if (isMountedRef.current) {
        // Auto-close terminal when shell exits (user typed 'exit')
        if (onClose) {
          setTimeout(() => {
            onClose();
          }, 100); // Small delay to allow cleanup
        } else {
          term.writeln(`\r\n\x1b[1;33mTerminal exited (code: ${exitCode}, signal: ${signal})\x1b[0m\r\n`);
          setError('Terminal session ended');
        }
      }
    };

    // Register listeners before starting terminal
    (window as any).ipcRenderer.on('terminal:data', handleData);
    (window as any).ipcRenderer.on('terminal:error', handleError);
    (window as any).ipcRenderer.on('terminal:exit', handleExit);

    // Handle terminal input
    const dataDisposable = term.onData((data) => {
      if (!error && isMountedRef.current) {
        // Check for Enter key (carriage return)
        if (data === '\r') {
          const command = commandBufferRef.current.trim().toLowerCase();

          // Check for window control commands
          if (command === 'min') {
            commandBufferRef.current = '';
            (window as any).ipcRenderer.window.minimize();
            term.write('\r\n'); // Move to next line
            return;
          }

          if (command === 'max') {
            commandBufferRef.current = '';
            (window as any).ipcRenderer.window.maximize();
            term.write('\r\n'); // Move to next line
            return;
          }

          // Not a special command, clear buffer and send to shell
          commandBufferRef.current = '';
        } else if (data === '\x7f' || data === '\b') {
          // Backspace - remove last character from buffer
          commandBufferRef.current = commandBufferRef.current.slice(0, -1);
        } else if (data >= ' ' && data <= '~') {
          // Printable character - add to buffer
          commandBufferRef.current += data;
        }

        // Send data to shell
        (window as any).ipcRenderer.terminal.write(data);
      }
    });

    // Handle window resize
    const handleResize = () => {
      if (isMountedRef.current) {
        fitAddon.fit();
        const dimensions = fitAddon.proposeDimensions();
        if (dimensions) {
          (window as any).ipcRenderer.terminal.resize(dimensions.cols, dimensions.rows);
        }
      }
    };

    window.addEventListener('resize', handleResize);

    // Handle ESC key to exit full-screen mode
    const handleEscKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen && onClose) {
        onClose();
      }
    };

    if (isFullScreen) {
      window.addEventListener('keydown', handleEscKey);
    }

    // Start terminal session
    (window as any).ipcRenderer.terminal.start().then((response: any) => {
      if (!isMountedRef.current) return; // Don't process if component unmounted

      if (!response.success) {
        term.writeln('\r\n\x1b[1;31mFailed to start terminal session\x1b[0m\r\n');
        term.writeln(`\x1b[1;31mError: ${response.error}\x1b[0m\r\n`);
        setError(response.error);
        return;
      }

      // Set shell name if provided
      if (response.shell) {
        setShellName(response.shell);
      }
    });

    // Cleanup on unmount - only runs when component actually unmounts
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('resize', handleResize);
      if (isFullScreen) {
        window.removeEventListener('keydown', handleEscKey);
      }
      dataDisposable.dispose();
      (window as any).ipcRenderer.removeAllListeners('terminal:data');
      (window as any).ipcRenderer.removeAllListeners('terminal:error');
      (window as any).ipcRenderer.removeAllListeners('terminal:exit');
      (window as any).ipcRenderer.terminal.stop();
      term.dispose();
    };
  }, [isFullScreen, onClose]); // Include dependencies

  const handleRestart = () => {
    setError(null);
    // Force re-render by updating a dependency
    window.location.reload();
  };

  return (
    <div
      className="flex flex-col h-full overflow-hidden"
      style={{
        backgroundColor: '#000000',
        boxShadow: isFullScreen ? 'none' : '0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2)',
        borderRadius: isFullScreen ? '0' : '0.5rem',
        border: isTmux ? '1px solid #00ff00' : 'none'
      }}
    >
      {/* TMUX-Style Header - Only show if full screen */}
      {isFullScreen && (
        <div
          className="flex items-center justify-end px-3 py-1.5 border-b"
          style={{
            backgroundColor: '#1a1a1a',
            borderColor: isTmux ? '#00ff00' : '#333333'
          }}
        >
          <button
            onClick={onClose}
            className="px-3 py-1 text-xs rounded transition-colors font-medium"
            style={{
              backgroundColor: '#dc2626',
              color: '#ffffff'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#b91c1c'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#dc2626'}
          >
            ✕ Exit (ESC)
          </button>
        </div>
      )}

      {/* Terminal Container with TMUX-style border */}
      <div
        className="flex-1 relative"
        style={{
          backgroundColor: isTmux ? '#000000' : '#0c0c0c',
          border: (isTmux && !isFullScreen && showBorder) ? '1px solid #00ff00' : 'none'
        }}
      >
        {/* Split Layout Container */}
        {isTmux && splitLayout !== 'single' ? (
          <div className={`flex h-full ${splitLayout === 'horizontal' ? 'flex-col' : 'flex-row'}`}>
            {/* Pane 1 */}
            <div
              className="relative"
              style={{
                flex: 1,
                borderRight: splitLayout === 'vertical' ? '1px solid #00ff00' : 'none',
                borderBottom: splitLayout === 'horizontal' ? '1px solid #00ff00' : 'none'
              }}
            >
              <div
                ref={terminalRef}
                className="absolute inset-0"
                style={{ padding: '4px' }}
              />
            </div>

            {/* Pane 2 - Placeholder (needs backend support) */}
            <div
              className="relative"
              style={{ flex: 1 }}
            >
              <Terminal2ndPane isTmux={isTmux} mainTermRef={terminalRef} />
            </div>
          </div>
        ) : (
          /* Single Pane */
          <div
            ref={terminalRef}
            className="absolute inset-0"
            style={{
              padding: isTmux ? '4px' : '8px'
            }}
          />
        )}
      </div>

      {/* TMUX-Style Status Bar */}
      {isTmux && (
        <div
          className="flex items-center justify-between px-3 py-1 text-xs font-mono border-t"
          style={{
            backgroundColor: '#00af00',
            color: '#000000',
            borderColor: '#00ff00',
            fontWeight: 'bold'
          }}
        >
          <div className="flex items-center gap-4">
            <span>[0] 0:PowerShell*</span>
            <span style={{ color: '#005f00' }}>|</span>
            <span>{currentTime}</span>
            <span style={{ color: '#005f00' }}>|</span>
            {/* Split Controls */}
            <button
              onClick={handleSplitHorizontal}
              className="px-2 py-0.5 rounded transition-colors"
              style={{
                backgroundColor: splitLayout === 'horizontal' ? '#005f00' : 'transparent',
                color: splitLayout === 'horizontal' ? '#00ff00' : '#000000',
                border: '1px solid #005f00'
              }}
              title="Split Horizontal"
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#005f00'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = splitLayout === 'horizontal' ? '#005f00' : 'transparent'; }}
            >
              ━━
            </button>
            <button
              onClick={handleSplitVertical}
              className="px-2 py-0.5 rounded transition-colors"
              style={{
                backgroundColor: splitLayout === 'vertical' ? '#005f00' : 'transparent',
                color: splitLayout === 'vertical' ? '#00ff00' : '#000000',
                border: '1px solid #005f00'
              }}
              title="Split Vertical"
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#005f00'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = splitLayout === 'vertical' ? '#005f00' : 'transparent'; }}
            >
              ┃┃
            </button>
          </div>
          <div className="flex items-center gap-2">
            {error ? (
              <span style={{ color: '#dc2626', backgroundColor: '#fee2e2', padding: '2px 6px', borderRadius: '2px' }}>
                DISCONNECTED
              </span>
            ) : (
              <>
                <span>"{shellName}"</span>
                {isFullScreen && (
                  <>
                    <span style={{ color: '#005f00' }}>|</span>
                    <span>FULL SCREEN</span>
                  </>
                )}
                <span style={{ color: '#005f00' }}>|</span>
                <span>{splitLayout === 'horizontal' ? '━━ 2 panes' : splitLayout === 'vertical' ? '┃┃ 2 panes' : '1 pane'}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Regular Terminal Header - Only for non-TMUX or non-fullscreen */}
      {!isTmux && !isFullScreen && (
        <div className="flex items-center justify-between px-4 py-2 border-b" style={{
          backgroundColor: '#1e1e1e',
          borderColor: '#333333'
        }}>
          <div className="flex items-center gap-2">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke={error ? '#ef4444' : '#10b981'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="4 17 10 11 4 5"></polyline>
              <line x1="12" y1="19" x2="20" y2="19"></line>
            </svg>
            <span className="text-sm" style={{ color: '#cccccc' }}>
              {shellName} {error ? '(Disconnected)' : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {error && (
              <button
                onClick={handleRestart}
                className="px-3 py-1 text-xs rounded bg-blue-600 hover:bg-blue-700 transition-colors"
                style={{ color: '#ffffff' }}
              >
                Restart
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="px-3 py-1 text-xs rounded hover:bg-gray-700 transition-colors"
                style={{ color: '#cccccc' }}
              >
                Close
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
