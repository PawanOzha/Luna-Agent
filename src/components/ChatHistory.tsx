import React from 'react';
import { ChevronDown } from 'lucide-react';

interface ChatHistoryItem {
  id: number;
  title: string;
  preview: string;
}

interface ChatHistoryProps {
  isOpen: boolean;
  onClose: () => void;
  chatHistory: ChatHistoryItem[];
  showScrollIndicator: boolean;
  chatHistoryRef: React.RefObject<HTMLDivElement>;
}

export default function ChatHistory({
  isOpen,
  onClose,
  chatHistory,
  showScrollIndicator,
  chatHistoryRef
}: ChatHistoryProps) {
  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop - excludes title bar (h-8 = 32px) and bottom bar (h-6 = 24px) */}
      <div
        className="fixed left-0 right-0 z-40"
        style={{
          top: '32px',
          bottom: '24px',
          backgroundColor: 'rgba(19, 17, 18, 0.95)'
        }}
        onClick={onClose}
      />

      {/* Chat Items - Full width for chat history */}
      <div
        className="fixed left-16 z-50"
        style={{
          top: '32px',
          bottom: '24px',
          width: '280px'
        }}
      >
        <div
          ref={chatHistoryRef}
          className="h-full overflow-y-auto hide-scrollbar p-4"
        >
          <div className="space-y-3">
            {chatHistory.map((chat) => (
              <button
                key={chat.id}
                onClick={() => {
                  // Load chat logic here
                  onClose();
                }}
                className="chat-item w-full p-3 text-left rounded-lg transition-all duration-200"
                style={{
                  backgroundColor: '#d8e2dc20',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid #d8e2dc30'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#d8e2dc30';
                  e.currentTarget.style.transform = 'translateX(4px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#d8e2dc20';
                  e.currentTarget.style.transform = 'translateX(0)';
                }}
              >
                <p className="font-medium mb-1 truncate" style={{ color: '#d8e2dc' }}>{chat.title}</p>
                <p className="text-sm opacity-70 truncate" style={{ color: '#d8e2dc' }}>{chat.preview}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Scroll indicator at bottom */}
        {showScrollIndicator && (
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none bounce-arrow"
          >
            <ChevronDown size={20} style={{ color: '#d8e2dc' }} />
          </div>
        )}
      </div>
    </>
  );
}
