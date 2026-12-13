const { app, BrowserWindow, ipcMain, Tray, Menu, screen, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('dreaming-city-cat');
app.setPath('userData', path.join(app.getPath('appData'), 'dreaming-city-cat'));

app.commandLine.appendSwitch('enable-transparent-visuals');
app.commandLine.appendSwitch('renderer-process-limit', '3');

const CAT_W = 260;
const CAT_H = 310;
const MENU_W = 218;
const MENU_H = 368;
const TOAST_W = 264;
const TOAST_H = 50;

let mainWindow = null;
let menuWindow = null;
let toastWindow = null;
let tray = null;
let hitTimeout = null;
let topInterval = null;
let savePosTimer = null;
let pendingSavePos = null;
let isQuitting = false;

let cachedBounds = { x: 0, y: 0, width: CAT_W, height: CAT_H };
let interactiveRects = [{ x: 75, y: 110, w: 110, h: 175 }];
let isDraggingCat = false;
let currentlyIgnoring = null;
let menuCustomMoved = false;
let toastCustomMoved = false;

const posFile = path.join(app.getPath('userData'), 'window-pos-v3.json');

function loadSavedPos() {
  try {
    if (fs.existsSync(posFile)) {
      const data = JSON.parse(fs.readFileSync(posFile, 'utf8'));
      if (Number.isFinite(data.x) && Number.isFinite(data.y)) return data;
    }
  } catch {}
  return null;
}

// Debounced async disk write — avoids synchronous disk I/O on every drag pixel
function savePosDebounced(x, y) {
  pendingSavePos = { x, y };
  if (savePosTimer) clearTimeout(savePosTimer);
  savePosTimer = setTimeout(() => {
    savePosTimer = null;
    if (!pendingSavePos) return;
    const payload = JSON.stringify(pendingSavePos);
    pendingSavePos = null;
    fs.promises.writeFile(posFile, payload, 'utf8').catch(() => {});
  }, 500);
}

function flushPendingSaveSync() {
  if (savePosTimer) {
    clearTimeout(savePosTimer);
    savePosTimer = null;
  }
  if (pendingSavePos) {
    try {
      fs.writeFileSync(posFile, JSON.stringify(pendingSavePos), 'utf8');
    } catch {}
    pendingSavePos = null;
  }
}

function getDefaultCatPos() {
  const area = screen.getPrimaryDisplay().workArea;
  return {
    x: area.x + area.width - CAT_W - 18,
    y: area.y + area.height - CAT_H + 18
  };
}

function clampRectToDisplays(x, y, w, h, padBottom = 35) {
  const displays = screen.getAllDisplays();
  const cx = x + w / 2;
  const cy = y + h / 2;

  let area = screen.getPrimaryDisplay().workArea;
  for (const d of displays) {
    const a = d.workArea;
    if (cx >= a.x && cx <= a.x + a.width && cy >= a.y && cy <= a.y + a.height) {
      area = a;
      break;
    }
  }

  return {
    x: Math.round(Math.max(area.x - 20, Math.min(area.x + area.width - w + 20, x))),
    y: Math.round(Math.max(area.y, Math.min(area.y + area.height - h + padBottom, y)))
  };
}

function shutdownApp() {
  if (isQuitting) return;
  isQuitting = true;

  flushPendingSaveSync();
  if (hitTimeout) { clearTimeout(hitTimeout); hitTimeout = null; }
  if (topInterval) { clearInterval(topInterval); topInterval = null; }
  if (tray) {
    try { tray.destroy(); } catch {}
    tray = null;
  }
  if (app.isReady()) {
    try { globalShortcut.unregisterAll(); } catch {}
  }

  for (const w of [menuWindow, toastWindow, mainWindow]) {
    if (w && !w.isDestroyed()) {
      try {
        w.removeAllListeners();
        w.destroy();
      } catch {}
    }
  }
  menuWindow = null;
  toastWindow = null;
  mainWindow = null;

  app.quit();
  app.exit(0);
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const def = getDefaultCatPos();
      cachedBounds.x = def.x;
      cachedBounds.y = def.y;
      mainWindow.setPosition(def.x, def.y);
      savePosDebounced(def.x, def.y);
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      mainWindow.webContents.reloadIgnoringCache();
    }
  });
}

