const { app, BrowserWindow, ipcMain, shell, clipboard, Tray, Menu, nativeImage, powerSaveBlocker, safeStorage } = require("electron");
const { spawn: spawnChild } = require("node:child_process");
const path = require("path");
const {
  detectUsbDevice,
  getDeveloperModeStatus,
  revealDeveloperMode,
  applyGpsLocation,
  exportPairingFile,
  savePairingLocalCopy,
  clearGpsLocation,
  hasWifiPairing,
  ensureWifiPairing,
  pushPairingToApp,
  installIphoneApp,
  trustDevice,
  resolvePythonExecutable,
  resolvePymobiledevice3Cli,
  missingToolsMessage,
  humanizePmd3Error,
  isExpectedSpoofFailure,
  getSpawnEnv,
  getScriptsDir,
} = require("./usb");
const { ensurePymobiledevice3, isBundleReady, isBundleCurrent, removeLegacyEnv } = require("./python-setup");
const { diagnoseWindows, repairWindows } = require("./windows-driver");
const { configureErrorReporter, reportError, getRecentErrors } = require("./error-reporter");
const { configureAnalytics, trackEvent } = require("./analytics");
const { SESSION_EXPIRED_MESSAGE, createSessionGuard, nextPollDelay } = require("./autosync-session");

const SUPABASE_URL =
  process.env.ANYLOC_SUPABASE_URL || "https://gqkxnktprctdvpwvnqli.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.ANYLOC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdxa3hua3RwcmN0ZHZwd3ZucWxpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg3ODUxMTgsImV4cCI6MjEwNDM2MTExOH0.7kOHGgU1s1EDr0luSvDxvcGj3pyOt-8_79dX4sg8kXA";

let pendingLaunchConfig = null;
let mainWindowRef = null;
let spoofProcess = null;
let tray = null;

// ── Auto-sync: poll Supabase and apply GPS in a loop ──
const fs = require("node:fs");
// Pending poll (a setTimeout: the delay grows while polls fail) and run id:
// a stop or restart bumps the id, so a poll still in flight drops its result.
let autoSyncTimer = null;
let autoSyncActive = false;
let autoSyncRun = 0;
let autoSyncFailures = 0;
let autoSyncGuard = null;
let autoSyncSession = null;
let lastSyncedLoc = null;
let autoSyncSpoofChild = null;
let reapplyInterval = null;

function getSessionFilePath() {
  try {
    return path.join(app.getPath("userData"), "session.json");
  } catch {
    return path.join(__dirname, "..", "session.json");
  }
}

// The session holds a refresh token: encrypt it with the OS keychain (macOS
// Keychain, Windows DPAPI). Files written by older versions are plain JSON.
function saveSessionFile(session) {
  try {
    const json = JSON.stringify(session);
    const payload = safeStorage.isEncryptionAvailable()
      ? JSON.stringify({ v: 2, data: safeStorage.encryptString(json).toString("base64") })
      : json;
    const p = getSessionFilePath();
    const fd = fs.openSync(p, "w", 0o600);
    try { fs.writeFileSync(fd, payload); } finally { fs.closeSync(fd); }
  } catch {}
}

function loadSessionFile() {
  try {
    const stored = JSON.parse(fs.readFileSync(getSessionFilePath(), "utf-8"));
    if (stored?.v === 2 && typeof stored.data === "string") {
      return JSON.parse(safeStorage.decryptString(Buffer.from(stored.data, "base64")));
    }
    if (stored?.access_token && safeStorage.isEncryptionAvailable()) {
      saveSessionFile(stored);
    }
    return stored;
  } catch {
    return null;
  }
}

function clearSessionFile() {
  try { fs.unlinkSync(getSessionFilePath()); } catch {}
}

// Auto-sync keeps one live_location.py stream open and writes each new
// location to its stdin, so a change lands in well under a second instead of
// paying for Python start-up, the Wi-Fi lookup and a new tunnel every time.
// Not `simulate-location set`: it blocks its asyncio loop in wait_return(),
// which starves the userspace tunnel, so the iPhone snaps back to its real
// position after a few seconds (and at once on Windows, where it reads stdin).
//
// spoofTarget is the location last written; it is reported "applied" once the
// stream has caught up with every line written so far. `reported` keeps the
// 5 s re-apply loop from toasting the same error over and over.
let spoofTarget = null;

const LOCKED_STATUS = "Déverrouille ton iPhone et garde l'écran allumé : Anyloc le prépare.";

