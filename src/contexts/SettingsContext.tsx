import React, { createContext, useContext, useState, useEffect } from 'react';

interface SettingsContextType {
  devMode: boolean;
  setDevMode: (enabled: boolean) => void;
  theme: 'dark' | 'light' | 'auto';
  setTheme: (theme: 'dark' | 'light' | 'auto') => void;
  language: string;
  setLanguage: (language: string) => void;
  defaultModel: string;
  setDefaultModel: (model: string) => void;
  temperature: number;
  setTemperature: (temp: number) => void;
  terminalShell: string;
  setTerminalShell: (shell: string) => void;
  terminalFontSize: number;
  setTerminalFontSize: (size: number) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  claudeApiKey: string;
  setClaudeApiKey: (key: string) => void;
  openaiApiKey: string;
  setOpenaiApiKey: (key: string) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const STORAGE_KEY = 'wfm-settings';

const defaultSettings = {
  devMode: false,
  theme: 'dark' as const,
  language: 'en',
  defaultModel: 'gemini-2.5-flash',
  temperature: 0.7,
  terminalShell: 'powershell',
  terminalFontSize: 14,
  geminiApiKey: '',
  claudeApiKey: '',
  openaiApiKey: '',
};

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  // Load settings from localStorage
  const [settings, setSettings] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return { ...defaultSettings, ...JSON.parse(stored) };
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
    return defaultSettings;
  });

  // Save settings to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }, [settings]);

  const contextValue: SettingsContextType = {
    devMode: settings.devMode,
    setDevMode: (enabled) => setSettings((prev) => ({ ...prev, devMode: enabled })),

    theme: settings.theme,
    setTheme: (theme) => setSettings((prev) => ({ ...prev, theme })),

    language: settings.language,
    setLanguage: (language) => setSettings((prev) => ({ ...prev, language })),

    defaultModel: settings.defaultModel,
    setDefaultModel: (defaultModel) => setSettings((prev) => ({ ...prev, defaultModel })),

    temperature: settings.temperature,
    setTemperature: (temperature) => setSettings((prev) => ({ ...prev, temperature })),

    terminalShell: settings.terminalShell,
    setTerminalShell: (terminalShell) => setSettings((prev) => ({ ...prev, terminalShell })),

    terminalFontSize: settings.terminalFontSize,
    setTerminalFontSize: (terminalFontSize) => setSettings((prev) => ({ ...prev, terminalFontSize })),

    geminiApiKey: settings.geminiApiKey,
    setGeminiApiKey: (geminiApiKey) => setSettings((prev) => ({ ...prev, geminiApiKey })),

    claudeApiKey: settings.claudeApiKey,
    setClaudeApiKey: (claudeApiKey) => setSettings((prev) => ({ ...prev, claudeApiKey })),

    openaiApiKey: settings.openaiApiKey,
    setOpenaiApiKey: (openaiApiKey) => setSettings((prev) => ({ ...prev, openaiApiKey })),
  };

  return (
    <SettingsContext.Provider value={contextValue}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within SettingsProvider');
  }
  return context;
}
