"use strict";
const electron = require("electron");
const ALLOWED_CHANNELS = {
  SEND: ["main-process-message", "terminal:write", "terminal:resize", "terminal:stop"],
  INVOKE: [
    "window:minimize",
    "window:maximize",
    "window:close",
    "window:isMaximized",
    "battery:getPercentage",
    "battery:getInfo",
    "mic:getStatus",
    "audioOutput:getStatus",
    "process:getStatus",
    "portMonitor:getStatus",
    "portMonitor:killProcess",
    "network:getStatus",
    "fileSearch:search",
    "fileSearch:getIndexStatus",
    "fileSearch:triggerReindex",
    "fileSearch:openFile",
    "fileSearch:showInExplorer",
    "autoExtract:addFolder",
    "autoExtract:removeFolder",
    "autoExtract:getList",
    "autoExtract:getPending",
    "autoExtract:approve",
    "autoExtract:reject",
    "autoExtract:checkPending",
    "autoExtract:approveFromDialog",
    "autoExtract:rejectFromDialog",
    "ai:chat",
    "terminal:execute",
    "terminal:start",
    "db:getConversations",
    "db:createConversation",
    "db:deleteConversation",
    "db:getMessages",
    "db:addMessage",
    "db:logEvent",
    "db:getStats"
  ],
  RECEIVE: ["terminal:data", "terminal:error", "terminal:exit", "worker-connected", "auto-extract:show-dialog"]
};
electron.contextBridge.exposeInMainWorld("ipcRenderer", {
  // Window controls
  windowControls: {
    minimize: () => electron.ipcRenderer.invoke("window:minimize"),
    maximize: () => electron.ipcRenderer.invoke("window:maximize"),
    close: () => electron.ipcRenderer.invoke("window:close"),
    isMaximized: () => electron.ipcRenderer.invoke("window:isMaximized")
  },
  // Battery information (secure communication with Rust worker)
  battery: {
    getPercentage: () => electron.ipcRenderer.invoke("battery:getPercentage"),
    getInfo: () => electron.ipcRenderer.invoke("battery:getInfo")
  },
  // Microphone status (secure communication with Rust worker)
  mic: {
    getStatus: () => electron.ipcRenderer.invoke("mic:getStatus")
  },
  // Audio output status (secure communication with Rust worker)
  audioOutput: {
    getStatus: () => electron.ipcRenderer.invoke("audioOutput:getStatus")
  },
  // Process monitoring (secure communication with Rust worker)
  process: {
    getStatus: () => electron.ipcRenderer.invoke("process:getStatus")
  },
  // Port monitoring (secure communication with Rust worker)
  portMonitor: {
    getStatus: () => electron.ipcRenderer.invoke("portMonitor:getStatus"),
    killProcess: (pid) => electron.ipcRenderer.invoke("portMonitor:killProcess", pid)
  },
  // Network monitoring (secure communication with Rust worker)
  network: {
    getStatus: () => electron.ipcRenderer.invoke("network:getStatus")
  },
  // File search (secure communication with Rust worker)
  fileSearch: {
    search: (query) => electron.ipcRenderer.invoke("fileSearch:search", query),
    getIndexStatus: () => electron.ipcRenderer.invoke("fileSearch:getIndexStatus"),
    triggerReindex: () => electron.ipcRenderer.invoke("fileSearch:triggerReindex"),
    openFile: (path) => electron.ipcRenderer.invoke("fileSearch:openFile", path),
    showInExplorer: (path) => electron.ipcRenderer.invoke("fileSearch:showInExplorer", path)
  },
  // Auto-Extract (secure communication with Rust worker)
  autoExtract: {
    addFolder: (folderPath, mode) => electron.ipcRenderer.invoke("autoExtract:addFolder", folderPath, mode),
    removeFolder: (folderPath) => electron.ipcRenderer.invoke("autoExtract:removeFolder", folderPath),
    getList: () => electron.ipcRenderer.invoke("autoExtract:getList"),
    getPending: () => electron.ipcRenderer.invoke("autoExtract:getPending"),
    approve: (requestId) => electron.ipcRenderer.invoke("autoExtract:approve", requestId),
    reject: (requestId) => electron.ipcRenderer.invoke("autoExtract:reject", requestId),
    checkPending: () => electron.ipcRenderer.invoke("autoExtract:checkPending"),
    approveFromDialog: (requestId) => electron.ipcRenderer.invoke("autoExtract:approveFromDialog", requestId),
    rejectFromDialog: (requestId) => electron.ipcRenderer.invoke("autoExtract:rejectFromDialog", requestId)
  },
  // AI Chat (Gemini API)
  ai: {
    chat: (message) => electron.ipcRenderer.invoke("ai:chat", message)
  },
  // Database (SQLite via Rust worker)
  database: {
    getConversations: () => electron.ipcRenderer.invoke("db:getConversations"),
    createConversation: (title, model) => electron.ipcRenderer.invoke("db:createConversation", title, model),
    deleteConversation: (conversationId) => electron.ipcRenderer.invoke("db:deleteConversation", conversationId),
    getMessages: (conversationId) => electron.ipcRenderer.invoke("db:getMessages", conversationId),
    addMessage: (messageData) => electron.ipcRenderer.invoke("db:addMessage", messageData),
    logEvent: (eventType, eventCategory, eventData) => electron.ipcRenderer.invoke("db:logEvent", eventType, eventCategory, eventData),
    getStats: () => electron.ipcRenderer.invoke("db:getStats")
  },
  // Terminal (PowerShell execution)
  terminal: {
    execute: (command, currentDir) => electron.ipcRenderer.invoke("terminal:execute", command, currentDir),
    start: () => electron.ipcRenderer.invoke("terminal:start"),
    write: (data) => electron.ipcRenderer.send("terminal:write", data),
    resize: (cols, rows) => electron.ipcRenderer.send("terminal:resize", cols, rows),
    stop: () => electron.ipcRenderer.send("terminal:stop")
  },
  // Generic IPC methods with channel validation
  on(channel, listener) {
    if (ALLOWED_CHANNELS.SEND.includes(channel) || ALLOWED_CHANNELS.RECEIVE && ALLOWED_CHANNELS.RECEIVE.includes(channel)) {
      return electron.ipcRenderer.on(channel, listener);
    }
    throw new Error(`Channel "${channel}" is not allowed`);
  },
  off(channel, listener) {
    if (ALLOWED_CHANNELS.SEND.includes(channel) || ALLOWED_CHANNELS.RECEIVE.includes(channel)) {
      return electron.ipcRenderer.off(channel, listener);
    }
    throw new Error(`Channel "${channel}" is not allowed`);
  },
  removeAllListeners(channel) {
    if (ALLOWED_CHANNELS.SEND.includes(channel) || ALLOWED_CHANNELS.RECEIVE.includes(channel)) {
      return electron.ipcRenderer.removeAllListeners(channel);
    }
    throw new Error(`Channel "${channel}" is not allowed`);
  },
  send(channel, ...args) {
    if (ALLOWED_CHANNELS.SEND.includes(channel)) {
      return electron.ipcRenderer.send(channel, ...args);
    }
    throw new Error(`Channel "${channel}" is not allowed`);
  },
  invoke(channel, ...args) {
    if (ALLOWED_CHANNELS.INVOKE.includes(channel)) {
      return electron.ipcRenderer.invoke(channel, ...args);
    }
    throw new Error(`Channel "${channel}" is not allowed`);
  }
});