function spawnSpoofChild() {
  const python = resolvePythonExecutable();
  if (!python) return null;

  const child = spawnChild(
    python,
    [path.join(getScriptsDir(), "live_location.py"), "stream"],
    { env: getSpawnEnv(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true }
  );
  child.stdin.on("error", () => {});

  let pending = 0;
  let stderr = "";
  child.writeLine = (line) => {
    if (line !== "clear") pending += 1;
    child.stdin.write(`${line}\n`);
  };

  child.stdout.on("data", (chunk) => {
    const lines = chunk.toString().split("\n").map((line) => line.trim());
    // Apple's image can't be mounted while the iPhone is locked: the script
    // waits for it to be unlocked, the customer is asked to do it.
    if (lines.includes("locked") && spoofTarget?.child === child && !spoofTarget.applied) {
      sendSyncStatus(LOCKED_STATUS, false, spoofTarget.loc);
    }
    const applied = lines.filter((line) => line === "applied").length;
    if (!applied) return;
    pending = Math.max(0, pending - applied);
    const target = spoofTarget;
    if (pending || !target || target.child !== child || target.applied) return;
    target.applied = true;
    target.reported.error = false;
    if (!target.reported.applied) {
      target.reported.applied = true;
      const { loc } = target;
      sendSyncStatus(`GPS: ${loc.name || `${loc.lat}, ${loc.lng}`}`, false, loc, { applied: true });
    }
  });
  child.stderr.on("data", (chunk) => {
    const msg = chunk.toString().trim();
    stderr += `${msg}\n`;
    if (msg && !msg.includes("WARNING")) console.log("[Spoof]", msg);
  });
  child.on("close", () => {
    if (autoSyncSpoofChild === child) autoSyncSpoofChild = null;
    // Killed on purpose (live mode, stop), already applied (the re-apply loop
    // reconnects quietly) or never asked for a location: only a location that
    // never landed is an error.
    const target = spoofTarget;
    if (child.killed || !target || target.child !== child || target.applied || target.reported.error) return;
    target.reported.error = true;
    target.reported.applied = false;
    // A locked iPhone is the customer's to unlock, not a bug to report.
    if (!isExpectedSpoofFailure(stderr)) {
      reportError("spoof/apply", stderr.trim().slice(-2000) || "live_location.py exited without applying");
    }
    sendSyncStatus(humanizePmd3Error(stderr), true, target.loc);
  });

  autoSyncSpoofChild = child;
  return child;
}

// Opens the stream ahead of the first location so even that one is instant.
// Failures stay quiet here: they are reported once a location is asked for.
function prewarmSpoofChild() {
  if (!autoSyncSpoofChild && !liveActive && !toolsUpgrade) spawnSpoofChild();
}

function applySpoofOnce(loc, reported) {
  const child = autoSyncSpoofChild || spawnSpoofChild();
  if (!child) {
    if (!reported.error) {
      reported.error = true;
      reportError("spoof/missing-tools", missingToolsMessage());
      sendSyncStatus(missingToolsMessage(), true, loc);
    }
    return false;
  }

  spoofTarget = { loc, reported, child, applied: false };
  child.writeLine(`${loc.lat} ${loc.lng}`);
  return true;
}

// Clears through the open stream when there is one, keeping it for the next
// location; otherwise a one-off live_location.py clear.
function clearSpoof() {
  holdAwake(false);
  if (reapplyInterval) {
    clearInterval(reapplyInterval);
    reapplyInterval = null;
  }
  spoofTarget = null;
  if (autoSyncSpoofChild) {
    autoSyncSpoofChild.writeLine("clear");
    return;
  }
  clearGpsLocation({}).catch(() => {});
}

function killSpoofProcess() {
  holdAwake(false);
  if (autoSyncSpoofChild) {
    try { autoSyncSpoofChild.kill("SIGTERM"); } catch {}
    autoSyncSpoofChild = null;
  }
  if (reapplyInterval) {
    clearInterval(reapplyInterval);
    reapplyInterval = null;
  }
}

function sendSyncStatus(message, error, location, extra = {}) {
  if (mainWindowRef) {
    mainWindowRef.webContents.send("autosync:status", {
      active: true,
      message,
      error: !!error,
      location,
      ...extra,
    });
  }
}

// iOS drops the simulated location as soon as the computer stops talking to
// the iPhone, so the computer must not fall asleep while a location is on.
// (Closing a laptop lid still sleeps it: nothing an app can do about that.)
let awakeBlockerId = null;

function holdAwake(on) {
  if (on && awakeBlockerId === null) {
    awakeBlockerId = powerSaveBlocker.start("prevent-app-suspension");
  } else if (!on && awakeBlockerId !== null) {
    powerSaveBlocker.stop(awakeBlockerId);
    awakeBlockerId = null;
  }
}

function startReapplyLoop(loc) {
  if (reapplyInterval) clearInterval(reapplyInterval);
  holdAwake(true);

  const reported = { applied: false, error: false };
  applySpoofOnce(loc, reported);

  reapplyInterval = setInterval(() => {
    if (!autoSyncSpoofChild) {
      applySpoofOnce(loc, reported);
      console.log("[AutoSync] Re-applied GPS (process died)");
    }
  }, 5000);
}

function startAutoSync(session) {
  stopAutoSync();
  if (!session?.access_token || !session?.user?.id) return;
  autoSyncSession = session;
  saveSessionFile(session);
  console.log("[AutoSync] Started — polling every 1s (backs off to 30s on errors), re-apply every 5s");
  prewarmSpoofChild();

  autoSyncActive = true;
  autoSyncFailures = 0;
  autoSyncGuard = createSessionGuard({ refresh: refreshSession });
  const run = ++autoSyncRun;
  scheduleAutoSyncPoll(run, nextPollDelay(0));
}

function scheduleAutoSyncPoll(run, delay) {
  if (run !== autoSyncRun) return;
  autoSyncTimer = setTimeout(() => void runAutoSyncPoll(run), delay);
}

async function runAutoSyncPoll(run) {
  if (run !== autoSyncRun) return;
  // Walking or playing a route from this computer drives the GPS directly.
  // During a tools upgrade pip is replacing the files the spoof runs from.
  const ok = liveActive || toolsUpgrade ? true : await pollAutoSyncOnce(run);
  if (run !== autoSyncRun) return;
  autoSyncFailures = ok ? 0 : autoSyncFailures + 1;
  scheduleAutoSyncPoll(run, nextPollDelay(autoSyncFailures));
}

/** One poll of the chosen location. Returns false when it failed (backoff). */
async function pollAutoSyncOnce(run) {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/location_settings?user_id=eq.${autoSyncSession.user.id}&select=name,lat,lng,is_active,updated_at`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${autoSyncSession.access_token}`,
        },
      }
    );
    if (run !== autoSyncRun) return true;
    if (res.status === 401) {
      // Dead token: one immediate renewal, else a clean logout.
      const outcome = await autoSyncGuard.onUnauthorized(autoSyncSession);
      if (run !== autoSyncRun) return true;
      if (outcome.action === "renewed") return true;
      expireAutoSyncSession();
      return false;
    }
    if (!res.ok) {
      reportError("autosync/fetch", `HTTP ${res.status}`, { http_status: res.status });
      return false;
    }
    autoSyncGuard.onSuccess();
    const rows = await res.json();
    if (!rows.length) return true;

    const loc = rows[0];

    // Check if location changed
    const changed =
      !lastSyncedLoc ||
      lastSyncedLoc.lat !== loc.lat ||
      lastSyncedLoc.lng !== loc.lng ||
      lastSyncedLoc.is_active !== loc.is_active ||
      // Choosing the same place again must re-apply it and report back.
      lastSyncedLoc.updated_at !== loc.updated_at;

    if (!changed) return true;
    lastSyncedLoc = loc;

    if (!loc.is_active) {
      clearSpoof();
      console.log("[AutoSync] GPS cleared");
      sendSyncStatus("GPS réinitialisé", false, loc);
      return true;
    }

    // New location — start re-apply loop
    const name = loc.name || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`;
    sendSyncStatus(`GPS: ${name}`, false, loc);
    startReapplyLoop(loc);
    return true;
  } catch (err) {
    // "fetch failed": no network on the user's side, nothing we could fix.
    if (err?.message !== "fetch failed") reportError("autosync", err);
    return false;
  }
}

/**
 * The session could not be renewed: stop polling, forget the saved session
 * and send the window to the login screen ("Reconnecte-toi"), which also
 * resets the GPS like the logout button does.
 */
function expireAutoSyncSession() {
  console.log("[AutoSync] Session expired — logging out");
  stopAutoSync();
  clearSessionFile();
  currentSession = null;
  try { trackEvent("autosync_session_expired", {}); } catch {}
  try { mainWindowRef?.webContents.send("setup:session-expired", { message: SESSION_EXPIRED_MESSAGE }); } catch {}
}

function stopAutoSync() {
  stopLive();
  autoSyncRun += 1;
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = null;
  }
  if (autoSyncActive) {
    autoSyncActive = false;
    autoSyncGuard = null;
    lastSyncedLoc = null;
    killSpoofProcess();
    console.log("[AutoSync] Stopped");
  }
}

// ── Live control (walk / route playback) ──
// While the user walks or plays a route from this computer, the location is
// driven straight over USB and auto-sync stops applying Supabase updates.
// Walking keeps one live_location.py process open (a single DVT session) and
// feeds it "lat lng" lines; respawning `simulate-location set` per step made
// the position jump every ~2 s. Routes are replayed with `simulate-location play`.
let liveActive = false;
let liveChild = null;
let liveStream = null;

function killLiveChild() {
  if (liveChild) {
    try { liveChild.kill("SIGTERM"); } catch {}
    liveChild = null;
  }
  liveStream = null;
}

function logLiveOutput(chunk) {
  const msg = chunk.toString().trim();
  if (msg && !msg.includes("WARNING")) console.log("[Live]", msg);
}

function ensureLiveStream() {
  if (liveStream) return liveStream;
  const python = resolvePythonExecutable();
  if (!python) return null;
  killLiveChild();

  const child = spawnChild(
    python,
    [path.join(getScriptsDir(), "live_location.py"), "stream"],
    { env: getSpawnEnv(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true }
  );
  liveChild = child;
  liveStream = child;
  child.on("close", () => {
    if (liveChild === child) liveChild = null;
    if (liveStream === child) liveStream = null;
  });
  child.stdin.on("error", () => {});
  child.stderr.on("data", logLiveOutput);
  return child;
}

// Routes go through live_location.py too: pymobiledevice3's `simulate-location
// play` blocks its loop once the route ends, so the iPhone dropped the last point.
function spawnLive(liveArgs) {
  const python = resolvePythonExecutable();
  if (!python) return false;
  killLiveChild();

  const child = spawnChild(
    python,
    [path.join(getScriptsDir(), "live_location.py"), ...liveArgs],
    { env: getSpawnEnv(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true }
  );
  child.stdin.on("error", () => {});
  liveChild = child;
  child.on("close", () => {
    if (liveChild === child) liveChild = null;
  });
  child.stderr.on("data", logLiveOutput);
  return true;
}

function enterLive() {
  liveActive = true;
  killSpoofProcess();
  holdAwake(true);
}

function liveMove(lat, lng) {
  enterLive();
  const stream = ensureLiveStream();
  if (!stream) return { ok: false, message: missingToolsMessage() };
  stream.stdin.write(`${lat} ${lng}\n`);
  return { ok: true };
}

function playRoute(gpx) {
  if (!resolvePythonExecutable()) return { ok: false, message: missingToolsMessage() };
  enterLive();
  const file = path.join(app.getPath("temp"), "anyloc-route.gpx");
  fs.writeFileSync(file, gpx, "utf8");
  spawnLive(["play", file]);
  return { ok: true };
}

function stopLive() {
  if (!liveActive) return;
  liveActive = false;
  killLiveChild();
  holdAwake(false);
  // Re-apply whatever Supabase holds on the next auto-sync poll.
  lastSyncedLoc = null;
}

// Installs from older app versions keep an outdated pymobiledevice3 (GPS never
// held on 4.14.16). Upgrade it in the background at launch; auto-sync waits.
let toolsUpgrade = null;

function upgradeToolsIfOutdated() {
  if (toolsUpgrade || !isBundleReady() || isBundleCurrent()) return toolsUpgrade;
  console.log("[Tools] Updating pymobiledevice3...");
  toolsUpgrade = ensurePymobiledevice3()
    .then((result) => {
      if (!result.ok) reportError("tools/update", result.message);
      if (result.ok) require("./usb").clearCachedPaths();
      return result;
    })
    .finally(() => {
      toolsUpgrade = null;
      // Re-apply the current location with the new tools.
      lastSyncedLoc = null;
    });
  return toolsUpgrade;
}

function tryAutoStartSync() {
  const saved = loadSessionFile();
  if (saved?.access_token && saved?.user?.id) {
    console.log("[AutoSync] Auto-starting with saved session");
    startAutoSync(saved);
    currentSession = saved;
    void keepSessionFresh();
  }
}

function parseSetupUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "anyloc-setup:") return null;
    // anyloc.io/desktop/connect: one-time login link from the logged-in browser.
    const tokenHash = url.searchParams.get("token_hash")?.trim();
    if (tokenHash) return { tokenHash };
    const token = url.searchParams.get("token")?.trim();
    const apiBaseUrl = url.searchParams.get("api")?.trim();
    if (!token) return null;
    return { token, apiBaseUrl };
  } catch {
    return null;
  }
}

