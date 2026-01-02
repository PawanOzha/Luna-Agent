import React from 'react';
import TitleBar from './components/TitleBar';
import Sidebar from './components/Sidebar';
import ChatHistory from './components/ChatHistory';
import MessageArea from './components/MessageArea';
import StatusBar from './components/StatusBar';
import MicPanel from './components/MicPanel';
import AudioOutputPanel from './components/AudioOutputPanel';
import ProcessPanel from './components/ProcessPanel';
import PortMonitorPanel from './components/PortMonitorPanel';
import NetworkPanel from './components/NetworkPanel';
import FileSearchPanel from './components/FileSearchPanel';
import Terminal from './components/Terminal';
import Settings from './components/Settings';
import AutoExtractDialog from './components/AutoExtractDialog';
import { SettingsProvider, useSettings } from './contexts/SettingsContext';

interface Message {
  text: string;
  sender: 'user' | 'ai';
  isLoading?: boolean;
  id?: number;
}

interface ChatHistoryItem {
  id: number;
  title: string;
  preview: string;
}

// GSAP animations will be handled with CSS transitions instead
function AppContent() {
  const { defaultModel } = useSettings();
  const [isChatHistoryOpen, setIsChatHistoryOpen] = React.useState(false);
  const [isMicPanelOpen, setIsMicPanelOpen] = React.useState(false);
  const [isAudioPanelOpen, setIsAudioPanelOpen] = React.useState(false);
  const [isProcessPanelOpen, setIsProcessPanelOpen] = React.useState(false);
  const [isPortPanelOpen, setIsPortPanelOpen] = React.useState(false);
  const [isNetworkPanelOpen, setIsNetworkPanelOpen] = React.useState(false);
  const [isFileSearchPanelOpen, setIsFileSearchPanelOpen] = React.useState(false);
  const [isTerminalOpen, setIsTerminalOpen] = React.useState(false);
  const [isSuperTerminalOpen, setIsSuperTerminalOpen] = React.useState(false);
  const [isMainTerminalOpen, setIsMainTerminalOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState('');
  const [showScrollIndicator, setShowScrollIndicator] = React.useState(true);
  const chatHistoryRef = React.useRef<HTMLDivElement>(null);
  const [chatHistory, setChatHistory] = React.useState<ChatHistoryItem[]>([]);
  const [currentConversationId, setCurrentConversationId] = React.useState<number | null>(null);
  const [_conversations, setConversations] = React.useState<Conversation[]>([]); // Reserved for future conversation selection
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  React.useEffect(() => {
    scrollToBottom();
  }, [messages]);

  React.useEffect(() => {
    const handleScroll = () => {
      if (chatHistoryRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = chatHistoryRef.current;
        const isAtBottom = scrollHeight - scrollTop - clientHeight < 10;
        setShowScrollIndicator(!isAtBottom && scrollHeight > clientHeight);
      }
    };

    const ref = chatHistoryRef.current;
    if (ref && isChatHistoryOpen) {
      // Check if content overflows
      const { scrollHeight, clientHeight } = ref;
      setShowScrollIndicator(scrollHeight > clientHeight);

      ref.addEventListener('scroll', handleScroll);
    }

    return () => {
      if (ref) {
        ref.removeEventListener('scroll', handleScroll);
      }
    };
  }, [isChatHistoryOpen, chatHistory]);

  // Load conversations from database on startup
  React.useEffect(() => {
    const loadConversations = async () => {
      try {
        const ipc = (window as any).ipcRenderer;
        if (ipc && ipc.database) {
          const result = await ipc.database.getConversations();
          if (result.success && result.data) {
            setConversations(result.data);

            // Convert to ChatHistoryItem format
            const historyItems: ChatHistoryItem[] = result.data.map((conv: Conversation) => ({
              id: conv.id,
              title: conv.title,
              preview: `${conv.message_count} messages`
            }));
            setChatHistory(historyItems);
          }
        }
      } catch (error) {
        console.error('Failed to load conversations:', error);
      }
    };

    loadConversations();
  }, []);

  // Load messages when conversation changes
  React.useEffect(() => {
    const loadMessages = async () => {
      if (currentConversationId === null) {
        setMessages([]);
        return;
      }

      try {
        const ipc = (window as any).ipcRenderer;
        if (ipc && ipc.database) {
          const result = await ipc.database.getMessages(currentConversationId);
          if (result.success && result.data) {
            const dbMessages: Message[] = result.data.map((msg: any) => ({
              id: msg.id,
              text: msg.content,
              sender: msg.role === 'user' ? 'user' : 'ai'
            }));
            setMessages(dbMessages);
          }
        }
      } catch (error) {
        console.error('Failed to load messages:', error);
      }
    };

    loadMessages();
  }, [currentConversationId]);

  const handleSend = async () => {
    if (input.trim()) {
      const userMessage = input;
      setInput('');

      try {
        const ipc = (window as any).ipcRenderer;
        let conversationId = currentConversationId;

        // Create new conversation if none exists
        if (conversationId === null && ipc && ipc.database) {
          const title = userMessage.substring(0, 50) + (userMessage.length > 50 ? '...' : '');
          const convResult = await ipc.database.createConversation(title, defaultModel);
          if (convResult.success && convResult.data) {
            conversationId = convResult.data;
            setCurrentConversationId(conversationId);

            // Reload conversations list
            const listResult = await ipc.database.getConversations();
            if (listResult.success && listResult.data) {
              setConversations(listResult.data);
              const historyItems: ChatHistoryItem[] = listResult.data.map((conv: Conversation) => ({
                id: conv.id,
                title: conv.title,
                preview: `${conv.message_count} messages`
              }));
              setChatHistory(historyItems);
            }
          }
        }

        // Add user message to UI
        setMessages(prev => [...prev, { text: userMessage, sender: 'user' }]);

        // Save user message to database
        if (conversationId !== null && ipc && ipc.database) {
          await ipc.database.addMessage({
            conversation_id: conversationId,
            role: 'user',
            content: userMessage,
            model: defaultModel,
            tokens_used: 0
          });
        }

        // Add loading message
        setMessages(prev => [...prev, { text: 'Thinking...', sender: 'ai', isLoading: true }]);

        // Call AI API
        if (ipc && ipc.ai) {
          const result = await ipc.ai.chat(userMessage);

          // Remove loading message and add AI response
          setMessages(prev => {
            const newMessages = prev.filter(msg => !msg.isLoading);
            if (result.success && result.response) {
              return [...newMessages, { text: result.response, sender: 'ai' }];
            } else {
              return [...newMessages, {
                text: `Error: ${result.error || 'Failed to get AI response'}`,
                sender: 'ai'
              }];
            }
          });

          // Save AI response to database
          if (conversationId !== null && ipc && ipc.database) {
            const aiResponse = result.success && result.response ? result.response : `Error: ${result.error || 'Failed to get AI response'}`;
            await ipc.database.addMessage({
              conversation_id: conversationId,
              role: 'assistant',
              content: aiResponse,
              model: defaultModel,
              tokens_used: 0
            });
          }
        }
      } catch (error) {
        console.error('Failed to send message:', error);
        setMessages(prev => {
          const newMessages = prev.filter(msg => !msg.isLoading);
          return [...newMessages, {
            text: `Error: ${(error as Error).message}`,
            sender: 'ai'
          }];
        });
      }
    }
  };

  const handleNewChat = () => {
    setCurrentConversationId(null);
    setMessages([]);
  };

  return (
    <div className="flex flex-col h-screen text-gray-100 relative overflow-hidden" style={{ backgroundColor: '#131112' }}>
      {/* Only show TitleBar when not in super terminal mode */}
      {!isSuperTerminalOpen && <TitleBar />}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
          margin: 8px 0;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #d8e2dc40;
          border-radius: 4px;
          border: 2px solid transparent;
          background-clip: padding-box;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #d8e2dc60;
          background-clip: padding-box;
        }
        
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        .chat-item {
          animation: slideDown 0.3s ease-out forwards;
          opacity: 0;
        }
        
        .chat-item:nth-child(1) { animation-delay: 0.05s; }
        .chat-item:nth-child(2) { animation-delay: 0.1s; }
        .chat-item:nth-child(3) { animation-delay: 0.15s; }
        .chat-item:nth-child(4) { animation-delay: 0.2s; }
        .chat-item:nth-child(5) { animation-delay: 0.25s; }
        .chat-item:nth-child(6) { animation-delay: 0.3s; }
        .chat-item:nth-child(7) { animation-delay: 0.35s; }
        .chat-item:nth-child(8) { animation-delay: 0.4s; }
        .chat-item:nth-child(9) { animation-delay: 0.45s; }
        .chat-item:nth-child(10) { animation-delay: 0.5s; }
        
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        
        .bounce-arrow {
          animation: bounce 2s ease-in-out infinite;
        }
      `}</style>

      {/* Super Terminal Mode - Full Screen TMUX */}
      {isSuperTerminalOpen ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          <Terminal
            onClose={() => setIsSuperTerminalOpen(false)}
            isTmux={true}
            isFullScreen={true}
          />
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <Sidebar
            isChatHistoryOpen={isChatHistoryOpen}
            setIsChatHistoryOpen={setIsChatHistoryOpen}
            onNewChat={handleNewChat}
            onSettingsClick={() => setIsSettingsOpen(true)}
            onTerminalClick={() => setIsMainTerminalOpen(!isMainTerminalOpen)}
          />

          {/* Chat History Overlay */}
          <ChatHistory
            isOpen={isChatHistoryOpen}
            onClose={() => setIsChatHistoryOpen(false)}
            chatHistory={chatHistory}
            showScrollIndicator={showScrollIndicator}
            chatHistoryRef={chatHistoryRef}
          />

          {/* Main Content - Settings, Main Terminal, or Split View */}
          {isSettingsOpen ? (
            <Settings onClose={() => setIsSettingsOpen(false)} />
          ) : isMainTerminalOpen ? (
            /* Full Main Page Terminal */
            <div className="flex-1 p-3" style={{ overflow: 'hidden' }}>
              <Terminal onClose={() => setIsMainTerminalOpen(false)} showBorder={false} />
            </div>
          ) : (
            <div className="flex flex-1 overflow-hidden transition-all duration-500 ease-in-out">
              {/* Chat Area */}
              <div
                className="flex-1 transition-all duration-500 ease-in-out"
                style={{
                  width: isTerminalOpen ? '50%' : '100%',
                  minWidth: isTerminalOpen ? '400px' : 'auto'
                }}
              >
                <MessageArea
                  messages={messages}
                  input={input}
                  setInput={setInput}
                  onSend={handleSend}
                  messagesEndRef={messagesEndRef}
                  onTerminalToggle={(open) => setIsTerminalOpen(open)}
                  onSuperTerminalToggle={(open) => setIsSuperTerminalOpen(open)}
                />
              </div>

              {/* Terminal Area */}
              {isTerminalOpen && (
                <div
                  className="border-l transition-all duration-500 ease-in-out"
                  style={{
                    width: '50%',
                    minWidth: '400px',
                    borderColor: '#d8e2dc20',
                    animation: 'slideInRight 0.5s ease-out',
                    padding: '12px'
                  }}
                >
                  <Terminal onClose={() => setIsTerminalOpen(false)} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes slideInRight {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
      `}</style>

      {/* Bottom Status Bar - Hidden in super terminal mode */}
      {!isSuperTerminalOpen && (
        <StatusBar
          messageCount={messages.length}
          onMicClick={() => setIsMicPanelOpen(true)}
          onAudioClick={() => setIsAudioPanelOpen(true)}
          onProcessClick={() => setIsProcessPanelOpen(true)}
          onPortClick={() => setIsPortPanelOpen(true)}
          onNetworkClick={() => setIsNetworkPanelOpen(true)}
          onFileSearchClick={() => setIsFileSearchPanelOpen(true)}
        />
      )}

      {/* Mic Panel */}
      <MicPanel isOpen={isMicPanelOpen} onClose={() => setIsMicPanelOpen(false)} />

      {/* Audio Output Panel */}
      <AudioOutputPanel isOpen={isAudioPanelOpen} onClose={() => setIsAudioPanelOpen(false)} />

      {/* Process Panel */}
      <ProcessPanel isOpen={isProcessPanelOpen} onClose={() => setIsProcessPanelOpen(false)} />

      {/* Port Monitor Panel */}
      <PortMonitorPanel isOpen={isPortPanelOpen} onClose={() => setIsPortPanelOpen(false)} />

      {/* Network Panel */}
      <NetworkPanel isOpen={isNetworkPanelOpen} onClose={() => setIsNetworkPanelOpen(false)} />

      {/* File Search Panel */}
      <FileSearchPanel isOpen={isFileSearchPanelOpen} onClose={() => setIsFileSearchPanelOpen(false)} />

      {/* Auto-Extract Approval Dialog */}
      <AutoExtractDialog />
    </div>
  );
}

// Wrap AppContent with SettingsProvider
export default function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  );
}