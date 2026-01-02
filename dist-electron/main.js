import { ipcMain, Notification, BrowserWindow, shell, app, net } from "electron";
import { fileURLToPath } from "node:url";
import path$1 from "node:path";
import require$$0 from "fs";
import require$$1 from "path";
import require$$2 from "os";
import require$$3 from "crypto";
import { exec } from "node:child_process";
import os$1 from "node:os";
import fs$1 from "node:fs";
import * as pty from "node-pty";
function getDefaultExportFromCjs(x) {
  return x && x.__esModule && Object.prototype.hasOwnProperty.call(x, "default") ? x["default"] : x;
}
var main = { exports: {} };
const version$1 = "17.2.3";
const require$$4 = {
  version: version$1
};
const fs = require$$0;
const path = require$$1;
const os = require$$2;
const crypto = require$$3;
const packageJson = require$$4;
const version = packageJson.version;
const TIPS = [
  "🔐 encrypt with Dotenvx: https://dotenvx.com",
  "🔐 prevent committing .env to code: https://dotenvx.com/precommit",
  "🔐 prevent building .env in docker: https://dotenvx.com/prebuild",
  "📡 add observability to secrets: https://dotenvx.com/ops",
  "👥 sync secrets across teammates & machines: https://dotenvx.com/ops",
  "🗂️ backup and recover secrets: https://dotenvx.com/ops",
  "✅ audit secrets and track compliance: https://dotenvx.com/ops",
  "🔄 add secrets lifecycle management: https://dotenvx.com/ops",
  "🔑 add access controls to secrets: https://dotenvx.com/ops",
  "🛠️  run anywhere with `dotenvx run -- yourcommand`",
  "⚙️  specify custom .env file path with { path: '/custom/path/.env' }",
  "⚙️  enable debug logging with { debug: true }",
  "⚙️  override existing env vars with { override: true }",
  "⚙️  suppress all logs with { quiet: true }",
  "⚙️  write to custom object with { processEnv: myObject }",
  "⚙️  load multiple .env files with { path: ['.env.local', '.env'] }"
];
function _getRandomTip() {
  return TIPS[Math.floor(Math.random() * TIPS.length)];
}
function parseBoolean(value) {
  if (typeof value === "string") {
    return !["false", "0", "no", "off", ""].includes(value.toLowerCase());
  }
  return Boolean(value);
}
function supportsAnsi() {
  return process.stdout.isTTY;
}
function dim(text) {
  return supportsAnsi() ? `\x1B[2m${text}\x1B[0m` : text;
}
const LINE = /(?:^|^)\s*(?:export\s+)?([\w.-]+)(?:\s*=\s*?|:\s+?)(\s*'(?:\\'|[^'])*'|\s*"(?:\\"|[^"])*"|\s*`(?:\\`|[^`])*`|[^#\r\n]+)?\s*(?:#.*)?(?:$|$)/mg;
function parse(src) {
  const obj = {};
  let lines = src.toString();
  lines = lines.replace(/\r\n?/mg, "\n");
  let match;
  while ((match = LINE.exec(lines)) != null) {
    const key = match[1];
    let value = match[2] || "";
    value = value.trim();
    const maybeQuote = value[0];
    value = value.replace(/^(['"`])([\s\S]*)\1$/mg, "$2");
    if (maybeQuote === '"') {
      value = value.replace(/\\n/g, "\n");
      value = value.replace(/\\r/g, "\r");
    }
    obj[key] = value;
  }
  return obj;
}
function _parseVault(options) {
  options = options || {};
  const vaultPath = _vaultPath(options);
  options.path = vaultPath;
  const result = DotenvModule.configDotenv(options);
  if (!result.parsed) {
    const err = new Error(`MISSING_DATA: Cannot parse ${vaultPath} for an unknown reason`);
    err.code = "MISSING_DATA";
    throw err;
  }
  const keys = _dotenvKey(options).split(",");
  const length = keys.length;
  let decrypted;
  for (let i = 0; i < length; i++) {
    try {
      const key = keys[i].trim();
      const attrs = _instructions(result, key);
      decrypted = DotenvModule.decrypt(attrs.ciphertext, attrs.key);
      break;
    } catch (error) {
      if (i + 1 >= length) {
        throw error;
      }
    }
  }
  return DotenvModule.parse(decrypted);
}
function _warn(message) {
  console.error(`[dotenv@${version}][WARN] ${message}`);
}
function _debug(message) {
  console.log(`[dotenv@${version}][DEBUG] ${message}`);
}
function _log(message) {
  console.log(`[dotenv@${version}] ${message}`);
}
function _dotenvKey(options) {
  if (options && options.DOTENV_KEY && options.DOTENV_KEY.length > 0) {
    return options.DOTENV_KEY;
  }
  if (process.env.DOTENV_KEY && process.env.DOTENV_KEY.length > 0) {
    return process.env.DOTENV_KEY;
  }
  return "";
}
function _instructions(result, dotenvKey) {
  let uri;
  try {
    uri = new URL(dotenvKey);
  } catch (error) {
    if (error.code === "ERR_INVALID_URL") {
      const err = new Error("INVALID_DOTENV_KEY: Wrong format. Must be in valid uri format like dotenv://:key_1234@dotenvx.com/vault/.env.vault?environment=development");
      err.code = "INVALID_DOTENV_KEY";
      throw err;
    }
    throw error;
  }
  const key = uri.password;
  if (!key) {
    const err = new Error("INVALID_DOTENV_KEY: Missing key part");
    err.code = "INVALID_DOTENV_KEY";
    throw err;
  }
  const environment = uri.searchParams.get("environment");
  if (!environment) {
    const err = new Error("INVALID_DOTENV_KEY: Missing environment part");
    err.code = "INVALID_DOTENV_KEY";
    throw err;
  }
  const environmentKey = `DOTENV_VAULT_${environment.toUpperCase()}`;
  const ciphertext = result.parsed[environmentKey];
  if (!ciphertext) {
    const err = new Error(`NOT_FOUND_DOTENV_ENVIRONMENT: Cannot locate environment ${environmentKey} in your .env.vault file.`);
    err.code = "NOT_FOUND_DOTENV_ENVIRONMENT";
    throw err;
  }
  return { ciphertext, key };
}
function _vaultPath(options) {
  let possibleVaultPath = null;
  if (options && options.path && options.path.length > 0) {
    if (Array.isArray(options.path)) {
      for (const filepath of options.path) {
        if (fs.existsSync(filepath)) {
          possibleVaultPath = filepath.endsWith(".vault") ? filepath : `${filepath}.vault`;
        }
      }
    } else {
      possibleVaultPath = options.path.endsWith(".vault") ? options.path : `${options.path}.vault`;
    }
  } else {
    possibleVaultPath = path.resolve(process.cwd(), ".env.vault");
  }
  if (fs.existsSync(possibleVaultPath)) {
    return possibleVaultPath;
  }
  return null;
}
function _resolveHome(envPath) {
  return envPath[0] === "~" ? path.join(os.homedir(), envPath.slice(1)) : envPath;
}
function _configVault(options) {
  const debug = parseBoolean(process.env.DOTENV_CONFIG_DEBUG || options && options.debug);
  const quiet = parseBoolean(process.env.DOTENV_CONFIG_QUIET || options && options.quiet);
  if (debug || !quiet) {
    _log("Loading env from encrypted .env.vault");
  }
  const parsed = DotenvModule._parseVault(options);
  let processEnv = process.env;
  if (options && options.processEnv != null) {
    processEnv = options.processEnv;
  }
  DotenvModule.populate(processEnv, parsed, options);
  return { parsed };
}
function configDotenv(options) {
  const dotenvPath = path.resolve(process.cwd(), ".env");
  let encoding = "utf8";
  let processEnv = process.env;
  if (options && options.processEnv != null) {
    processEnv = options.processEnv;
  }
  let debug = parseBoolean(processEnv.DOTENV_CONFIG_DEBUG || options && options.debug);
  let quiet = parseBoolean(processEnv.DOTENV_CONFIG_QUIET || options && options.quiet);
  if (options && options.encoding) {
    encoding = options.encoding;
  } else {
    if (debug) {
      _debug("No encoding is specified. UTF-8 is used by default");
    }
  }
  let optionPaths = [dotenvPath];
  if (options && options.path) {
    if (!Array.isArray(options.path)) {
      optionPaths = [_resolveHome(options.path)];
    } else {
      optionPaths = [];
      for (const filepath of options.path) {
        optionPaths.push(_resolveHome(filepath));
      }
    }
  }
  let lastError;
  const parsedAll = {};
  for (const path2 of optionPaths) {
    try {
      const parsed = DotenvModule.parse(fs.readFileSync(path2, { encoding }));
      DotenvModule.populate(parsedAll, parsed, options);
    } catch (e) {
      if (debug) {
        _debug(`Failed to load ${path2} ${e.message}`);
      }
      lastError = e;
    }
  }
  const populated = DotenvModule.populate(processEnv, parsedAll, options);
  debug = parseBoolean(processEnv.DOTENV_CONFIG_DEBUG || debug);
  quiet = parseBoolean(processEnv.DOTENV_CONFIG_QUIET || quiet);
  if (debug || !quiet) {
    const keysCount = Object.keys(populated).length;
    const shortPaths = [];
    for (const filePath of optionPaths) {
      try {
        const relative = path.relative(process.cwd(), filePath);
        shortPaths.push(relative);
      } catch (e) {
        if (debug) {
          _debug(`Failed to load ${filePath} ${e.message}`);
        }
        lastError = e;
      }
    }
    _log(`injecting env (${keysCount}) from ${shortPaths.join(",")} ${dim(`-- tip: ${_getRandomTip()}`)}`);
  }
  if (lastError) {
    return { parsed: parsedAll, error: lastError };
  } else {
    return { parsed: parsedAll };
  }
}
function config(options) {
  if (_dotenvKey(options).length === 0) {
    return DotenvModule.configDotenv(options);
  }
  const vaultPath = _vaultPath(options);
  if (!vaultPath) {
    _warn(`You set DOTENV_KEY but you are missing a .env.vault file at ${vaultPath}. Did you forget to build it?`);
    return DotenvModule.configDotenv(options);
  }
  return DotenvModule._configVault(options);
}
function decrypt(encrypted, keyStr) {
  const key = Buffer.from(keyStr.slice(-64), "hex");
  let ciphertext = Buffer.from(encrypted, "base64");
  const nonce = ciphertext.subarray(0, 12);
  const authTag = ciphertext.subarray(-16);
  ciphertext = ciphertext.subarray(12, -16);
  try {
    const aesgcm = crypto.createDecipheriv("aes-256-gcm", key, nonce);
    aesgcm.setAuthTag(authTag);
    return `${aesgcm.update(ciphertext)}${aesgcm.final()}`;
  } catch (error) {
    const isRange = error instanceof RangeError;
    const invalidKeyLength = error.message === "Invalid key length";
    const decryptionFailed = error.message === "Unsupported state or unable to authenticate data";
    if (isRange || invalidKeyLength) {
      const err = new Error("INVALID_DOTENV_KEY: It must be 64 characters long (or more)");
      err.code = "INVALID_DOTENV_KEY";
      throw err;
    } else if (decryptionFailed) {
      const err = new Error("DECRYPTION_FAILED: Please check your DOTENV_KEY");
      err.code = "DECRYPTION_FAILED";
      throw err;
    } else {
      throw error;
    }
  }
}
function populate(processEnv, parsed, options = {}) {
  const debug = Boolean(options && options.debug);
  const override = Boolean(options && options.override);
  const populated = {};
  if (typeof parsed !== "object") {
    const err = new Error("OBJECT_REQUIRED: Please check the processEnv argument being passed to populate");
    err.code = "OBJECT_REQUIRED";
    throw err;
  }
  for (const key of Object.keys(parsed)) {
    if (Object.prototype.hasOwnProperty.call(processEnv, key)) {
      if (override === true) {
        processEnv[key] = parsed[key];
        populated[key] = parsed[key];
      }
      if (debug) {
        if (override === true) {
          _debug(`"${key}" is already defined and WAS overwritten`);
        } else {
          _debug(`"${key}" is already defined and was NOT overwritten`);
        }
      }
    } else {
      processEnv[key] = parsed[key];
      populated[key] = parsed[key];
    }
  }
  return populated;
}
const DotenvModule = {
  configDotenv,
  _configVault,
  _parseVault,
  config,
  decrypt,
  parse,
  populate
};
main.exports.configDotenv = DotenvModule.configDotenv;
main.exports._configVault = DotenvModule._configVault;
main.exports._parseVault = DotenvModule._parseVault;
main.exports.config = DotenvModule.config;
main.exports.decrypt = DotenvModule.decrypt;
main.exports.parse = DotenvModule.parse;
main.exports.populate = DotenvModule.populate;
main.exports = DotenvModule;
var mainExports = main.exports;
const dotenv = /* @__PURE__ */ getDefaultExportFromCjs(mainExports);
dotenv.config();
const __dirname$1 = path$1.dirname(fileURLToPath(import.meta.url));
let workerAuthToken = null;
const WORKER_URL = "http://127.0.0.1:7777";
const RECONNECT_INTERVAL = 5e3;
let reconnectTimer = null;
let isConnected = false;
let pendingExtractionRequests = /* @__PURE__ */ new Set();
let notificationCheckTimer = null;
const NOTIFICATION_CHECK_INTERVAL = 1e4;
let hasWatchedFolders = false;
process.env.APP_ROOT = path$1.join(__dirname$1, "..");
const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
const MAIN_DIST = path$1.join(process.env.APP_ROOT, "dist-electron");
const RENDERER_DIST = path$1.join(process.env.APP_ROOT, "dist");
process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path$1.join(process.env.APP_ROOT, "public") : RENDERER_DIST;
let win;
async function checkPendingExtractions() {
  if (!isConnected || !workerAuthToken) return;
  try {
    const data = await secureWorkerRequest("/auto_extract/pending");
    if (data.success && data.requests && Array.isArray(data.requests)) {
      for (const request of data.requests) {
        if (!pendingExtractionRequests.has(request.id)) {
          pendingExtractionRequests.add(request.id);
          showExtractionNotification(request);
          console.log("[Auto-Extract] 🔔 System notification shown for:", request.archive_name);
        }
      }
      const currentIds = new Set(data.requests.map((r) => r.id));
      for (const id of pendingExtractionRequests) {
        if (!currentIds.has(id)) {
          pendingExtractionRequests.delete(id);
        }
      }
    }
  } catch (error) {
  }
}
function startNotificationChecking() {
  if (notificationCheckTimer) return;
  console.log("[Auto-Extract] ⚡ Starting efficient notification checker (10s interval)");
  checkPendingExtractions();
  notificationCheckTimer = setInterval(() => {
    if (hasWatchedFolders && isConnected) {
      checkPendingExtractions();
    }
  }, NOTIFICATION_CHECK_INTERVAL);
}
function stopNotificationChecking() {
  if (notificationCheckTimer) {
    clearInterval(notificationCheckTimer);
    notificationCheckTimer = null;
    console.log("[Auto-Extract] ⏸️ Stopped notification checker (no folders watched)");
  }
}
async function updateWatchedFolderStatus() {
  try {
    const data = await secureWorkerRequest("/auto_extract/list");
    if (data.success && data.folders && Array.isArray(data.folders)) {
      const wasWatching = hasWatchedFolders;
      hasWatchedFolders = data.folders.length > 0;
      if (hasWatchedFolders && !wasWatching) {
        startNotificationChecking();
      } else if (!hasWatchedFolders && wasWatching) {
        stopNotificationChecking();
      }
    }
  } catch (error) {
  }
}
function showExtractionNotification(request) {
  const notification = new Notification({
    title: "⚡ Extract Archive?",
    body: `${request.archive_name}.zip
Click to choose action`,
    icon: path$1.join(process.env.VITE_PUBLIC || "", "favicon.ico"),
    timeoutType: "never"
  });
  notification.on("click", () => {
    if (win && !win.isDestroyed()) {
      win.webContents.send("auto-extract:show-dialog", request);
      win.focus();
    }
  });
  notification.on("close", () => {
  });
  notification.show();
  console.log("[Auto-Extract] Showed notification for:", request.archive_name);
}
ipcMain.handle("autoExtract:approveFromDialog", async (_event, requestId) => {
  var _a, _b;
  try {
    const result = await secureWorkerRequest("/auto_extract/approve", "POST", {
      request_id: requestId
    });
    if (result.success) {
      const successNotif = new Notification({
        title: "✅ Extraction Complete",
        body: `Extracted ${((_a = result.result) == null ? void 0 : _a.files_extracted) || 0} files
${((_b = result.result) == null ? void 0 : _b.extracted_to) || ""}`,
        icon: path$1.join(process.env.VITE_PUBLIC || "", "favicon.ico")
      });
      successNotif.show();
      pendingExtractionRequests.delete(requestId);
      return { success: true, data: result };
    } else {
      const errorNotif = new Notification({
        title: "❌ Extraction Failed",
        body: result.error || "Unknown error",
        icon: path$1.join(process.env.VITE_PUBLIC || "", "favicon.ico")
      });
      errorNotif.show();
      return { success: false, error: result.error };
    }
  } catch (error) {
    console.error("[Auto-Extract] Approval failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("autoExtract:rejectFromDialog", async (_event, requestId) => {
  try {
    await secureWorkerRequest("/auto_extract/reject", "POST", {
      request_id: requestId
    });
    pendingExtractionRequests.delete(requestId);
    return { success: true };
  } catch (error) {
    console.error("[Auto-Extract] Rejection failed:", error);
    return { success: false, error: error.message };
  }
});
async function tryConnectToWorker() {
  try {
    console.log("[Connection] Checking worker health at", WORKER_URL);
    const healthCheck = await checkWorkerHealth();
    if (!healthCheck) {
      console.log("[Connection] ❌ Health check failed - worker not responding");
      return false;
    }
    console.log("[Connection] ✅ Health check passed - fetching token...");
    await fetchWorkerToken();
    isConnected = true;
    console.log("[Security] ✅ Connected to Rust worker with secure token authentication");
    console.log("[Security] Token:", workerAuthToken ? workerAuthToken.substring(0, 8) + "..." : "none");
    if (reconnectTimer) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
    }
    await updateWatchedFolderStatus();
    return true;
  } catch (error) {
    console.error("[Connection] ❌ Connection failed:", error);
    isConnected = false;
    workerAuthToken = null;
    return false;
  }
}
async function checkWorkerHealth() {
  return new Promise((resolve) => {
    const request = net.request(`${WORKER_URL}/health`);
    const timeout = setTimeout(() => {
      request.abort();
      resolve(false);
    }, 2e3);
    request.on("response", (response) => {
      clearTimeout(timeout);
      resolve(response.statusCode === 200);
    });
    request.on("error", () => {
      clearTimeout(timeout);
      resolve(false);
    });
    request.end();
  });
}
function startReconnectionLoop() {
  console.log("[Connection] Starting auto-reconnection loop...");
  tryConnectToWorker().then((connected) => {
    if (connected) {
      console.log("[Connection] Initial connection successful");
    } else {
      console.log("[Connection] Waiting for Rust worker... Will retry every 5s");
    }
  });
  if (!reconnectTimer) {
    reconnectTimer = setInterval(async () => {
      if (!isConnected) {
        const connected = await tryConnectToWorker();
        if (connected) {
          console.log("[Connection] Reconnected to Rust worker");
          if (win) {
            win.webContents.send("worker-connected");
          }
        }
      }
    }, RECONNECT_INTERVAL);
  }
}
async function fetchWorkerToken() {
  return new Promise((resolve, reject) => {
    const request = net.request(`${WORKER_URL}/token`);
    request.on("response", (response) => {
      let data = "";
      response.on("data", (chunk) => {
        data += chunk.toString();
      });
      response.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          workerAuthToken = parsed.token;
          console.log("[Security] Received authentication token from worker");
          resolve();
        } catch (error) {
          reject(error);
        }
      });
      response.on("error", reject);
    });
    request.on("error", reject);
    request.end();
  });
}
async function secureWorkerRequest(endpoint, method = "GET", body) {
  if (!workerAuthToken) {
    throw new Error("Worker not connected - waiting for connection...");
  }
  const token = workerAuthToken;
  return new Promise((resolve, reject) => {
    const request = net.request({
      method,
      url: `${WORKER_URL}${endpoint}`
    });
    request.setHeader("Authorization", token);
    if ((method === "POST" || method === "PUT") && body) {
      request.setHeader("Content-Type", "application/json");
    }
    const timeoutDuration = endpoint === "/network_status" ? 15e3 : 5e3;
    const timeout = setTimeout(() => {
      request.abort();
      reject(new Error("Request timeout"));
    }, timeoutDuration);
    request.on("response", (response) => {
      let data = "";
      response.on("data", (chunk) => {
        data += chunk.toString();
      });
      response.on("end", () => {
        clearTimeout(timeout);
        try {
          const parsed = JSON.parse(data);
          if (response.statusCode === 200) {
            resolve(parsed);
          } else {
            reject(new Error(`Worker request failed: ${response.statusMessage}`));
          }
        } catch (error) {
          reject(error);
        }
      });
      response.on("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
    request.on("error", (error) => {
      clearTimeout(timeout);
      console.error(`[Security] Secure request to ${endpoint} failed:`, error);
      isConnected = false;
      workerAuthToken = null;
      if (!reconnectTimer) {
        startReconnectionLoop();
      }
      reject(error);
    });
    if (method === "POST" && body) {
      request.write(JSON.stringify(body));
    }
    request.end();
  });
}
function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 600,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    show: false,
    // Don't show until ready
    backgroundColor: "#131112",
    // Match App background color
    icon: path$1.join(process.env.VITE_PUBLIC, "favicon.ico"),
    webPreferences: {
      preload: path$1.join(__dirname$1, "preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.once("ready-to-show", () => {
    win == null ? void 0 : win.show();
    console.log("[Window] Window shown - React loaded");
  });
  win.webContents.on("did-finish-load", () => {
    win == null ? void 0 : win.webContents.send("main-process-message", (/* @__PURE__ */ new Date()).toLocaleString());
  });
  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path$1.join(RENDERER_DIST, "index.html"));
  }
}
ipcMain.handle("window:minimize", () => {
  const window = BrowserWindow.getFocusedWindow();
  window == null ? void 0 : window.minimize();
});
ipcMain.handle("window:maximize", () => {
  const window = BrowserWindow.getFocusedWindow();
  if (window == null ? void 0 : window.isMaximized()) {
    window.unmaximize();
  } else {
    window == null ? void 0 : window.maximize();
  }
});
ipcMain.handle("window:close", () => {
  const window = BrowserWindow.getFocusedWindow();
  window == null ? void 0 : window.close();
});
ipcMain.handle("window:isMaximized", () => {
  const window = BrowserWindow.getFocusedWindow();
  return window == null ? void 0 : window.isMaximized();
});
ipcMain.handle("battery:getPercentage", async () => {
  try {
    const data = await secureWorkerRequest("/battery/percentage");
    return { success: true, percentage: data.percentage };
  } catch (error) {
    console.error("[IPC] Battery percentage request failed:", error);
    return { success: false, error: error.message, percentage: null };
  }
});
ipcMain.handle("battery:getInfo", async () => {
  try {
    const data = await secureWorkerRequest("/battery/info");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Battery info request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("mic:getStatus", async () => {
  try {
    const data = await secureWorkerRequest("/mic_status");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Mic status request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("audioOutput:getStatus", async () => {
  try {
    const data = await secureWorkerRequest("/audio_output_status");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Audio output status request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("process:getStatus", async () => {
  try {
    const data = await secureWorkerRequest("/process_status");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Process status request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("portMonitor:getStatus", async () => {
  try {
    const data = await secureWorkerRequest("/port_monitor");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Port monitor status request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("portMonitor:killProcess", async (_event, pid) => {
  try {
    console.log(`[IPC] Kill process request for PID ${pid}`);
    const data = await secureWorkerRequest(`/kill_process/${pid}`, "POST");
    return data;
  } catch (error) {
    console.error("[IPC] Kill process request failed:", error);
    return { success: false, error: error.message, pid };
  }
});
ipcMain.handle("network:getStatus", async () => {
  try {
    const data = await secureWorkerRequest("/network_status");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Network status request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("fileSearch:search", async (_event, query) => {
  try {
    const encodedQuery = encodeURIComponent(query);
    const data = await secureWorkerRequest(`/file_search/${encodedQuery}`);
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] File search request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("fileSearch:getIndexStatus", async () => {
  try {
    const data = await secureWorkerRequest("/file_index_status");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Index status request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("fileSearch:triggerReindex", async () => {
  try {
    const data = await secureWorkerRequest("/file_reindex", "POST");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Reindex request failed:", error);
    return { success: false, error: error.message, data: null };
  }
});
ipcMain.handle("fileSearch:openFile", async (_event, filePath) => {
  try {
    await shell.openPath(filePath);
    return { success: true };
  } catch (error) {
    console.error("[IPC] Open file failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("fileSearch:showInExplorer", async (_event, filePath) => {
  try {
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (error) {
    console.error("[IPC] Show in explorer failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("autoExtract:addFolder", async (_event, folderPath, mode) => {
  try {
    const data = await secureWorkerRequest("/auto_extract/add", "POST", {
      path: folderPath,
      mode
    });
    await updateWatchedFolderStatus();
    await checkPendingExtractions();
    console.log("[Auto-Extract] ✅ Folder added and checked for existing ZIPs:", folderPath);
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Add auto-extract folder failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("autoExtract:removeFolder", async (_event, folderPath) => {
  try {
    const data = await secureWorkerRequest("/auto_extract/remove", "POST", {
      path: folderPath
    });
    await updateWatchedFolderStatus();
    console.log("[Auto-Extract] ✅ Folder removed:", folderPath);
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Remove auto-extract folder failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("autoExtract:getList", async () => {
  try {
    const data = await secureWorkerRequest("/auto_extract/list");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Get auto-extract list failed:", error);
    return { success: false, error: error.message, data: { folders: [] } };
  }
});
ipcMain.handle("autoExtract:getPending", async () => {
  try {
    const data = await secureWorkerRequest("/auto_extract/pending");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Get pending extractions failed:", error);
    return { success: false, error: error.message, data: { requests: [] } };
  }
});
ipcMain.handle("autoExtract:approve", async (_event, requestId) => {
  try {
    const data = await secureWorkerRequest("/auto_extract/approve", "POST", {
      request_id: requestId
    });
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Approve extraction failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("autoExtract:reject", async (_event, requestId) => {
  try {
    const data = await secureWorkerRequest("/auto_extract/reject", "POST", {
      request_id: requestId
    });
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Reject extraction failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("autoExtract:checkPending", async () => {
  try {
    await checkPendingExtractions();
    return { success: true };
  } catch (error) {
    console.error("[IPC] Check pending extractions failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("ai:chat", async (_event, message) => {
  var _a, _b, _c, _d, _e;
  try {
    console.log("[AI] Received message:", message);
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY not found in environment variables");
    }
    const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const requestBody = {
      contents: [{
        parts: [{
          text: message
        }]
      }]
    };
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`API Error: ${response.status} - ${JSON.stringify(errorData)}`);
    }
    const data = await response.json();
    const text = ((_e = (_d = (_c = (_b = (_a = data.candidates) == null ? void 0 : _a[0]) == null ? void 0 : _b.content) == null ? void 0 : _c.parts) == null ? void 0 : _d[0]) == null ? void 0 : _e.text) || "No response generated";
    console.log("[AI] Response generated successfully");
    return { success: true, response: text };
  } catch (error) {
    console.error("[AI] Chat request failed:", error);
    return { success: false, error: error.message, response: null };
  }
});
ipcMain.handle("db:getConversations", async () => {
  try {
    const data = await secureWorkerRequest("/api/conversations");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Get conversations failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("db:createConversation", async (_event, title, model) => {
  try {
    const data = await secureWorkerRequest("/api/conversations", "POST", {
      title,
      model
    });
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Create conversation failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("db:deleteConversation", async (_event, conversationId) => {
  try {
    const data = await secureWorkerRequest(`/api/conversations/${conversationId}`, "DELETE");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Delete conversation failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("db:getMessages", async (_event, conversationId) => {
  try {
    const data = await secureWorkerRequest(`/api/conversations/${conversationId}/messages`);
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Get messages failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("db:addMessage", async (_event, messageData) => {
  try {
    const data = await secureWorkerRequest("/api/messages", "POST", messageData);
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Add message failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("db:logEvent", async (_event, eventType, eventCategory, eventData) => {
  try {
    const data = await secureWorkerRequest("/api/events", "POST", {
      event_type: eventType,
      event_category: eventCategory,
      event_data: eventData ? JSON.stringify(eventData) : null
    });
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Log event failed:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle("db:getStats", async () => {
  try {
    const data = await secureWorkerRequest("/api/stats");
    return { success: true, data };
  } catch (error) {
    console.error("[IPC] Get stats failed:", error);
    return { success: false, error: error.message };
  }
});
const PROTECTED_PATHS = [
  "C:\\Windows",
  "C:\\Program Files",
  "C:\\Program Files (x86)",
  "C:\\ProgramData",
  "C:\\System Volume Information",
  "C:\\$Recycle.Bin",
  process.env.SystemRoot || "C:\\Windows",
  process.env.ProgramFiles || "C:\\Program Files",
  process.env.ProgramData || "C:\\ProgramData"
];
function isProtectedPath(targetPath) {
  const normalized = path$1.normalize(targetPath).toUpperCase();
  return PROTECTED_PATHS.some((protectedPath) => {
    const normalizedProtected = path$1.normalize(protectedPath).toUpperCase();
    return normalized === normalizedProtected || normalized.startsWith(normalizedProtected + path$1.sep);
  });
}
function isDangerousCommand(command) {
  const targets = [];
  const deletePatterns = [
    /^(?:del|erase|rd|rmdir|rm)\s+(.+)$/i,
    /^Remove-Item\s+(.+)$/i,
    /^Remove-Item\s+-Path\s+(.+)$/i
  ];
  for (const pattern of deletePatterns) {
    const match = command.match(pattern);
    if (match) {
      const args = match[1].split(/\s+/);
      targets.push(...args.filter((arg) => !arg.startsWith("-") && arg.trim() !== ""));
      return { dangerous: true, targets };
    }
  }
  return { dangerous: false, targets: [] };
}
ipcMain.handle("terminal:execute", async (_event, command, currentDir) => {
  return new Promise((resolve) => {
    console.log("[Terminal] Executing command:", command, "in directory:", currentDir);
    const homeDir = os$1.homedir();
    const workingDir = currentDir || homeDir;
    const powershellPath = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
    const cdMatch = command.match(/^(?:cd|chdir|Set-Location)\s+(.+)$/i);
    if (cdMatch) {
      let targetDir = cdMatch[1].trim().replace(/^["']|["']$/g, "");
      if (!path$1.isAbsolute(targetDir)) {
        targetDir = path$1.resolve(workingDir, targetDir);
      }
      try {
        const stats = fs$1.statSync(targetDir);
        if (stats.isDirectory()) {
          console.log("[Terminal] Changed directory to:", targetDir);
          resolve({
            success: true,
            output: "",
            currentDir: targetDir
          });
        } else {
          resolve({
            success: false,
            output: `The directory name is invalid: ${targetDir}`,
            currentDir: workingDir,
            error: "Not a directory"
          });
        }
      } catch (err) {
        resolve({
          success: false,
          output: `Cannot find path '${targetDir}' because it does not exist.`,
          currentDir: workingDir,
          error: err.message
        });
      }
      return;
    }
    const dangerCheck = isDangerousCommand(command);
    if (dangerCheck.dangerous) {
      for (const target of dangerCheck.targets) {
        let fullPath = target;
        if (!path$1.isAbsolute(target)) {
          fullPath = path$1.resolve(workingDir, target);
        }
        if (isProtectedPath(fullPath)) {
          console.log("[Terminal] BLOCKED: Attempt to delete protected path:", fullPath);
          resolve({
            success: false,
            output: `🛡️ BLOCKED: Cannot delete system directory or file.
Path: ${fullPath}

This path is protected to prevent system damage.`,
            currentDir: workingDir,
            error: "Protected path"
          });
          return;
        }
      }
    }
    const escapedCommand = command.replace(/"/g, '`"');
    const fullCommand = `"${powershellPath}" -NoProfile -Command "${escapedCommand}"`;
    exec(
      fullCommand,
      {
        cwd: workingDir,
        maxBuffer: 1024 * 1024,
        // 1MB buffer
        windowsHide: true
      },
      (error, stdout, stderr) => {
        if (error) {
          console.error("[Terminal] Execution error:", error);
          resolve({
            success: false,
            output: stderr || error.message,
            currentDir: workingDir,
            error: error.message
          });
          return;
        }
        const output = stdout || stderr || "";
        console.log("[Terminal] Command executed successfully");
        resolve({
          success: true,
          output: output.trim(),
          currentDir: workingDir
        });
      }
    );
  });
});
let ptyProcess = null;
ipcMain.handle("terminal:start", async () => {
  try {
    if (ptyProcess) {
      ptyProcess.kill();
      ptyProcess = null;
    }
    let shell2;
    let shellArgs = [];
    if (process.platform === "win32") {
      shell2 = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
      console.log("[Terminal] Using shell:", shell2);
    } else {
      shell2 = process.env.SHELL || "/bin/bash";
    }
    ptyProcess = pty.spawn(shell2, shellArgs, {
      name: "xterm-256color",
      cols: 80,
      rows: 30,
      cwd: os$1.homedir(),
      env: process.env,
      // Use ConPTY on Windows 10+ for better PowerShell support
      useConpty: process.platform === "win32"
    });
    ptyProcess.onData((data) => {
      try {
        if (win && !win.isDestroyed()) {
          win.webContents.send("terminal:data", data);
        }
      } catch (error) {
        console.error("[Terminal] Error sending data to renderer:", error);
      }
    });
    ptyProcess.onExit(({ exitCode, signal }) => {
      console.log(`[Terminal] Process exited with code ${exitCode}, signal ${signal}`);
      if (win && !win.isDestroyed()) {
        win.webContents.send("terminal:exit", { exitCode, signal });
      }
      ptyProcess = null;
    });
    const shellName = shell2.includes("cmd") ? "Command Prompt" : shell2.includes("pwsh") ? "PowerShell 7" : shell2.includes("powershell") ? "PowerShell" : "Shell";
    console.log(`[Terminal] Started ${shellName} session`);
    return { success: true, shell: shellName };
  } catch (error) {
    console.error("[Terminal] Failed to start session:", error);
    return { success: false, error: error.message };
  }
});
ipcMain.on("terminal:write", (_event, data) => {
  if (ptyProcess) {
    try {
      ptyProcess.write(data);
    } catch (error) {
      console.error("[Terminal] Write error:", error);
      if (win) {
        win.webContents.send("terminal:error", "Terminal session has ended. Please restart.");
      }
      ptyProcess = null;
    }
  }
});
ipcMain.on("terminal:resize", (_event, cols, rows) => {
  if (ptyProcess) {
    try {
      ptyProcess.resize(cols, rows);
    } catch (error) {
      console.error("[Terminal] Resize error:", error);
    }
  }
});
ipcMain.on("terminal:stop", () => {
  if (ptyProcess) {
    ptyProcess.kill();
    ptyProcess = null;
    console.log("[Terminal] Session stopped");
  }
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    stopNotificationChecking();
    if (reconnectTimer) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
    }
    app.quit();
    win = null;
  }
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
app.whenReady().then(() => {
  createWindow();
  startReconnectionLoop();
});
export {
  MAIN_DIST,
  RENDERER_DIST,
  VITE_DEV_SERVER_URL
};
