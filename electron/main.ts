import { app, BrowserWindow, ipcMain, net, shell, Notification } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import dotenv from 'dotenv'
import { exec } from 'node:child_process'
import os from 'node:os'
import fs from 'node:fs'
import * as pty from 'node-pty'

// Load environment variables
dotenv.config()

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Rust worker connection settings
let workerAuthToken: string | null = null
const WORKER_URL = 'http://127.0.0.1:7777'
const RECONNECT_INTERVAL = 5000 // Try to reconnect every 5 seconds
let reconnectTimer: NodeJS.Timeout | null = null
let isConnected = false

// Auto-extract notification tracking
let pendingExtractionRequests: Set<string> = new Set()
let notificationCheckTimer: NodeJS.Timeout | null = null
const NOTIFICATION_CHECK_INTERVAL = 10000 // Check every 10 seconds (CPU-efficient)
let hasWatchedFolders = false // Only poll if folders are being watched

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

/**
 * Check for pending extraction requests and show notifications if any
 * CPU-efficient: Only checks when folders are being watched
 */
async function checkPendingExtractions() {
  if (!isConnected || !workerAuthToken) return

  try {
    const data = await secureWorkerRequest('/auto_extract/pending')

    if (data.success && data.requests && Array.isArray(data.requests)) {
      for (const request of data.requests) {
        // Only show notification if we haven't seen this request before
        if (!pendingExtractionRequests.has(request.id)) {
          pendingExtractionRequests.add(request.id)
          showExtractionNotification(request)
          console.log('[Auto-Extract] 🔔 System notification shown for:', request.archive_name)
        }
      }

      // Clean up requests that are no longer pending
      const currentIds = new Set(data.requests.map((r: any) => r.id))
      for (const id of pendingExtractionRequests) {
        if (!currentIds.has(id)) {
          pendingExtractionRequests.delete(id)
        }
      }
    }
  } catch (error) {
    // Silently fail - worker might not be ready yet
  }
}

/**
 * Start periodic notification checking (CPU-efficient)
 * Only runs when folders are being watched
 */
function startNotificationChecking() {
  if (notificationCheckTimer) return // Already running

  console.log('[Auto-Extract] ⚡ Starting efficient notification checker (10s interval)')

  // Initial check
  checkPendingExtractions()

  // Set up periodic checking every 10 seconds
  notificationCheckTimer = setInterval(() => {
    if (hasWatchedFolders && isConnected) {
      checkPendingExtractions()
    }
  }, NOTIFICATION_CHECK_INTERVAL)
}

/**
 * Stop periodic notification checking (saves CPU when not needed)
 */
function stopNotificationChecking() {
  if (notificationCheckTimer) {
    clearInterval(notificationCheckTimer)
    notificationCheckTimer = null
    console.log('[Auto-Extract] ⏸️ Stopped notification checker (no folders watched)')
  }
}

/**
 * Update watched folder status and manage notification checking
 */
async function updateWatchedFolderStatus() {
  try {
    const data = await secureWorkerRequest('/auto_extract/list')
    if (data.success && data.folders && Array.isArray(data.folders)) {
      const wasWatching = hasWatchedFolders
      hasWatchedFolders = data.folders.length > 0

      // Start checking if we have folders and weren't checking before
      if (hasWatchedFolders && !wasWatching) {
        startNotificationChecking()
      }
      // Stop checking if we have no folders
      else if (!hasWatchedFolders && wasWatching) {
        stopNotificationChecking()
      }
    }
  } catch (error) {
    // Silently fail
  }
}

/**
 * Show native Windows notification for extraction request
 * When clicked, sends request to renderer to show dialog
 */
function showExtractionNotification(request: any) {
  const notification = new Notification({
    title: '⚡ Extract Archive?',
    body: `${request.archive_name}.zip\nClick to choose action`,
    icon: path.join(process.env.VITE_PUBLIC || '', 'favicon.ico'),
    timeoutType: 'never'
  })

  notification.on('click', () => {
    // Send extraction request to renderer to show dialog
    if (win && !win.isDestroyed()) {
      win.webContents.send('auto-extract:show-dialog', request)
      win.focus()
    }
  })

  notification.on('close', () => {
    // User ignored the notification - keep it in pending
  })

  notification.show()
  console.log('[Auto-Extract] Showed notification for:', request.archive_name)
}

