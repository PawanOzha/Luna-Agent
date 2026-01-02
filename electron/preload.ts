import { ipcRenderer, contextBridge } from 'electron'

// Whitelist of allowed channels for security
const ALLOWED_CHANNELS = {
  SEND: ['main-process-message', 'terminal:write', 'terminal:resize', 'terminal:stop'],
  INVOKE: [
    'window:minimize',
    'window:maximize',
    'window:close',
    'window:isMaximized',
    'battery:getPercentage',
    'battery:getInfo',
    'mic:getStatus',
    'audioOutput:getStatus',
    'process:getStatus',
    'portMonitor:getStatus',
    'portMonitor:killProcess',
    'network:getStatus',
    'fileSearch:search',
    'fileSearch:getIndexStatus',
    'fileSearch:triggerReindex',
    'fileSearch:openFile',
    'fileSearch:showInExplorer',
    'autoExtract:addFolder',
    'autoExtract:removeFolder',
    'autoExtract:getList',
    'autoExtract:getPending',
    'autoExtract:approve',
    'autoExtract:reject',
    'autoExtract:checkPending',
    'autoExtract:approveFromDialog',
    'autoExtract:rejectFromDialog',
    'ai:chat',
    'terminal:execute',
    'terminal:start',
    'db:getConversations',
    'db:createConversation',
    'db:deleteConversation',
    'db:getMessages',
    'db:addMessage',
    'db:logEvent',
    'db:getStats'
  ],
  RECEIVE: ['terminal:data', 'terminal:error', 'terminal:exit', 'worker-connected', 'auto-extract:show-dialog']
}

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  // Window controls
  windowControls: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized')
  },

  // Battery information (secure communication with Rust worker)
  battery: {
    getPercentage: () => ipcRenderer.invoke('battery:getPercentage'),
    getInfo: () => ipcRenderer.invoke('battery:getInfo')
  },

  // Microphone status (secure communication with Rust worker)
  mic: {
    getStatus: () => ipcRenderer.invoke('mic:getStatus')
  },

  // Audio output status (secure communication with Rust worker)
  audioOutput: {
    getStatus: () => ipcRenderer.invoke('audioOutput:getStatus')
  },

  // Process monitoring (secure communication with Rust worker)
  process: {
    getStatus: () => ipcRenderer.invoke('process:getStatus')
  },

  // Port monitoring (secure communication with Rust worker)
  portMonitor: {
    getStatus: () => ipcRenderer.invoke('portMonitor:getStatus'),
    killProcess: (pid: number) => ipcRenderer.invoke('portMonitor:killProcess', pid)
  },

  // Network monitoring (secure communication with Rust worker)
  network: {
    getStatus: () => ipcRenderer.invoke('network:getStatus')
  },

  // File search (secure communication with Rust worker)
  fileSearch: {
    search: (query: string) => ipcRenderer.invoke('fileSearch:search', query),
    getIndexStatus: () => ipcRenderer.invoke('fileSearch:getIndexStatus'),
    triggerReindex: () => ipcRenderer.invoke('fileSearch:triggerReindex'),
    openFile: (path: string) => ipcRenderer.invoke('fileSearch:openFile', path),
    showInExplorer: (path: string) => ipcRenderer.invoke('fileSearch:showInExplorer', path)
  },

  // Auto-Extract (secure communication with Rust worker)
  autoExtract: {
    addFolder: (folderPath: string, mode: string) => ipcRenderer.invoke('autoExtract:addFolder', folderPath, mode),
    removeFolder: (folderPath: string) => ipcRenderer.invoke('autoExtract:removeFolder', folderPath),
    getList: () => ipcRenderer.invoke('autoExtract:getList'),
    getPending: () => ipcRenderer.invoke('autoExtract:getPending'),
    approve: (requestId: string) => ipcRenderer.invoke('autoExtract:approve', requestId),
    reject: (requestId: string) => ipcRenderer.invoke('autoExtract:reject', requestId),
    checkPending: () => ipcRenderer.invoke('autoExtract:checkPending'),
    approveFromDialog: (requestId: string) => ipcRenderer.invoke('autoExtract:approveFromDialog', requestId),
    rejectFromDialog: (requestId: string) => ipcRenderer.invoke('autoExtract:rejectFromDialog', requestId)
  },

  // AI Chat (Gemini API)
  ai: {
    chat: (message: string) => ipcRenderer.invoke('ai:chat', message)
  },

  // Database (SQLite via Rust worker)
  database: {
    getConversations: () => ipcRenderer.invoke('db:getConversations'),
    createConversation: (title: string, model: string) =>
      ipcRenderer.invoke('db:createConversation', title, model),
    deleteConversation: (conversationId: number) =>
      ipcRenderer.invoke('db:deleteConversation', conversationId),
    getMessages: (conversationId: number) =>
      ipcRenderer.invoke('db:getMessages', conversationId),
    addMessage: (messageData: any) =>
      ipcRenderer.invoke('db:addMessage', messageData),
    logEvent: (eventType: string, eventCategory?: string, eventData?: any) =>
      ipcRenderer.invoke('db:logEvent', eventType, eventCategory, eventData),
    getStats: () => ipcRenderer.invoke('db:getStats')
  },

  // Terminal (PowerShell execution)
  terminal: {
    execute: (command: string, currentDir?: string) => ipcRenderer.invoke('terminal:execute', command, currentDir),
    start: () => ipcRenderer.invoke('terminal:start'),
    write: (data: string) => ipcRenderer.send('terminal:write', data),
    resize: (cols: number, rows: number) => ipcRenderer.send('terminal:resize', cols, rows),
    stop: () => ipcRenderer.send('terminal:stop')
  },

  // Generic IPC methods with channel validation
  on(channel: string, listener: (event: Electron.IpcRendererEvent, ...args: any[]) => void) {
    if (ALLOWED_CHANNELS.SEND.includes(channel) || (ALLOWED_CHANNELS.RECEIVE && ALLOWED_CHANNELS.RECEIVE.includes(channel))) {
      return ipcRenderer.on(channel, listener)
    }
    throw new Error(`Channel "${channel}" is not allowed`)
  },

  off(channel: string, listener: (...args: any[]) => void) {
    if (ALLOWED_CHANNELS.SEND.includes(channel) || ALLOWED_CHANNELS.RECEIVE.includes(channel)) {
      return ipcRenderer.off(channel, listener)
    }
    throw new Error(`Channel "${channel}" is not allowed`)
  },

  removeAllListeners(channel: string) {
    if (ALLOWED_CHANNELS.SEND.includes(channel) || ALLOWED_CHANNELS.RECEIVE.includes(channel)) {
      return ipcRenderer.removeAllListeners(channel)
    }
    throw new Error(`Channel "${channel}" is not allowed`)
  },

  send(channel: string, ...args: any[]) {
    if (ALLOWED_CHANNELS.SEND.includes(channel)) {
      return ipcRenderer.send(channel, ...args)
    }
    throw new Error(`Channel "${channel}" is not allowed`)
  },

  invoke(channel: string, ...args: any[]) {
    if (ALLOWED_CHANNELS.INVOKE.includes(channel)) {
      return ipcRenderer.invoke(channel, ...args)
    }
    throw new Error(`Channel "${channel}" is not allowed`)
  }
})