function createPngCatIcon(size = 32) {
  const zlib = require('zlib');
  const raw = Buffer.alloc(size * (size * 4 + 1), 0);

  const put = (x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const rowOffset = y * (size * 4 + 1);
    raw[rowOffset] = 0;
    const p = rowOffset + 1 + x * 4;
    raw[p] = r;
    raw[p + 1] = g;
    raw[p + 2] = b;
    raw[p + 3] = a;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const headDist = Math.sqrt((x - 15.5) ** 2 + ((y - 19) * 1.08) ** 2);
      const inLeftEar = x >= 6 && x <= 14 && y >= 6 && y <= 17 && (x - 6) <= (y - 6) * 0.8 && (y - 6) >= (8 - (x - 6)) * 0.35;
      const inRightEar = x >= 17 && x <= 25 && y >= 6 && y <= 17 && (25 - x) <= (y - 6) * 0.8 && (y - 6) >= (8 - (25 - x)) * 0.35;

      if (headDist <= 9.5 || inLeftEar || inRightEar) {
        const shade = Math.max(0, Math.min(1, (26 - y) / 20));
        put(x, y, Math.round(78 + shade * 45), Math.round(80 + shade * 46), Math.round(98 + shade * 52), 255);
      }
    }
  }

  const drawEye = (ex, ey) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= 2) {
          const pupil = dx === 0;
          put(ex + dx, ey + dy, pupil ? 55 : 210, pupil ? 35 : 185, pupil ? 80 : 245, 255);
        }
      }
    }
  };
  drawEye(12, 19);
  drawEye(19, 19);

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return nativeImage.createFromBuffer(Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]));
}

/**
 * Adaptive two-tier cursor hit-testing:
 * - 4 Hz (250ms) when cursor is far (>140px) from the cat window
 * - ~11 Hz (90ms) when cursor is near or inside the cat window
 * Uses cached window bounds in memory to avoid Win32 getBounds() syscalls.
 */
function runAdaptiveHitCheck() {
  hitTimeout = null;
  if (!mainWindow || mainWindow.isDestroyed() || isQuitting) return;

  if (isDraggingCat) {
    if (currentlyIgnoring !== false) {
      currentlyIgnoring = false;
      mainWindow.setIgnoreMouseEvents(false);
    }
    hitTimeout = setTimeout(runAdaptiveHitCheck, 250);
    return;
  }

  const cursor = screen.getCursorScreenPoint();
  const lx = cursor.x - cachedBounds.x;
  const ly = cursor.y - cachedBounds.y;

  let inside = false;
  if (lx >= 0 && lx <= cachedBounds.width && ly >= 0 && ly <= cachedBounds.height) {
    for (let i = 0; i < interactiveRects.length; i++) {
      const r = interactiveRects[i];
      if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
        inside = true;
        break;
      }
    }
  }

  const shouldIgnore = !inside;
  if (shouldIgnore !== currentlyIgnoring) {
    currentlyIgnoring = shouldIgnore;
    if (shouldIgnore) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  }

  const nearWindow =
    lx >= -140 &&
    lx <= cachedBounds.width + 140 &&
    ly >= -140 &&
    ly <= cachedBounds.height + 140;

  hitTimeout = setTimeout(runAdaptiveHitCheck, nearWindow ? 90 : 250);
}

// Lazy-created popup windows (saves ~80-120 MB RAM & 2 renderer processes until needed)
function ensureMenuWindow() {
  if (menuWindow && !menuWindow.isDestroyed()) return menuWindow;

  menuWindow = new BrowserWindow({
    width: MENU_W,
    height: MENU_H,
    show: false,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  menuWindow.setAlwaysOnTop(true, 'screen-saver');
  menuWindow.loadFile(path.join(__dirname, 'menu.html'));

  menuWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      menuWindow.hide();
    }
  });

  return menuWindow;
}

function ensureToastWindow() {
  if (toastWindow && !toastWindow.isDestroyed()) return toastWindow;

  toastWindow = new BrowserWindow({
    width: TOAST_W,
    height: TOAST_H,
    show: false,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  toastWindow.setAlwaysOnTop(true, 'screen-saver');
  toastWindow.loadFile(path.join(__dirname, 'toast.html'));

  toastWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      toastWindow.hide();
    }
  });

  return toastWindow;
}