function deliverLaunchConfig(window) {
  if (!window || !pendingLaunchConfig) return;
  window.webContents.send("setup:launch-config", pendingLaunchConfig);
  pendingLaunchConfig = null;
}

async function handleSetupUrl(rawUrl) {
  let config = parseSetupUrl(rawUrl);
  if (!config) return;
  if (config.tokenHash) {
    const session = await exchangeLoginLink(config.tokenHash);
    config = session
      ? { session }
      : { error: "Le lien de connexion a expiré. Reclique sur « Se connecter avec anyloc.io »." };
  }
  pendingLaunchConfig = config;
  if (mainWindowRef) {
    if (mainWindowRef.isMinimized()) mainWindowRef.restore();
    mainWindowRef.focus();
    deliverLaunchConfig(mainWindowRef);
  }
}

function createTray() {
  // macOS: black "Template" image so the menu bar tints it for light/dark mode.
  // Electron picks up the @2x file automatically on Retina screens.
  const icon = nativeImage.createFromPath(
    path.join(__dirname, "tray", process.platform === "darwin" ? "trayTemplate.png" : "tray-win.png")
  );
  if (process.platform === "darwin") icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("Anyloc");

  const updateTrayMenu = () => {
    const syncActive = autoSyncActive;
    const locName = lastSyncedLoc?.name || (lastSyncedLoc ? `${lastSyncedLoc.lat.toFixed(4)}, ${lastSyncedLoc.lng.toFixed(4)}` : null);
    const statusLabel = syncActive
      ? locName ? `GPS: ${locName}` : "En attente..."
      : "Sync inactif";

    const menu = Menu.buildFromTemplate([
      { label: "Anyloc", enabled: false },
      { type: "separator" },
      { label: statusLabel, enabled: false },
      { type: "separator" },
      {
        label: "Ouvrir la fenêtre",
        click: () => revealMainWindow(),
      },
      { type: "separator" },
      {
        label: "Quitter",
        click: () => {
          stopAutoSync();
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
  };

  updateTrayMenu();
  setInterval(updateTrayMenu, 5000);
  tray.on("click", () => revealMainWindow());
  tray.on("double-click", () => revealMainWindow());
}

function revealMainWindow() {
  const wasHidden =
    !mainWindowRef || mainWindowRef.isDestroyed() || !mainWindowRef.isVisible();

  if (!mainWindowRef || mainWindowRef.isDestroyed()) {
    createWindow();
  }
  if (mainWindowRef.isMinimized()) mainWindowRef.restore();
  mainWindowRef.show();
  mainWindowRef.focus();
  if (wasHidden && !mainWindowRef.webContents.isLoading()) {
    mainWindowRef.webContents.send("app:show-guide");
  }
}

function createWindow() {
  const isMac = process.platform === "darwin";
  const previewApp = process.argv.includes("--preview-app");
  const previewGuide = previewApp || process.argv.includes("--preview-guide");
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: "Anyloc",
    ...(isMac
      ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 16, y: 16 } }
      : { autoHideMenuBar: true }),
    backgroundColor: "#fafafa",
    webPreferences: {
      preload: path.join(
        __dirname,
        previewGuide ? "preview-preload.js" : "preload.js"
      ),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindowRef = window;
  window.loadFile(
    path.join(__dirname, "renderer", previewGuide ? "preview.html" : "index.html"),
    previewApp ? { hash: "app" } : undefined
  );

  window.webContents.on("did-finish-load", () => {
    deliverLaunchConfig(window);
  });

  window.on("close", (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      window.hide();
    }
  });

  window.on("closed", () => {
    if (mainWindowRef === window) mainWindowRef = null;
  });
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, commandLine) => {
    const setupUrl = commandLine.find((entry) =>
      entry.startsWith("anyloc-setup://")
    );
    if (setupUrl) handleSetupUrl(setupUrl);
    revealMainWindow();
  });
}

