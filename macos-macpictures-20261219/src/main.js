const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'PhotoBatch',
    backgroundColor: '#1e1f22',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Внешние ссылки открываем в системном браузере, а не внутри окна
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// --- Выбор папки сохранения ---
ipcMain.handle('photobatch:choose-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Выберите папку для сохранения фото',
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

// --- Сохранение файла в выбранную папку ---
ipcMain.handle('photobatch:save-file', async (_evt, { folder, filename, data }) => {
  try {
    if (!folder) return { ok: false, error: 'Папка не выбрана' };
    const safeName = path.basename(String(filename || 'photo.png'));
    const target = path.join(folder, safeName);
    const buf = Buffer.from(data);
    await fs.promises.writeFile(target, buf);
    return { ok: true, path: target };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

// --- Показать папку в Finder ---
ipcMain.handle('photobatch:reveal-folder', async (_evt, folder) => {
  if (folder && fs.existsSync(folder)) shell.openPath(folder);
  return true;
});