function placeMenuNextToCat() {
  if (!mainWindow || mainWindow.isDestroyed() || !menuWindow || menuWindow.isDestroyed()) return;
  const area = screen.getDisplayMatching(cachedBounds).workArea;
  let mx = cachedBounds.x - MENU_W + 30;
  if (mx < area.x + 8) {
    mx = cachedBounds.x + CAT_W - 30;
  }
  let my = cachedBounds.y + 8;
  my = Math.max(area.y + 8, Math.min(area.y + area.height - MENU_H - 8, my));
  menuWindow.setPosition(Math.round(mx), Math.round(my));
}

function placeToastNearCat() {
  if (!mainWindow || mainWindow.isDestroyed() || !toastWindow || toastWindow.isDestroyed()) return;
  const area = screen.getDisplayMatching(cachedBounds).workArea;
  let tx = cachedBounds.x - TOAST_W + 45;
  if (tx < area.x + 8) {
    tx = cachedBounds.x + CAT_W - 45;
  }
  let ty = Math.max(area.y + 12, cachedBounds.y + 60);
  if (menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()) {
    const mb = menuWindow.getBounds();
    if (Math.abs(tx - mb.x) < 180 && Math.abs(ty - mb.y) < 60) {
      ty = Math.max(area.y + 8, mb.y - TOAST_H - 8);
    }
  }
  toastWindow.setPosition(Math.round(tx), Math.round(ty));
}

function createMainWindow() {
  const forceReset = process.argv.includes('--reset-pos');
  const saved = !forceReset ? loadSavedPos() : null;
  const startPos = saved ? clampRectToDisplays(saved.x, saved.y, CAT_W, CAT_H) : getDefaultCatPos();
  cachedBounds = { x: startPos.x, y: startPos.y, width: CAT_W, height: CAT_H };

  const icon = createPngCatIcon(32);

  mainWindow = new BrowserWindow({
    x: startPos.x,
    y: startPos.y,
    width: CAT_W,
    height: CAT_H,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    icon,
    title: 'Dreaming City Cat',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  mainWindow.flashFrame(false);
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
  currentlyIgnoring = true;

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('minimize', (event) => {
    event.preventDefault();
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !isQuitting) {
        mainWindow.restore();
        mainWindow.showInactive();
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
      }
    }, 60);
  });

  mainWindow.on('move', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const [wx, wy] = mainWindow.getPosition();
      cachedBounds.x = wx;
      cachedBounds.y = wy;
    }
  });

  mainWindow.on('close', () => shutdownApp());
  mainWindow.on('closed', () => shutdownApp());

  runAdaptiveHitCheck();

  // Low-frequency z-order watchdog (0.1 Hz — every 10 seconds instead of 2s)
  topInterval = setInterval(() => {
    if (isQuitting) return;
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
    if (menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()) {
      menuWindow.setAlwaysOnTop(true, 'screen-saver');
    }
    if (toastWindow && !toastWindow.isDestroyed() && toastWindow.isVisible()) {
      toastWindow.setAlwaysOnTop(true, 'screen-saver');
    }
  }, 10000);
}

function setupTray() {
  const icon = createPngCatIcon(32);
  tray = new Tray(icon);
  tray.setToolTip('Dreaming City Cat');

  const send = (action, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.showInactive();
      mainWindow.webContents.send('pet-command', action, payload);
    }
  };

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Dreaming City Cat', enabled: false },
    { type: 'separator' },
    { label: 'Open Menu', click: () => send('open-menu') },
    { label: 'Present "A Small Gift"', click: () => send('present-gift') },
    { label: 'Reset Position', click: () => send('reset-pos') },
    { label: 'Toggle Sound', click: () => send('toggle-sound') },
    { type: 'separator' },
    { label: 'Quit', click: () => shutdownApp() }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => send('open-menu'));
}

// IPC Handlers
ipcMain.on('set-interactive-rects', (_event, rects, dragging) => {
  if (Array.isArray(rects)) interactiveRects = rects;
  isDraggingCat = !!dragging;
  if (hitTimeout) clearTimeout(hitTimeout);
  runAdaptiveHitCheck();
});

ipcMain.on('move-window-by', (_event, dx, dy) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const next = clampRectToDisplays(cachedBounds.x + dx, cachedBounds.y + dy, CAT_W, CAT_H);
  cachedBounds.x = next.x;
  cachedBounds.y = next.y;
  mainWindow.setPosition(next.x, next.y);
  savePosDebounced(next.x, next.y);
});