// ── Auth IPC ──

async function supabaseFetch(endpoint, options = {}) {
  const url = `${SUPABASE_URL}/auth/v1${endpoint}`;
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
    ...options.headers,
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// ── Session freshness ──
// Supabase access tokens last ~1 h. Without refreshing, auto-sync and every
// API call fail silently after an hour and the next launch logs the user out.

let currentSession = null;

async function exchangeLoginLink(tokenHash) {
  try {
    const res = await supabaseFetch("/verify", {
      method: "POST",
      body: JSON.stringify({ type: "magiclink", token_hash: tokenHash }),
    });
    return res.ok && res.data?.access_token && res.data?.user ? res.data : null;
  } catch {
    return null;
  }
}

// Refresh tokens are single-use: concurrent callers share one request.
const refreshesInFlight = new Map();

function refreshSession(session) {
  const refreshToken = session?.refresh_token;
  if (!refreshToken) return Promise.resolve(null);
  if (!refreshesInFlight.has(refreshToken)) {
    const request = supabaseFetch("/token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
      .then((res) => (res.ok && res.data?.access_token ? res.data : null))
      .catch(() => null)
      .then((fresh) => {
        if (fresh) adoptSession(fresh);
        return fresh;
      })
      .finally(() => setTimeout(() => refreshesInFlight.delete(refreshToken), 30000));
    refreshesInFlight.set(refreshToken, request);
  }
  return refreshesInFlight.get(refreshToken);
}

function tokenExpiresAt(session) {
  if (session?.expires_at) return session.expires_at * 1000;
  try {
    const payload = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString());
    return payload.exp * 1000;
  } catch {
    return 0;
  }
}

function adoptSession(session) {
  currentSession = session;
  if (autoSyncSession) {
    autoSyncSession = session;
    saveSessionFile(session);
  }
  try { mainWindowRef?.webContents.send("setup:session", session); } catch {}
}

async function keepSessionFresh() {
  if (!currentSession || tokenExpiresAt(currentSession) - Date.now() > 10 * 60 * 1000) return;
  await refreshSession(currentSession);
}

setInterval(() => void keepSessionFresh(), 60 * 1000);

ipcMain.handle("setup:set-session", (_event, session) => {
  currentSession = session?.access_token ? session : null;
  void keepSessionFresh();
});

ipcMain.handle("setup:auth", async (_event, action, payload) => {
  try {
    if (action === "login") {
      const res = await supabaseFetch("/token?grant_type=password", {
        method: "POST",
        body: JSON.stringify({
          email: payload.email,
          password: payload.password,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          message:
            res.data?.error_description ||
            res.data?.msg ||
            "Email ou mot de passe incorrect. Si tu as payé sans mot de passe : anyloc.io → Mon compte → choisis-en un.",
        };
      }
      return { ok: true, session: res.data };
    }

    if (action === "signup") {
      const res = await supabaseFetch("/signup", {
        method: "POST",
        body: JSON.stringify({
          email: payload.email,
          password: payload.password,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          message: res.data?.error_description || res.data?.msg || "Erreur lors de la création du compte.",
        };
      }
      if (res.data?.access_token) {
        return { ok: true, session: res.data };
      }
      return {
        ok: true,
        session: null,
        message: "Vérifie ton email pour confirmer ton compte.",
      };
    }

    if (action === "verify") {
      // The main process may already hold a newer token for this user (it
      // refreshed in the background); the renderer's copy is then stale.
      if (currentSession && currentSession.user?.id === payload.session?.user?.id) {
        payload = { ...payload, session: currentSession };
      }
      const token = payload.session?.access_token;
      if (!token) return { ok: false };
      const res = await supabaseFetch("/user", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) return { ok: true, session: { ...payload.session, user: res.data } };
      // Expired access token: the refresh token keeps the user logged in.
      const fresh = await refreshSession(payload.session);
      return fresh ? { ok: true, session: fresh } : { ok: false };
    }

    if (action === "oauth") {
      const provider = payload?.provider;
      if (!provider) return { ok: false, message: "Provider manquant." };

      return new Promise((resolve) => {
        const redirectUri = `${SUPABASE_URL}/auth/v1/callback`;
        const authUrl = `${SUPABASE_URL}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(redirectUri)}`;

        const authWin = new BrowserWindow({
          width: 600,
          height: 700,
          title: `Connexion ${provider}`,
          parent: mainWindowRef,
          modal: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
          },
        });

        let resolved = false;

        const handleNavigation = (url) => {
          if (resolved) return;
          try {
            const parsed = new URL(url);
            const hash = parsed.hash?.substring(1);
            if (!hash) return;

            const params = new URLSearchParams(hash);
            const accessToken = params.get("access_token");
            const refreshToken = params.get("refresh_token");

            if (accessToken) {
              resolved = true;
              authWin.close();
              supabaseFetch("/user", {
                method: "GET",
                headers: { Authorization: `Bearer ${accessToken}` },
              }).then((userRes) => {
                if (userRes.ok) {
                  resolve({
                    ok: true,
                    session: {
                      access_token: accessToken,
                      refresh_token: refreshToken,
                      user: userRes.data,
                    },
                  });
                } else {
                  resolve({ ok: false, message: "Impossible de récupérer le profil." });
                }
              });
            }
          } catch {}
        };

        authWin.webContents.on("will-redirect", (_event, url) => {
          handleNavigation(url);
        });

        authWin.webContents.on("did-navigate", (_event, url) => {
          handleNavigation(url);
        });

        authWin.on("closed", () => {
          if (!resolved) resolve({ ok: false, message: "Connexion annulée." });
        });

        authWin.loadURL(authUrl);
      });
    }

    return { ok: false, message: "Action inconnue." };
  } catch (err) {
    return { ok: false, message: `Erreur réseau : ${err.message}` };
  }
});

// ── Platform / config ──

ipcMain.handle("setup:get-platform", () => {
  if (process.platform === "darwin") return "mac";
  if (process.platform === "win32") return "win";
  return process.platform;
});

ipcMain.handle("setup:get-version", () => app.getVersion());

ipcMain.handle("setup:get-launch-config", () => {
  const config = pendingLaunchConfig;
  pendingLaunchConfig = null;
  return config;
});

// ── USB / install ──

ipcMain.handle("setup:ensure-tools", async (event) => {
  const { clearCachedPaths } = require("./usb");
  if (toolsUpgrade) await toolsUpgrade;
  const result = await ensurePymobiledevice3((progress) => {
    try { event.sender.send("setup:tools-progress", progress); } catch {}
  });
  if (result.ok) clearCachedPaths();
  else reportError("tools/install", result.message);
  return result;
});

ipcMain.handle("setup:tools-ready", () => {
  if (isBundleReady()) return isBundleCurrent();
  return !!resolvePymobiledevice3Cli();
});

// While the iPhone is plugged in, pair it for Wi-Fi once so it keeps working
// unplugged. One attempt per device per launch: an iPhone below iOS 17 fails
// every time and the UI polls this every 3 s.
const wifiPairingAttempted = new Set();

function pairForWifi(udid) {
  if (!udid || wifiPairingAttempted.has(udid) || hasWifiPairing(udid)) return;
  wifiPairingAttempted.add(udid);
  ensureWifiPairing({ udid }).then((result) => {
    console.log("[Wi-Fi]", result.ok ? `Paired ${udid}` : `Pairing failed: ${result.message}`);
  });
}

// Hands the iPhone app its pairing record so it works with no computer at all.
// Once per device per launch once it lands; retried every minute until the
// Anyloc app is installed on the iPhone.
const appPairingDone = new Set();
const appPairingLastTry = new Map();

function pairForApp(udid) {
  if (!udid || appPairingDone.has(udid)) return;
  if (Date.now() - (appPairingLastTry.get(udid) || 0) < 60000) return;
  appPairingLastTry.set(udid, Date.now());
  pushPairingToApp({ udid }).then((result) => {
    if (result.ok) appPairingDone.add(udid);
    console.log("[App pairing]", result.ok ? `Pushed to ${udid}` : `Push failed: ${result.message}`);
  });
}

// Last USB check, for "Copier le diagnostic".
let lastUsbCheck = null;

ipcMain.handle("setup:check-usb", async (_event, payload) => {
  const device = await detectUsbDevice({
    installTools: payload?.installTools !== false,
  });
  if (device.connected) pairForWifi(device.udid);
  if (device.connected) pairForApp(device.udid);
  // Windows needs Apple's service + USB driver before usbmux sees anything.
  const windows = !device.connected && process.platform === "win32" ? await diagnoseWindows() : null;
  lastUsbCheck = { at: new Date().toISOString(), ...device, windows };
  return {
    ...device,
    wifiPaired: hasWifiPairing(device.connected ? device.udid : null),
    windowsStage: windows?.stage ?? null,
  };
});

ipcMain.handle("setup:trust-device", async (_event, payload) => {
  const result = await trustDevice({ udid: payload?.udid ?? null });
  if (result.error) reportError("usb/trust", result.error);
  lastUsbCheck = { ...lastUsbCheck, trust: result };
  return result;
});

ipcMain.handle("setup:prepare-windows", async (event) => {
  const result = await repairWindows((progress) => {
    try { event.sender.send("setup:windows-progress", progress); } catch {}
  });
  lastUsbCheck = { ...lastUsbCheck, repair: { ok: result.ok, diagnosis: result.diagnosis } };
  return result;
});

ipcMain.handle("setup:copy-diagnostic", () => {
  const report = {
    app: app.getVersion(),
    os: `${process.platform} ${require("node:os").release()} ${process.arch}`,
    toolsReady: isBundleReady(),
    account: currentSession?.user?.id ?? "non connecté",
    usb: lastUsbCheck,
    recentErrors: getRecentErrors(),
  };
  clipboard.writeText(JSON.stringify(report, null, 2));
  return { ok: true };
});

ipcMain.handle("setup:track", (_event, name, properties, onceKey) => {
  if (typeof name === "string") trackEvent(name, properties || {}, onceKey ?? null);
});

ipcMain.handle("setup:open-external", async (_event, url) => {
  const raw = String(url || "");
  if (!raw) return { ok: false };

  const allowedExact = new Set([
    "https://www.python.org/downloads/windows/",
  ]);
  if (allowedExact.has(raw)) {
    await shell.openExternal(raw);
    return { ok: true };
  }

  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname === "anyloc.io" ||
        parsed.hostname === "www.anyloc.io" ||
        parsed.hostname.endsWith(".anyloc.io"))
    ) {
      await shell.openExternal(raw);
      return { ok: true };
    }
  } catch {
    // Invalid URL — fall through.
  }

  return { ok: false };
});

// QR code to LocalDevVPN on the App Store (onboarding, annual plan), made
// locally so it works offline.
ipcMain.handle("setup:localdevvpn-qr", async () => {
  const QRCode = require("qrcode");
  return QRCode.toDataURL("https://apps.apple.com/app/localdevvpn/id6755608044", {
    width: 264,
    margin: 1,
    color: { dark: "#18181b", light: "#ffffff" },
  });
});

ipcMain.handle("setup:devmode-status", async (_event, payload) => {
  return getDeveloperModeStatus({ udid: payload?.udid ?? null });
});

// ── iPhone app (annual plan): registered + installed straight over USB ──

const ANYLOC_API = process.env.ANYLOC_API_URL || "https://www.anyloc.io";

async function anylocApi(pathname, options = {}) {
  if (!currentSession?.access_token) {
    return { ok: false, message: "Reconnecte-toi à ton compte Anyloc." };
  }
  await keepSessionFresh();
  try {
    const res = await fetch(`${ANYLOC_API}${pathname}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${currentSession.access_token}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
    const data = await res.json().catch(() => ({}));
    return res.ok
      ? { ok: true, ...data }
      : { ok: false, message: data.error || "Le serveur Anyloc ne répond pas. Réessaie dans un instant." };
  } catch {
    return { ok: false, message: "Pas de connexion internet. Vérifie ta connexion et réessaie." };
  }
}

ipcMain.handle("setup:iphone-app-status", () => anylocApi("/api/ios/desktop"));

ipcMain.handle("setup:iphone-app-register", (_event, payload) =>
  anylocApi("/api/ios/desktop", {
    method: "POST",
    body: JSON.stringify({ udid: payload?.udid }),
  })
);

ipcMain.handle("setup:iphone-app-install", async (_event, payload) => {
  const udid = payload?.udid;
  const status = await anylocApi("/api/ios/desktop");
  if (!status.ok) return status;
  if (!status.ipaUrl) return { ok: false, message: "Ton app n'est pas encore prête. Réessaie dans une minute." };

  const ipaPath = path.join(app.getPath("temp"), `Anyloc-${Date.now()}.ipa`);
  try {
    const res = await fetch(status.ipaUrl);
    if (!res.ok) throw new Error(String(res.status));
    fs.writeFileSync(ipaPath, Buffer.from(await res.arrayBuffer()));
  } catch {
    return { ok: false, message: "Téléchargement de l'app impossible. Vérifie ta connexion et réessaie." };
  }

  try {
    const result = await installIphoneApp({ udid, ipaPath });
    // Hand the app its pairing record right away so it works unplugged.
    if (result.ok) {
      appPairingDone.delete(udid);
      appPairingLastTry.delete(udid);
      pairForApp(udid);
    }
    return result;
  } finally {
    fs.rmSync(ipaPath, { force: true });
  }
});

ipcMain.handle("setup:reveal-devmode", async (_event, payload) => {
  return revealDeveloperMode({ udid: payload?.udid ?? null });
});

ipcMain.handle("setup:apply-gps", async (_event, payload) => {
  return applyGpsLocation({
    udid: payload?.udid ?? null,
    token: payload?.token ?? "",
    apiBaseUrl: payload?.apiBaseUrl ?? "https://www.anyloc.io",
  });
});

// GPS direct — spawn persistent Python process that holds the DVT connection open
ipcMain.handle("setup:apply-gps-direct", async (_event, payload) => {
  const udid = payload?.udid ?? null;
  const lat = payload?.lat;
  const lng = payload?.lng;

  if (lat == null || lng == null) {
    return { ok: false, message: "Coordonnées manquantes." };
  }

  // Kill previous spoof process
  if (spoofProcess) {
    try { spoofProcess.kill("SIGTERM"); } catch {}
    spoofProcess = null;
  }

  const python = resolvePythonExecutable();
  if (!python) {
    return { ok: false, message: missingToolsMessage() };
  }

  const scriptPath = path.join(getScriptsDir(), "spoof_loop.py");
  const args = [scriptPath, `--lat=${lat}`, `--lng=${lng}`];
  if (udid) args.push(`--udid=${udid}`);

  return new Promise((resolve) => {
    const child = spawnChild(python, args, {
      env: getSpawnEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let resolved = false;

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
      if (!resolved) {
        const lines = stdout.split("\n").filter(Boolean);
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line);
            resolved = true;
            if (parsed.ok) {
              spoofProcess = child;
            }
            resolve(parsed);
            return;
          } catch {}
        }
      }
    });

    child.stderr.on("data", (chunk) => {
      if (!resolved) {
        resolved = true;
        resolve({ ok: false, message: chunk.toString().trim() });
      }
    });

    child.on("close", () => {
      if (spoofProcess === child) spoofProcess = null;
      if (!resolved) {
        resolved = true;
        resolve({ ok: false, message: "Le processus GPS s'est arrêté." });
      }
    });

    setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve({ ok: false, message: "Timeout — impossible de simuler le GPS." });
      }
    }, 15000);
  });
});

// Clear simulated location — kill the persistent process
ipcMain.handle("setup:clear-gps", async (_event, payload) => {
  if (spoofProcess) {
    try { spoofProcess.kill("SIGTERM"); } catch {}
    spoofProcess = null;
  }
  return clearGpsLocation({ udid: payload?.udid ?? null });
});

ipcMain.handle("setup:export-pairing", async (_event, payload) => {
  return exportPairingFile({
    udid: payload?.udid ?? null,
    token: payload?.token ?? "",
    apiBaseUrl: payload?.apiBaseUrl ?? "https://www.anyloc.io",
  });
});

ipcMain.handle("setup:save-pairing-local", async (_event, payload) => {
  return savePairingLocalCopy({
    sourcePath: payload?.sourcePath ?? null,
    udid: payload?.udid ?? null,
  });
});

// ── Auto-sync IPC ──

ipcMain.handle("setup:start-autosync", async (_event, payload) => {
  const session = payload?.session;
  if (!session?.access_token || !session?.user?.id) {
    return { ok: false, message: "Session manquante." };
  }
  startAutoSync(session);
  return { ok: true, message: "Auto-sync démarré." };
});

ipcMain.handle("setup:stop-autosync", async () => {
  stopAutoSync();
  clearSessionFile();
  if (spoofProcess) {
    try { spoofProcess.kill("SIGTERM"); } catch {}
    spoofProcess = null;
  }
  await clearGpsLocation({});
  return { ok: true, message: "Auto-sync arrêté, GPS réinitialisé." };
});

ipcMain.handle("setup:live-move", async (_event, payload) => {
  if (payload?.lat == null || payload?.lng == null) {
    return { ok: false, message: "Coordonnées manquantes." };
  }
  return liveMove(payload.lat, payload.lng);
});

ipcMain.handle("setup:play-route", async (_event, payload) => {
  if (!payload?.gpx) return { ok: false, message: "Trajet vide." };
  return playRoute(payload.gpx);
});

ipcMain.handle("setup:stop-live", async () => {
  stopLive();
  return { ok: true };
});

ipcMain.handle("setup:autosync-status", async () => {
  return { active: autoSyncActive };
});

ipcMain.handle("setup:show-item-in-folder", async (_event, payload) => {
  if (!payload?.path) return { ok: false, message: "Chemin manquant." };
  shell.showItemInFolder(payload.path);
  return { ok: true };
});

// ── App lifecycle ──

app.isQuitting = false;

app.on("before-quit", () => {
  app.isQuitting = true;
});

app.whenReady().then(() => {
  configureErrorReporter({
    apiBaseUrl: ANYLOC_API,
    appVersion: app.getVersion(),
    getAccessToken: () => currentSession?.access_token ?? null,
  });
  configureAnalytics({
    apiBaseUrl: ANYLOC_API,
    appVersion: app.getVersion(),
    getAccessToken: () => currentSession?.access_token ?? null,
    dataDir: app.getPath("userData"),
  });

  if (process.defaultApp || process.argv.length >= 2) {
    const setupUrl = process.argv.find((entry) =>
      entry.startsWith("anyloc-setup://")
    );
    if (setupUrl) handleSetupUrl(setupUrl);
  }

  if (process.platform === "win32") {
    Menu.setApplicationMenu(null);
  }

  if (process.platform === "win32" || process.platform === "linux") {
    app.setAsDefaultProtocolClient("anyloc-setup");
  } else {
    app.setAsDefaultProtocolClient("anyloc-setup", process.execPath, [
      path.resolve(process.argv[1] ?? "."),
    ]);
  }

  // Preview modes run on fake data: never touch the real session or login items.
  const isPreview = process.argv.includes("--preview-app") || process.argv.includes("--preview-guide");

  // Auto-launch at startup
  if (!isPreview) {
    app.setLoginItemSettings(
      process.platform === "darwin" ? { openAtLogin: true, openAsHidden: true } : { openAtLogin: true }
    );
  }

  // Tray icon in menu bar (no visible window)
  createTray();

  createWindow();

  if (!isPreview) {
    upgradeToolsIfOutdated();
    removeLegacyEnv();
  }

  const savedSession = isPreview ? null : loadSessionFile();
  if (savedSession?.access_token) {
    tryAutoStartSync();
  }
  // Always show on launch so user can see the dashboard
  mainWindowRef?.show();

  app.on("activate", () => {
    revealMainWindow();
  });
});

app.on("open-url", (event, url) => {
  event.preventDefault();
  handleSetupUrl(url);
});

app.on("window-all-closed", () => {
  // On macOS, the tray keeps running. On Windows/Linux, quit when all windows close.
  if (process.platform !== "darwin") {
    stopAutoSync();
    app.quit();
  }
});
