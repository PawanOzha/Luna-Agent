import { X, Code2, Palette, Globe, Brain, Terminal as TerminalIcon, Info, Zap, Key, Eye, EyeOff } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import React from 'react';

interface SettingsProps {
  onClose: () => void;
}

export default function Settings({ onClose }: SettingsProps) {
  const {
    devMode,
    setDevMode,
    theme,
    setTheme,
    language,
    setLanguage,
    defaultModel,
    setDefaultModel,
    temperature,
    setTemperature,
    terminalShell,
    setTerminalShell,
    terminalFontSize,
    setTerminalFontSize,
    geminiApiKey,
    setGeminiApiKey,
    claudeApiKey,
    setClaudeApiKey,
    openaiApiKey,
    setOpenaiApiKey,
  } = useSettings();

  const [showGeminiKey, setShowGeminiKey] = React.useState(false);
  const [showClaudeKey, setShowClaudeKey] = React.useState(false);
  const [showOpenAIKey, setShowOpenAIKey] = React.useState(false);

  return (
    <div className="flex-1 flex flex-col overflow-hidden" style={{ backgroundColor: '#131112' }}>
      {/* Settings Header */}
      <div
        className="flex items-center justify-between px-6 py-4 border-b"
        style={{ borderColor: '#d8e2dc20', backgroundColor: '#1a1818' }}
      >
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg" style={{ backgroundColor: '#d8e2dc10' }}>
            <Zap size={24} style={{ color: '#d8e2dc' }} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold" style={{ color: '#d8e2dc' }}>Settings</h1>
            <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>
              Configure your application preferences
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-gray-900 rounded-lg transition-colors"
          style={{ color: '#d8e2dc' }}
        >
          <X size={24} />
        </button>
      </div>

      {/* Settings Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="max-w-4xl mx-auto p-6 space-y-6">

          {/* Developer Mode Section - FEATURED */}
          <div
            className="border rounded-lg overflow-hidden"
            style={{
              backgroundColor: devMode ? '#3b82f610' : '#d8e2dc08',
              borderColor: devMode ? '#3b82f640' : '#d8e2dc20'
            }}
          >
            <div
              className="px-5 py-3 border-b flex items-center justify-between"
              style={{
                backgroundColor: devMode ? '#3b82f608' : '#d8e2dc05',
                borderColor: devMode ? '#3b82f630' : '#d8e2dc15'
              }}
            >
              <div className="flex items-center gap-3">
                <Code2 size={20} className={devMode ? 'text-blue-400' : 'opacity-70'} style={{ color: '#d8e2dc' }} />
                <h2 className="text-lg font-semibold" style={{ color: '#d8e2dc' }}>Developer Mode</h2>
              </div>
              <div className="text-xs px-3 py-1 rounded-full" style={{
                backgroundColor: devMode ? '#22c55e20' : '#6b728020',
                color: devMode ? '#22c55e' : '#9ca3af'
              }}>
                {devMode ? 'ENABLED' : 'DISABLED'}
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start gap-4">
                <div className="flex-1">
                  <p className="font-medium mb-2" style={{ color: '#d8e2dc' }}>
                    Enable Advanced Features
                  </p>
                  <p className="text-sm opacity-70 mb-4" style={{ color: '#d8e2dc' }}>
                    Unlock system monitoring tools, terminal access, and developer utilities.
                    This mode is designed for developers and power users.
                  </p>

                  {/* Toggle Switch */}
                  <button
                    onClick={() => setDevMode(!devMode)}
                    className="relative inline-flex items-center h-7 rounded-full w-14 transition-colors focus:outline-none"
                    style={{
                      backgroundColor: devMode ? '#3b82f6' : '#4b5563'
                    }}
                  >
                    <span
                      className={`inline-block w-5 h-5 transform rounded-full bg-white transition-transform ${
                        devMode ? 'translate-x-8' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Features List */}
              <div
                className="mt-4 p-4 rounded-lg border"
                style={{
                  backgroundColor: '#ffffff05',
                  borderColor: '#d8e2dc10'
                }}
              >
                <p className="text-xs uppercase tracking-wide opacity-50 mb-3" style={{ color: '#d8e2dc' }}>
                  Developer Features
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#d8e2dc', opacity: devMode ? 1 : 0.5 }}>
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: devMode ? '#22c55e' : '#6b7280' }} />
                    <span>System Monitoring Tools</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#d8e2dc', opacity: devMode ? 1 : 0.5 }}>
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: devMode ? '#22c55e' : '#6b7280' }} />
                    <span>Integrated Terminal</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#d8e2dc', opacity: devMode ? 1 : 0.5 }}>
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: devMode ? '#22c55e' : '#6b7280' }} />
                    <span>Process Monitor</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#d8e2dc', opacity: devMode ? 1 : 0.5 }}>
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: devMode ? '#22c55e' : '#6b7280' }} />
                    <span>Network Diagnostics</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#d8e2dc', opacity: devMode ? 1 : 0.5 }}>
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: devMode ? '#22c55e' : '#6b7280' }} />
                    <span>Port Monitor</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#d8e2dc', opacity: devMode ? 1 : 0.5 }}>
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: devMode ? '#22c55e' : '#6b7280' }} />
                    <span>TMux Integration</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* General Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-4">
              <Palette size={18} style={{ color: '#d8e2dc' }} />
              <h2 className="text-lg font-semibold" style={{ color: '#d8e2dc' }}>Appearance</h2>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div>
                <p className="font-medium" style={{ color: '#d8e2dc' }}>Theme</p>
                <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>Choose your interface theme</p>
              </div>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as 'dark' | 'light' | 'auto')}
                className="px-4 py-2 rounded-lg bg-transparent border outline-none cursor-pointer"
                style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
              >
                <option value="dark" style={{ backgroundColor: '#1a1818' }}>Dark</option>
                <option value="light" style={{ backgroundColor: '#1a1818' }}>Light</option>
                <option value="auto" style={{ backgroundColor: '#1a1818' }}>Auto</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div>
                <p className="font-medium" style={{ color: '#d8e2dc' }}>Language</p>
                <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>Select your preferred language</p>
              </div>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="px-4 py-2 rounded-lg bg-transparent border outline-none cursor-pointer"
                style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
              >
                <option value="en" style={{ backgroundColor: '#1a1818' }}>English</option>
                <option value="es" style={{ backgroundColor: '#1a1818' }}>Spanish</option>
                <option value="fr" style={{ backgroundColor: '#1a1818' }}>French</option>
              </select>
            </div>
          </div>

          {/* AI Model Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-4">
              <Brain size={18} style={{ color: '#d8e2dc' }} />
              <h2 className="text-lg font-semibold" style={{ color: '#d8e2dc' }}>AI Model</h2>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div>
                <p className="font-medium" style={{ color: '#d8e2dc' }}>Default Model</p>
                <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>Choose the default AI model</p>
              </div>
              <select
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className="px-4 py-2 rounded-lg bg-transparent border outline-none cursor-pointer"
                style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
              >
                <option value="gemini-2.5-flash" style={{ backgroundColor: '#1a1818' }}>Gemini 2.5 Flash</option>
                <option value="claude-4.5" style={{ backgroundColor: '#1a1818' }}>Claude 4.5</option>
                <option value="chatgpt-5" style={{ backgroundColor: '#1a1818' }}>ChatGPT 5</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div className="flex-1 mr-4">
                <p className="font-medium" style={{ color: '#d8e2dc' }}>Temperature</p>
                <p className="text-sm opacity-70 mb-3" style={{ color: '#d8e2dc' }}>
                  Control response creativity (0 = focused, 1 = creative)
                </p>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
                    style={{
                      background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${temperature * 100}%, #374151 ${temperature * 100}%, #374151 100%)`
                    }}
                  />
                  <div
                    className="px-3 py-1 rounded text-sm font-medium min-w-[60px] text-center"
                    style={{ backgroundColor: '#3b82f620', color: '#3b82f6' }}
                  >
                    {temperature.toFixed(1)}
                  </div>
                </div>
              </div>
            </div>

            {/* API Keys Section */}
            <div className="mt-6 p-4 rounded-lg border" style={{ backgroundColor: '#ffffff05', borderColor: '#d8e2dc15' }}>
              <div className="flex items-center gap-2 mb-4">
                <Key size={16} style={{ color: '#3b82f6' }} />
                <p className="text-sm font-semibold" style={{ color: '#d8e2dc' }}>API Keys</p>
              </div>
              <div className="space-y-3">
                {/* Gemini API Key */}
                <div>
                  <label className="text-xs opacity-70 mb-2 block" style={{ color: '#d8e2dc' }}>
                    Gemini API Key {defaultModel.includes('gemini') && <span className="text-green-400">(Active)</span>}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type={showGeminiKey ? 'text' : 'password'}
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                      placeholder="Enter your Gemini API key"
                      className="flex-1 px-3 py-2 rounded-lg bg-transparent border outline-none text-sm"
                      style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
                    />
                    <button
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      className="px-3 py-2 rounded-lg border hover:bg-white/10 transition-colors"
                      style={{ borderColor: '#d8e2dc30' }}
                    >
                      {showGeminiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* Claude API Key */}
                <div>
                  <label className="text-xs opacity-70 mb-2 block" style={{ color: '#d8e2dc' }}>
                    Claude API Key {defaultModel.includes('claude') && <span className="text-green-400">(Active)</span>}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type={showClaudeKey ? 'text' : 'password'}
                      value={claudeApiKey}
                      onChange={(e) => setClaudeApiKey(e.target.value)}
                      placeholder="Enter your Claude API key"
                      className="flex-1 px-3 py-2 rounded-lg bg-transparent border outline-none text-sm"
                      style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
                    />
                    <button
                      onClick={() => setShowClaudeKey(!showClaudeKey)}
                      className="px-3 py-2 rounded-lg border hover:bg-white/10 transition-colors"
                      style={{ borderColor: '#d8e2dc30' }}
                    >
                      {showClaudeKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* OpenAI API Key */}
                <div>
                  <label className="text-xs opacity-70 mb-2 block" style={{ color: '#d8e2dc' }}>
                    OpenAI API Key {defaultModel.includes('chatgpt') && <span className="text-green-400">(Active)</span>}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type={showOpenAIKey ? 'text' : 'password'}
                      value={openaiApiKey}
                      onChange={(e) => setOpenaiApiKey(e.target.value)}
                      placeholder="Enter your OpenAI API key"
                      className="flex-1 px-3 py-2 rounded-lg bg-transparent border outline-none text-sm"
                      style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
                    />
                    <button
                      onClick={() => setShowOpenAIKey(!showOpenAIKey)}
                      className="px-3 py-2 rounded-lg border hover:bg-white/10 transition-colors"
                      style={{ borderColor: '#d8e2dc30' }}
                    >
                      {showOpenAIKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-3 p-3 rounded text-xs" style={{ backgroundColor: '#3b82f610', color: '#93c5fd' }}>
                <div className="flex items-start gap-2">
                  <span className="opacity-70">💡</span>
                  <span className="opacity-70">
                    API keys are stored locally in your browser and never sent to our servers.
                    Get your keys from: <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="underline">Gemini</a>, <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer" className="underline">Claude</a>, <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="underline">OpenAI</a>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Terminal Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-4">
              <TerminalIcon size={18} style={{ color: '#d8e2dc' }} />
              <h2 className="text-lg font-semibold" style={{ color: '#d8e2dc' }}>Terminal</h2>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div>
                <p className="font-medium" style={{ color: '#d8e2dc' }}>Default Shell</p>
                <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>Choose your default terminal shell</p>
              </div>
              <select
                value={terminalShell}
                onChange={(e) => setTerminalShell(e.target.value)}
                className="px-4 py-2 rounded-lg bg-transparent border outline-none cursor-pointer"
                style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
              >
                <option value="cmd" style={{ backgroundColor: '#1a1818' }}>Command Prompt</option>
                <option value="powershell" style={{ backgroundColor: '#1a1818' }}>PowerShell</option>
                <option value="bash" style={{ backgroundColor: '#1a1818' }}>Bash</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div>
                <p className="font-medium" style={{ color: '#d8e2dc' }}>Font Size</p>
                <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>Terminal font size in pixels</p>
              </div>
              <input
                type="number"
                min="10"
                max="24"
                step="1"
                value={terminalFontSize}
                onChange={(e) => setTerminalFontSize(parseInt(e.target.value))}
                className="px-4 py-2 rounded-lg bg-transparent border outline-none w-24 text-center"
                style={{ color: '#d8e2dc', borderColor: '#d8e2dc30', backgroundColor: '#ffffff05' }}
              />
            </div>
          </div>

          {/* About Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-4">
              <Info size={18} style={{ color: '#d8e2dc' }} />
              <h2 className="text-lg font-semibold" style={{ color: '#d8e2dc' }}>About</h2>
            </div>

            <div className="p-5 rounded-lg border space-y-3" style={{ backgroundColor: '#d8e2dc08', borderColor: '#d8e2dc15' }}>
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg" style={{ backgroundColor: '#3b82f620' }}>
                  <Zap size={24} className="text-blue-400" />
                </div>
                <div>
                  <p className="font-semibold text-lg" style={{ color: '#d8e2dc' }}>W.F.M Agent</p>
                  <p className="text-sm opacity-70" style={{ color: '#d8e2dc' }}>Version 1.0.0</p>
                </div>
              </div>
              <p className="text-sm opacity-70 leading-relaxed" style={{ color: '#d8e2dc' }}>
                An intelligent desktop assistant with secure Rust worker integration,
                system monitoring, terminal access, and auto-extract capabilities.
              </p>
              <div className="pt-3 border-t" style={{ borderColor: '#d8e2dc10' }}>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="opacity-50" style={{ color: '#d8e2dc' }}>Rust Worker:</span>
                    <span className="ml-2 font-mono" style={{ color: '#22c55e' }}>v0.1.0</span>
                  </div>
                  <div>
                    <span className="opacity-50" style={{ color: '#d8e2dc' }}>Electron:</span>
                    <span className="ml-2 font-mono" style={{ color: '#22c55e' }}>v30.0.1</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