ipcMain.on('set-window-pos', (_event, x, y) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (x === 'reset') {
    const def = getDefaultCatPos();
    cachedBounds.x = def.x;
    cachedBounds.y = def.y;
    mainWindow.setPosition(def.x, def.y);
    savePosDebounced(def.x, def.y);
    menuCustomMoved = false;
    toastCustomMoved = false;
    if (menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()) {
      placeMenuNextToCat();
    }
    return;
  }
  const next = clampRectToDisplays(x, y, CAT_W, CAT_H);
  cachedBounds.x = next.x;
  cachedBounds.y = next.y;
  mainWindow.setPosition(next.x, next.y);
  savePosDebounced(next.x, next.y);
});

ipcMain.on('toggle-menu-window', (_event, stateSnapshot) => {
  const mw = ensureMenuWindow();
  if (mw.isVisible()) {
    mw.hide();
    return;
  }
  if (!menuCustomMoved) {
    placeMenuNextToCat();
  }
  const showWithState = () => {
    if (!mw.isDestroyed()) {
      mw.webContents.send('menu-state', stateSnapshot);
      mw.show();
      mw.setAlwaysOnTop(true, 'screen-saver');
    }
  };
  if (mw.webContents.isLoading()) {
    mw.webContents.once('did-finish-load', showWithState);
  } else {
    showWithState();
  }
});

ipcMain.on('sync-menu-state', (_event, stateSnapshot) => {
  // Skip IPC if menu hasn't been created or isn't visible
  if (menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()) {
    menuWindow.webContents.send('menu-state', stateSnapshot);
  }
});

ipcMain.on('show-toast-window', (_event, toastData) => {
  const tw = ensureToastWindow();
  if (!toastCustomMoved) {
    placeToastNearCat();
  }
  const sendData = () => {
    if (!tw.isDestroyed()) {
      tw.webContents.send('toast-data', toastData);
      tw.showInactive();
      tw.setAlwaysOnTop(true, 'screen-saver');
    }
  };
  if (tw.webContents.isLoading()) {
    tw.webContents.once('did-finish-load', sendData);
  } else {
    sendData();
  }
});

ipcMain.on('move-popup-by', (_event, which, dx, dy) => {
  const target = which === 'menu' ? menuWindow : toastWindow;
  const w = which === 'menu' ? MENU_W : TOAST_W;
  const h = which === 'menu' ? MENU_H : TOAST_H;
  if (!target || target.isDestroyed()) return;
  if (which === 'menu') menuCustomMoved = true;
  if (which === 'toast') toastCustomMoved = true;

  const b = target.getBounds();
  const next = clampRectToDisplays(b.x + dx, b.y + dy, w, h, 0);
  target.setPosition(next.x, next.y);
});

ipcMain.on('close-popup', (_event, which) => {
  const target = which === 'menu' ? menuWindow : toastWindow;
  if (target && !target.isDestroyed()) {
    target.hide();
  }
});

ipcMain.on('menu-command', (_event, action, payload) => {
  if (action === 'reset-pos') {
    const def = getDefaultCatPos();
    if (mainWindow && !mainWindow.isDestroyed()) {
      cachedBounds.x = def.x;
      cachedBounds.y = def.y;
      mainWindow.setPosition(def.x, def.y);
      savePosDebounced(def.x, def.y);
    }
    menuCustomMoved = false;
    toastCustomMoved = false;
    placeMenuNextToCat();
    return;
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pet-command', action, payload);
  }
});

ipcMain.on('quit-app', () => shutdownApp());

app.on('before-quit', () => {
  isQuitting = true;
  flushPendingSaveSync();
  if (app.isReady()) {
    try { globalShortcut.unregisterAll(); } catch {}
  }
});

app.whenReady().then(() => {
  createMainWindow();
  try { setupTray(); } catch {}
  try {
    globalShortcut.register('CommandOrControl+Shift+K', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        const def = getDefaultCatPos();
        cachedBounds.x = def.x;
        cachedBounds.y = def.y;
        mainWindow.setPosition(def.x, def.y);
        savePosDebounced(def.x, def.y);
        menuCustomMoved = false;
        toastCustomMoved = false;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.showInactive();
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
        mainWindow.webContents.send('pet-command', 'pet-burst');
      }
    });
  } catch {}
});

app.on('window-all-closed', () => shutdownApp());
