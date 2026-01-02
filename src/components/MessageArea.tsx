import React from 'react';
import { useSettings } from '../contexts/SettingsContext';

interface Message {
  text: string;
  sender: 'user' | 'ai';
  isLoading?: boolean;
}

interface MessageAreaProps {
  messages: Message[];
  input: string;
  setInput: (input: string) => void;
  onSend: () => void;
  messagesEndRef: React.RefObject<HTMLDivElement>;
  onTerminalToggle: (open: boolean) => void;
  onSuperTerminalToggle: (open: boolean) => void;
}

export default function MessageArea({
  messages,
  input,
  setInput,
  onSend,
  messagesEndRef,
  onTerminalToggle,
  onSuperTerminalToggle
}: MessageAreaProps) {
  const { devMode, defaultModel } = useSettings();

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const command = input.trim().toLowerCase();

      // Check for window control commands
      if (command === 'min') {
        setInput('');
        (window as any).ipcRenderer.window.minimize();
        return;
      }

      if (command === 'max') {
        setInput('');
        (window as any).ipcRenderer.window.maximize();
        return;
      }

      // Check if user typed "/super" to open full-screen TMUX terminal (Dev Mode only)
      if (command === '/super' && devMode) {
        setInput('');
        onSuperTerminalToggle(true);
        return;
      }

      // Check if user typed "tmx" to open split terminal (Dev Mode only)
      if (command === 'tmx' && devMode) {
        setInput('');
        onTerminalToggle(true);
        return;
      }

      // Normal chat mode
      onSend();
    }
  };


  return (
    <div className="flex flex-col h-full w-full">
      {/* Messages Area - Scrollable */}
      <div className="flex-1 flex flex-col items-center p-4 md:p-8 overflow-y-auto custom-scrollbar min-h-0">
        {messages.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-500 text-base md:text-lg text-center px-4">
              Start a new conversation
            </p>
          </div>
        ) : (
          <div className="w-full max-w-3xl space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-4 border ${msg.sender === 'user' ? 'ml-auto' : 'mr-auto'}`}
                style={{
                  backgroundColor: msg.sender === 'user' ? '#d8e2dc20' : '#d8e2dc10',
                  borderColor: msg.sender === 'user' ? '#d8e2dc40' : '#d8e2dc20',
                  maxWidth: '85%'
                }}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center" style={{
                    backgroundColor: msg.sender === 'user' ? '#d8e2dc' : '#a8b8ad',
                    color: '#131112'
                  }}>
                    {msg.sender === 'user' ? 'U' : 'AI'}
                  </div>
                  <div className="flex-1">
                    {msg.isLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="flex gap-1">
                          <div className="w-2 h-2 rounded-full bg-gray-400 animate-pulse" style={{ animationDelay: '0ms' }}></div>
                          <div className="w-2 h-2 rounded-full bg-gray-400 animate-pulse" style={{ animationDelay: '150ms' }}></div>
                          <div className="w-2 h-2 rounded-full bg-gray-400 animate-pulse" style={{ animationDelay: '300ms' }}></div>
                        </div>
                        <span className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>
                          AI is thinking...
                        </span>
                      </div>
                    ) : (
                      <p style={{ color: '#d8e2dc', whiteSpace: 'pre-wrap' }}>
                        {msg.text}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input Area - Fixed at Bottom of Chat Area */}
      <div className="flex-shrink-0 flex justify-center px-4 pb-4 pt-2">
        <div className="w-full max-w-3xl">
          <div className="rounded-lg p-2 md:p-2.5 border backdrop-blur-md" style={{
            backgroundColor: 'rgba(216, 226, 220, 0.15)',
            borderColor: '#d8e2dc30',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2)'
          }}>
            <div className="flex gap-2 items-center">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={`Ask ${defaultModel}...`}
                className="flex-1 bg-transparent outline-none placeholder-gray-500 text-sm px-3"
                style={{ color: '#d8e2dc' }}
              />
              <button
                onClick={onSend}
                className="px-4 py-1.5 rounded-md transition-colors font-medium text-sm whitespace-nowrap"
                style={{ backgroundColor: '#d8e2dc', color: '#131112' }}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