/**
 * Handle extraction approval from renderer
 */
ipcMain.handle('autoExtract:approveFromDialog', async (_event, requestId: string) => {
  try {
    const result = await secureWorkerRequest('/auto_extract/approve', 'POST', {
      request_id: requestId
    })

    if (result.success) {
      // Show success notification
      const successNotif = new Notification({
        title: '✅ Extraction Complete',
        body: `Extracted ${result.result?.files_extracted || 0} files\n${result.result?.extracted_to || ''}`,
        icon: path.join(process.env.VITE_PUBLIC || '', 'favicon.ico')
      })
      successNotif.show()

      pendingExtractionRequests.delete(requestId)
      return { success: true, data: result }
    } else {
      // Show error notification
      const errorNotif = new Notification({
        title: '❌ Extraction Failed',
        body: result.error || 'Unknown error',
        icon: path.join(process.env.VITE_PUBLIC || '', 'favicon.ico')
      })
      errorNotif.show()

      return { success: false, error: result.error }
    }
  } catch (error) {
    console.error('[Auto-Extract] Approval failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

/**
 * Handle extraction rejection from renderer
 */
ipcMain.handle('autoExtract:rejectFromDialog', async (_event, requestId: string) => {
  try {
    await secureWorkerRequest('/auto_extract/reject', 'POST', {
      request_id: requestId
    })
    pendingExtractionRequests.delete(requestId)
    return { success: true }
  } catch (error) {
    console.error('[Auto-Extract] Rejection failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

/**
 * Try to connect to Rust worker (running separately)
 * Security: Worker must be running on localhost only (127.0.0.1:7777)
 */
async function tryConnectToWorker(): Promise<boolean> {
  try {
    console.log('[Connection] Checking worker health at', WORKER_URL)

    // First check if worker is reachable by hitting health endpoint
    const healthCheck = await checkWorkerHealth()
    if (!healthCheck) {
      console.log('[Connection] ❌ Health check failed - worker not responding')
      return false
    }

    console.log('[Connection] ✅ Health check passed - fetching token...')

    // Worker is reachable, fetch the token
    await fetchWorkerToken()
    isConnected = true
    console.log('[Security] ✅ Connected to Rust worker with secure token authentication')
    console.log('[Security] Token:', workerAuthToken ? workerAuthToken.substring(0, 8) + '...' : 'none')

    // Stop reconnection timer since we're connected
    if (reconnectTimer) {
      clearInterval(reconnectTimer)
      reconnectTimer = null
    }

    // Update watched folder status and start notification checking if needed
    await updateWatchedFolderStatus()

    return true
  } catch (error) {
    console.error('[Connection] ❌ Connection failed:', error)
    isConnected = false
    workerAuthToken = null
    return false
  }
}

/**
 * Check if Rust worker is running and healthy
 */
async function checkWorkerHealth(): Promise<boolean> {
  return new Promise((resolve) => {
    const request = net.request(`${WORKER_URL}/health`)

    // Use setTimeout instead of request.setTimeout (not available in all Electron versions)
    const timeout = setTimeout(() => {
      request.abort()
      resolve(false)
    }, 2000)

    request.on('response', (response) => {
      clearTimeout(timeout)
      resolve(response.statusCode === 200)
    })

    request.on('error', () => {
      clearTimeout(timeout)
      resolve(false)
    })

    request.end()
  })
}

/**
 * Start auto-reconnection loop
 */
function startReconnectionLoop(): void {
  console.log('[Connection] Starting auto-reconnection loop...')

  // Try to connect immediately
  tryConnectToWorker().then((connected) => {
    if (connected) {
      console.log('[Connection] Initial connection successful')
    } else {
      console.log('[Connection] Waiting for Rust worker... Will retry every 5s')
    }
  })

  // Set up periodic retry
  if (!reconnectTimer) {
    reconnectTimer = setInterval(async () => {
      if (!isConnected) {
        const connected = await tryConnectToWorker()
        if (connected) {
          console.log('[Connection] Reconnected to Rust worker')
          // Notify renderer if needed
          if (win) {
            win.webContents.send('worker-connected')
          }
        }
      }
    }, RECONNECT_INTERVAL)
  }
}

/**
 * Fetch the authentication token from the Rust worker
 * Security: Token is generated per session and required for all authenticated endpoints
 */
async function fetchWorkerToken(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = net.request(`${WORKER_URL}/token`)

    request.on('response', (response) => {
      let data = ''

      response.on('data', (chunk) => {
        data += chunk.toString()
      })

      response.on('end', () => {
        try {
          const parsed = JSON.parse(data) as { token: string }
          workerAuthToken = parsed.token
          console.log('[Security] Received authentication token from worker')
          resolve()
        } catch (error) {
          reject(error)
        }
      })

      response.on('error', reject)
    })

    request.on('error', reject)
    request.end()
  })
}

/**
 * Make authenticated request to Rust worker
 * Security: All requests include Authorization header with session token
 * Handles disconnection gracefully and triggers reconnection
 */
async function secureWorkerRequest(endpoint: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: any): Promise<any> {
  if (!workerAuthToken) {
    throw new Error('Worker not connected - waiting for connection...')
  }

  const token = workerAuthToken

  return new Promise((resolve, reject) => {
    const request = net.request({
      method,
      url: `${WORKER_URL}${endpoint}`
    })

    request.setHeader('Authorization', token)

    // Set Content-Type for POST/PUT requests
    if ((method === 'POST' || method === 'PUT') && body) {
      request.setHeader('Content-Type', 'application/json')
    }

    // Use setTimeout instead of request.setTimeout (not available in all Electron versions)
    // Network monitoring needs more time for WiFi/Bluetooth enumeration
    const timeoutDuration = endpoint === '/network_status' ? 15000 : 5000
    const timeout = setTimeout(() => {
      request.abort()
      reject(new Error('Request timeout'))
    }, timeoutDuration)

    request.on('response', (response) => {
      let data = ''

      response.on('data', (chunk) => {
        data += chunk.toString()
      })

      response.on('end', () => {
        clearTimeout(timeout)
        try {
          const parsed = JSON.parse(data)
          if (response.statusCode === 200) {
            resolve(parsed)
          } else {
            reject(new Error(`Worker request failed: ${response.statusMessage}`))
          }
        } catch (error) {
          reject(error)
        }
      })

      response.on('error', (err: Error) => {
        clearTimeout(timeout)
        reject(err)
      })
    })

    request.on('error', (error) => {
      clearTimeout(timeout)
      console.error(`[Security] Secure request to ${endpoint} failed:`, error)
      // Mark as disconnected and restart reconnection loop
      isConnected = false
      workerAuthToken = null
      if (!reconnectTimer) {
        startReconnectionLoop()
      }
      reject(error)
    })

    // Send body for POST requests
    if (method === 'POST' && body) {
      request.write(JSON.stringify(body))
    }

    request.end()
  })
}

function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 600,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    show: false, // Don't show until ready
    backgroundColor: '#131112', // Match App background color
    icon: path.join(process.env.VITE_PUBLIC, 'favicon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  // Show window when ready to avoid white flash
  win.once('ready-to-show', () => {
    win?.show()
    console.log('[Window] Window shown - React loaded')
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// IPC handlers for window controls
ipcMain.handle('window:minimize', () => {
  const window = BrowserWindow.getFocusedWindow()
  window?.minimize()
})

ipcMain.handle('window:maximize', () => {
  const window = BrowserWindow.getFocusedWindow()
  if (window?.isMaximized()) {
    window.unmaximize()
  } else {
    window?.maximize()
  }
})

ipcMain.handle('window:close', () => {
  const window = BrowserWindow.getFocusedWindow()
  window?.close()
})

ipcMain.handle('window:isMaximized', () => {
  const window = BrowserWindow.getFocusedWindow()
  return window?.isMaximized()
})

// Secure IPC handlers for battery information
// Security: These handlers use secure token-based communication with Rust worker

ipcMain.handle('battery:getPercentage', async () => {
  try {
    const data = await secureWorkerRequest('/battery/percentage')
    return { success: true, percentage: data.percentage }
  } catch (error) {
    console.error('[IPC] Battery percentage request failed:', error)
    return { success: false, error: (error as Error).message, percentage: null }
  }
})

ipcMain.handle('battery:getInfo', async () => {
  try {
    const data = await secureWorkerRequest('/battery/info')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Battery info request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

// Secure IPC handler for microphone status
// Security: Uses secure token-based communication with Rust worker
ipcMain.handle('mic:getStatus', async () => {
  try {
    const data = await secureWorkerRequest('/mic_status')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Mic status request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

// Secure IPC handler for audio output status
// Security: Uses secure token-based communication with Rust worker
ipcMain.handle('audioOutput:getStatus', async () => {
  try {
    const data = await secureWorkerRequest('/audio_output_status')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Audio output status request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

// Secure IPC handler for process monitoring
// Security: Uses secure token-based communication with Rust worker
ipcMain.handle('process:getStatus', async () => {
  try {
    const data = await secureWorkerRequest('/process_status')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Process status request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

// Secure IPC handler for port monitoring
// Security: Uses secure token-based communication with Rust worker
ipcMain.handle('portMonitor:getStatus', async () => {
  try {
    const data = await secureWorkerRequest('/port_monitor')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Port monitor status request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

// Secure IPC handler for killing processes
// Security: Uses secure token-based communication with Rust worker
// The Rust backend has multiple safety checks to prevent killing system processes
ipcMain.handle('portMonitor:killProcess', async (_event, pid: number) => {
  try {
    console.log(`[IPC] Kill process request for PID ${pid}`)
    const data = await secureWorkerRequest(`/kill_process/${pid}`, 'POST')
    return data
  } catch (error) {
    console.error('[IPC] Kill process request failed:', error)
    return { success: false, error: (error as Error).message, pid }
  }
})

// Secure IPC handler for network monitoring
// Security: Uses secure token-based communication with Rust worker
ipcMain.handle('network:getStatus', async () => {
  try {
    const data = await secureWorkerRequest('/network_status')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Network status request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

// File search IPC handlers
// Security: Uses secure token-based communication with Rust worker
ipcMain.handle('fileSearch:search', async (_event, query: string) => {
  try {
    const encodedQuery = encodeURIComponent(query)
    const data = await secureWorkerRequest(`/file_search/${encodedQuery}`)
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] File search request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

ipcMain.handle('fileSearch:getIndexStatus', async () => {
  try {
    const data = await secureWorkerRequest('/file_index_status')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Index status request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

ipcMain.handle('fileSearch:triggerReindex', async () => {
  try {
    const data = await secureWorkerRequest('/file_reindex', 'POST')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Reindex request failed:', error)
    return { success: false, error: (error as Error).message, data: null }
  }
})

ipcMain.handle('fileSearch:openFile', async (_event, filePath: string) => {
  try {
    await shell.openPath(filePath)
    return { success: true }
  } catch (error) {
    console.error('[IPC] Open file failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

ipcMain.handle('fileSearch:showInExplorer', async (_event, filePath: string) => {
  try {
    shell.showItemInFolder(filePath)
    return { success: true }
  } catch (error) {
    console.error('[IPC] Show in explorer failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Auto-Extract IPC Handlers
ipcMain.handle('autoExtract:addFolder', async (_event, folderPath: string, mode: string) => {
  try {
    const data = await secureWorkerRequest('/auto_extract/add', 'POST', {
      path: folderPath,
      mode: mode
    })

    // Update watched folder status and start notification checking
    await updateWatchedFolderStatus()

    // Immediately check for any existing zip files in the folder
    await checkPendingExtractions()
    console.log('[Auto-Extract] ✅ Folder added and checked for existing ZIPs:', folderPath)

    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Add auto-extract folder failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

ipcMain.handle('autoExtract:removeFolder', async (_event, folderPath: string) => {
  try {
    const data = await secureWorkerRequest('/auto_extract/remove', 'POST', {
      path: folderPath
    })

    // Update watched folder status (may stop notification checking if no folders left)
    await updateWatchedFolderStatus()
    console.log('[Auto-Extract] ✅ Folder removed:', folderPath)

    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Remove auto-extract folder failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

ipcMain.handle('autoExtract:getList', async () => {
  try {
    const data = await secureWorkerRequest('/auto_extract/list')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Get auto-extract list failed:', error)
    return { success: false, error: (error as Error).message, data: { folders: [] } }
  }
})

ipcMain.handle('autoExtract:getPending', async () => {
  try {
    const data = await secureWorkerRequest('/auto_extract/pending')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Get pending extractions failed:', error)
    return { success: false, error: (error as Error).message, data: { requests: [] } }
  }
})

ipcMain.handle('autoExtract:approve', async (_event, requestId: string) => {
  try {
    const data = await secureWorkerRequest('/auto_extract/approve', 'POST', {
      request_id: requestId
    })
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Approve extraction failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

ipcMain.handle('autoExtract:reject', async (_event, requestId: string) => {
  try {
    const data = await secureWorkerRequest('/auto_extract/reject', 'POST', {
      request_id: requestId
    })
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Reject extraction failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Manual trigger to check for pending extraction requests (event-driven, not polling)
ipcMain.handle('autoExtract:checkPending', async () => {
  try {
    await checkPendingExtractions()
    return { success: true }
  } catch (error) {
    console.error('[IPC] Check pending extractions failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// AI Chat handler using Gemini API (Direct REST API)
ipcMain.handle('ai:chat', async (_event, message: string) => {
  try {
    console.log('[AI] Received message:', message)

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY not found in environment variables')
    }

    // Use direct REST API with the correct model name
    const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${apiKey}`

    const requestBody = {
      contents: [{
        parts: [{
          text: message
        }]
      }]
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(`API Error: ${response.status} - ${JSON.stringify(errorData)}`)
    }

    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated'

    console.log('[AI] Response generated successfully')
    return { success: true, response: text }
  } catch (error) {
    console.error('[AI] Chat request failed:', error)
    return { success: false, error: (error as Error).message, response: null }
  }
})

// ==================== DATABASE IPC HANDLERS ====================

// Get all conversations
ipcMain.handle('db:getConversations', async () => {
  try {
    const data = await secureWorkerRequest('/api/conversations')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Get conversations failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Create new conversation
ipcMain.handle('db:createConversation', async (_event, title: string, model: string) => {
  try {
    const data = await secureWorkerRequest('/api/conversations', 'POST', {
      title,
      model
    })
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Create conversation failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Delete conversation
ipcMain.handle('db:deleteConversation', async (_event, conversationId: number) => {
  try {
    const data = await secureWorkerRequest(`/api/conversations/${conversationId}`, 'DELETE')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Delete conversation failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Get messages for conversation
ipcMain.handle('db:getMessages', async (_event, conversationId: number) => {
  try {
    const data = await secureWorkerRequest(`/api/conversations/${conversationId}/messages`)
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Get messages failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Add message
ipcMain.handle('db:addMessage', async (_event, messageData: {
  conversation_id: number
  role: string
  content: string
  model?: string
  tokens_used?: number
}) => {
  try {
    const data = await secureWorkerRequest('/api/messages', 'POST', messageData)
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Add message failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Log user event
ipcMain.handle('db:logEvent', async (_event, eventType: string, eventCategory?: string, eventData?: any) => {
  try {
    const data = await secureWorkerRequest('/api/events', 'POST', {
      event_type: eventType,
      event_category: eventCategory,
      event_data: eventData ? JSON.stringify(eventData) : null
    })
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Log event failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Get database statistics
ipcMain.handle('db:getStats', async () => {
  try {
    const data = await secureWorkerRequest('/api/stats')
    return { success: true, data }
  } catch (error) {
    console.error('[IPC] Get stats failed:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Protected system directories that cannot be deleted
const PROTECTED_PATHS = [
  'C:\\Windows',
  'C:\\Program Files',
  'C:\\Program Files (x86)',
  'C:\\ProgramData',
  'C:\\System Volume Information',
  'C:\\$Recycle.Bin',
  process.env.SystemRoot || 'C:\\Windows',
  process.env.ProgramFiles || 'C:\\Program Files',
  process.env.ProgramData || 'C:\\ProgramData'
]

/**
 * Check if a path is protected (system directory)
 */
function isProtectedPath(targetPath: string): boolean {
  const normalized = path.normalize(targetPath).toUpperCase()

  // Check if path is or is under any protected directory
  return PROTECTED_PATHS.some(protectedPath => {
    const normalizedProtected = path.normalize(protectedPath).toUpperCase()
    return normalized === normalizedProtected || normalized.startsWith(normalizedProtected + path.sep)
  })
}

/**
 * Check if command is attempting to delete/remove files
 */
function isDangerousCommand(command: string): { dangerous: boolean; targets: string[] } {
  const targets: string[] = []

  // Match deletion commands: del, rm, rmdir, Remove-Item, etc.
  const deletePatterns = [
    /^(?:del|erase|rd|rmdir|rm)\s+(.+)$/i,
    /^Remove-Item\s+(.+)$/i,
    /^Remove-Item\s+-Path\s+(.+)$/i
  ]

  for (const pattern of deletePatterns) {
    const match = command.match(pattern)
    if (match) {
      // Extract target paths from command
      const args = match[1].split(/\s+/)
      targets.push(...args.filter(arg => !arg.startsWith('-') && arg.trim() !== ''))
      return { dangerous: true, targets }
    }
  }

  return { dangerous: false, targets: [] }
}

// Terminal handler for PowerShell execution
ipcMain.handle('terminal:execute', async (_event, command: string, currentDir?: string) => {
  return new Promise((resolve) => {
    console.log('[Terminal] Executing command:', command, 'in directory:', currentDir)

    // Get user home directory as default
    const homeDir = os.homedir()
    const workingDir = currentDir || homeDir

    // PowerShell path on Windows
    const powershellPath = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'

    // Check if this is a cd command - handle it specially
    const cdMatch = command.match(/^(?:cd|chdir|Set-Location)\s+(.+)$/i)
    if (cdMatch) {
      let targetDir = cdMatch[1].trim().replace(/^["']|["']$/g, '') // Remove quotes

      // Handle relative paths
      if (!path.isAbsolute(targetDir)) {
        targetDir = path.resolve(workingDir, targetDir)
      }

      // Check if directory exists
      try {
        const stats = fs.statSync(targetDir)
        if (stats.isDirectory()) {
          console.log('[Terminal] Changed directory to:', targetDir)
          resolve({
            success: true,
            output: '',
            currentDir: targetDir
          })
        } else {
          resolve({
            success: false,
            output: `The directory name is invalid: ${targetDir}`,
            currentDir: workingDir,
            error: 'Not a directory'
          })
        }
      } catch (err) {
        resolve({
          success: false,
          output: `Cannot find path '${targetDir}' because it does not exist.`,
          currentDir: workingDir,
          error: (err as Error).message
        })
      }
      return
    }

    // Check for dangerous deletion commands
    const dangerCheck = isDangerousCommand(command)
    if (dangerCheck.dangerous) {
      // Check if any target is a protected path
      for (const target of dangerCheck.targets) {
        let fullPath = target
        if (!path.isAbsolute(target)) {
          fullPath = path.resolve(workingDir, target)
        }

        if (isProtectedPath(fullPath)) {
          console.log('[Terminal] BLOCKED: Attempt to delete protected path:', fullPath)
          resolve({
            success: false,
            output: `🛡️ BLOCKED: Cannot delete system directory or file.\nPath: ${fullPath}\n\nThis path is protected to prevent system damage.`,
            currentDir: workingDir,
            error: 'Protected path'
          })
          return
        }
      }
    }

    // Escape double quotes in command for PowerShell
    const escapedCommand = command.replace(/"/g, '`"')

    // Wrap command in PowerShell execution
    const fullCommand = `"${powershellPath}" -NoProfile -Command "${escapedCommand}"`

    // Execute PowerShell command in working directory
    exec(
      fullCommand,
      {
        cwd: workingDir,
        maxBuffer: 1024 * 1024, // 1MB buffer
        windowsHide: true
      } as any,
      (error: Error | null, stdout: string, stderr: string) => {
        if (error) {
          console.error('[Terminal] Execution error:', error)
          resolve({
            success: false,
            output: stderr || error.message,
            currentDir: workingDir,
            error: error.message
          })
          return
        }

        const output = stdout || stderr || ''
        console.log('[Terminal] Command executed successfully')
        resolve({
          success: true,
          output: output.trim(),
          currentDir: workingDir
        })
      }
    )
  })
})

// Real terminal session management using node-pty
let ptyProcess: pty.IPty | null = null

// Start a new terminal session
ipcMain.handle('terminal:start', async () => {
  try {
    // If there's already a session, kill it
    if (ptyProcess) {
      ptyProcess.kill()
      ptyProcess = null
    }

    // Detect shell path for Windows
    let shell: string
    let shellArgs: string[] = []

    if (process.platform === 'win32') {
      // Use PowerShell as the default modern shell for Windows
      shell = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
      console.log('[Terminal] Using shell:', shell)
    } else {
      shell = process.env.SHELL || '/bin/bash'
    }

    // Spawn shell process
    ptyProcess = pty.spawn(shell, shellArgs, {
      name: 'xterm-256color',
      cols: 80,
      rows: 30,
      cwd: os.homedir(),
      env: process.env as { [key: string]: string },
      // Use ConPTY on Windows 10+ for better PowerShell support
      useConpty: process.platform === 'win32'
    })

    // Forward terminal output to renderer
    ptyProcess.onData((data) => {
      try {
        if (win && !win.isDestroyed()) {
          win.webContents.send('terminal:data', data)
        }
      } catch (error) {
        console.error('[Terminal] Error sending data to renderer:', error)
      }
    })

    // Handle terminal exit
    ptyProcess.onExit(({ exitCode, signal }) => {
      console.log(`[Terminal] Process exited with code ${exitCode}, signal ${signal}`)
      if (win && !win.isDestroyed()) {
        win.webContents.send('terminal:exit', { exitCode, signal })
      }
      ptyProcess = null
    })

    const shellName = shell.includes('cmd') ? 'Command Prompt' :
                      shell.includes('pwsh') ? 'PowerShell 7' :
                      shell.includes('powershell') ? 'PowerShell' : 'Shell'
    console.log(`[Terminal] Started ${shellName} session`)
    return { success: true, shell: shellName }
  } catch (error) {
    console.error('[Terminal] Failed to start session:', error)
    return { success: false, error: (error as Error).message }
  }
})

// Write data to terminal
ipcMain.on('terminal:write', (_event, data: string) => {
  if (ptyProcess) {
    try {
      ptyProcess.write(data)
    } catch (error) {
      console.error('[Terminal] Write error:', error)
      // Notify renderer that terminal is dead
      if (win) {
        win.webContents.send('terminal:error', 'Terminal session has ended. Please restart.')
      }
      ptyProcess = null
    }
  }
})

// Resize terminal
ipcMain.on('terminal:resize', (_event, cols: number, rows: number) => {
  if (ptyProcess) {
    try {
      ptyProcess.resize(cols, rows)
    } catch (error) {
      console.error('[Terminal] Resize error:', error)
    }
  }
})

// Stop terminal session
ipcMain.on('terminal:stop', () => {
  if (ptyProcess) {
    ptyProcess.kill()
    ptyProcess = null
    console.log('[Terminal] Session stopped')
  }
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Cleanup timers
    stopNotificationChecking()
    if (reconnectTimer) {
      clearInterval(reconnectTimer)
      reconnectTimer = null
    }
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// Start app and begin connection attempts
app.whenReady().then(() => {
  createWindow()
  // Start trying to connect to Rust worker (which should be running separately)
  startReconnectionLoop()
})
