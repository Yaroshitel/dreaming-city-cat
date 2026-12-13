const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopPet', {
  // Ghost main window APIs
  setInteractiveRects: (rects, dragging) => ipcRenderer.send('set-interactive-rects', rects, dragging),
  moveWindowBy: (dx, dy) => ipcRenderer.send('move-window-by', dx, dy),
  setWindowPosition: (x, y) => ipcRenderer.send('set-window-pos', x, y),
  toggleMenuWindow: (stateSnapshot) => ipcRenderer.send('toggle-menu-window', stateSnapshot),
  syncMenuState: (stateSnapshot) => ipcRenderer.send('sync-menu-state', stateSnapshot),
  showToastWindow: (toastData) => ipcRenderer.send('show-toast-window', toastData),
  quitApp: () => ipcRenderer.send('quit-app'),
  onCommand: (callback) => {
    ipcRenderer.on('pet-command', (_event, action, payload) => callback(action, payload));
  },

  // Popup windows (Menu & Toast) APIs
  movePopupBy: (which, dx, dy) => ipcRenderer.send('move-popup-by', which, dx, dy),
  closePopup: (which) => ipcRenderer.send('close-popup', which),
  sendMenuCommand: (action, payload) => ipcRenderer.send('menu-command', action, payload),
  onMenuState: (callback) => {
    ipcRenderer.on('menu-state', (_event, stateSnapshot) => callback(stateSnapshot));
  },
  onToastData: (callback) => {
    ipcRenderer.on('toast-data', (_event, data) => callback(data));
  }
});
