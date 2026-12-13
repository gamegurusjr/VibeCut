// VibeCut desktop shell (Electron)
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
const { app, BrowserWindow, Menu, session, desktopCapturer, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');
app.commandLine.appendSwitch('allow-file-access-from-files'); // lets the app read a .vibecut file that was double-clicked

// Keep user data (projects, media) in a stable place. For the portable build,
// store it next to the exe so the app really is portable.
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  app.setPath('userData', path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'VibeCut-data'));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let win;
const findProject = (argv) => argv.slice(1).find(a => /\.vibecut$/i.test(a) && fs.existsSync(a));
let pendingFile = findProject(process.argv);
function openInWindow(p) {
  if (!win || win.webContents.isLoading()) { pendingFile = p; return; }
  const url = pathToFileURL(p).href;
  win.webContents.executeJavaScript(`window.__openPath && window.__openPath(${JSON.stringify(url)}, ${JSON.stringify(path.basename(p))})`).catch(() => { });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1100, minHeight: 640,
    backgroundColor: '#0b0b0c', title: 'VibeCut', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => { win.show(); win.maximize(); });
  win.webContents.on('did-finish-load', () => { if (pendingFile) { const p = pendingFile; pendingFile = null; openInWindow(p); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    if (input.type === 'keyDown' && input.control && input.key.toLowerCase() === 'r') e.preventDefault();
  });
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  // camera / mic / screen recording and fullscreen
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(['media', 'fullscreen', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write'].includes(permission)));
  session.defaultSession.setPermissionCheckHandler(() => true);
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } });
      if (!sources.length) return callback({});
      const buttons = sources.slice(0, 8).map(s => s.name.slice(0, 40));
      const { response } = await dialog.showMessageBox(win, { type: 'question', title: 'Record screen', message: 'What do you want to record?', buttons: [...buttons, 'Cancel'], cancelId: buttons.length, defaultId: 0 });
      if (response >= buttons.length) return callback({});
      callback({ video: sources[response], audio: 'loopback' });
    } catch (e) { callback({}); }
  }, { useSystemPicker: false });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('second-instance', (e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); const p = findProject(argv); if (p) openInWindow(p); } });
app.on('open-file', (e, p) => { e.preventDefault(); openInWindow(p); });
app.on('window-all-closed', () => app.quit());
