import { Plus, MessageSquare, Settings, Terminal } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';

interface SidebarProps {
  isChatHistoryOpen: boolean;
  setIsChatHistoryOpen: (open: boolean) => void;
  onNewChat: () => void;
  onSettingsClick: () => void;
  onTerminalClick: () => void;
}

export default function Sidebar({
  isChatHistoryOpen,
  setIsChatHistoryOpen,
  onNewChat,
  onSettingsClick,
  onTerminalClick
}: SidebarProps) {
  const { devMode } = useSettings();

  const allSidebarItems = [
    { icon: Plus, label: 'New Chat', action: onNewChat },
    { icon: MessageSquare, label: 'Messages', action: () => setIsChatHistoryOpen(!isChatHistoryOpen) },
    { icon: Terminal, label: 'Terminal', action: onTerminalClick, devOnly: true },
  ];

  // Filter items based on dev mode
  const sidebarItems = allSidebarItems.filter(item => !item.devOnly || devMode);

  return (
    <div
      className={`w-16 flex-shrink-0 flex flex-col border-r relative ${isChatHistoryOpen ? 'z-50' : 'z-10'}`}
      style={{ backgroundColor: '#131112', borderColor: '#d8e2dc20' }}
    >
      <style>{`
        .sidebar-icon {
          transition: background-color 0.2s ease;
          position: relative;
        }

        .sidebar-icon:hover {
          background-color: rgba(216, 226, 220, 0.1) !important;
        }

        .sidebar-icon:active {
          background-color: rgba(216, 226, 220, 0.2) !important;
        }

        .sidebar-icon-active {
          background-color: #d8e2dc !important;
        }

        .sidebar-icon-active:hover {
          background-color: #e8f2ec !important;
        }
      `}</style>

      <div className="flex flex-col items-center py-4 gap-2 flex-1">
        {sidebarItems.map((item, idx) => (
          <div key={idx} className="relative group">
            <button
              onClick={item.action}
              className={`sidebar-icon p-2 rounded-lg flex items-center justify-center ${
                item.label === 'New Chat' ? 'sidebar-icon-active' : ''
              }`}
              style={{
                backgroundColor: item.label === 'New Chat' ? '#d8e2dc' : 'transparent'
              }}
            >
              <item.icon
                size={20}
                style={{ color: item.label === 'New Chat' ? '#131112' : '#d8e2dc' }}
              />
            </button>

            {/* Tooltip - Hidden when chat history is open */}
            {!isChatHistoryOpen && (
              <div
                className="absolute left-full ml-2 px-2 py-1 rounded bg-gray-900 text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200"
                style={{
                  top: '50%',
                  transform: 'translateY(-50%)',
                  zIndex: 1000
                }}
              >
                {item.label}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Settings Icon at Bottom */}
      <div className="flex flex-col items-center py-4" style={{ borderTop: '1px solid #d8e2dc20' }}>
        <div className="relative group">
          <button
            onClick={onSettingsClick}
            className="sidebar-icon p-2 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'transparent' }}
          >
            <Settings size={20} style={{ color: '#d8e2dc' }} />
          </button>

          {/* Tooltip - Hidden when chat history is open */}
          {!isChatHistoryOpen && (
            <div
              className="absolute left-full ml-2 px-2 py-1 rounded bg-gray-900 text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200"
              style={{
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 1000
              }}
            >
              Settings
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
