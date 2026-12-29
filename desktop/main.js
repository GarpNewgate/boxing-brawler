// The PC app: one window that shows the game from this computer. The page gets no access to the computer except the six calls in preload.js.
const { app, BrowserWindow, protocol, ipcMain, dialog, shell, net, session } = require('electron'), fs = require('fs'), path = require('path'), { Saves, Updates, good, number } = require('./files.js');
const APP = 2, LINKS = ['https://www.thetrevorproject.org/donate/', 'https://bestfriends.org/donate'], HOME = 'brawler://game/index.html', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.txt': 'text/plain' }; // raise APP, and pc.version, when this file changes
if (process.env.BRAWLER_DATA) app.setPath('userData', process.env.BRAWLER_DATA); // tests only
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'brawler', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
let win, saves, up, busy = false;
const tell = (message, detail) => dialog.showMessageBox(win, { message, detail, buttons: ['OK'], title: 'Boxing Brawler' });
const load = () => { const fresh = up.dir() === up.live; win.loadURL(HOME).catch(() => { }); if (fresh) setTimeout(async () => { // a broken update removes itself
  let ok = false; try { ok = await win.webContents.executeJavaScript('typeof TEST === "object"'); } catch (e) { } if (!ok && !win.isDestroyed()) { up.drop(); load(); tell('That update did not start, so the old game is back.'); } }, 8000); };
const get = async u => { const r = await net.fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error('Could not reach the update page'); return Buffer.from(await r.arrayBuffer()); };
async function update(asked) {
  if (busy) return; busy = true;
  try {
    const a = up.address(); if (!a) return asked && tell('Updates are not switched on in this version.');
    if (number(await get(a + 'pc.version').catch(() => null)) > APP) { const r = await dialog.showMessageBox(win, { message: 'There is a new version of the app.', detail: 'Download it and run it. Your save stays.', buttons: ['Download', 'Later'], cancelId: 1 }); if (r.response === 0) { shell.openExternal('https://github.com/GarpNewgate/boxing-brawler#readme'); return; } }
    if (number(await get(a + 'game.version')) <= up.have()) return asked && tell(`You have the newest version: ${up.have()}.`);
    const v = up.install(await get(a + 'game-update.zip'), await get(a + 'game-update.sig')); if (asked) { load(); tell(`Updated to version ${v}.`); }
  } catch (e) { if (asked) tell('The update did not work.', /^net::|fetch/.test(e.message) ? 'Check your internet connection.' : e.message); } finally { busy = false; }
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.whenReady().then(() => {
  const data = app.getPath('userData'); saves = new Saves(path.join(data, 'Save')); up = new Updates(path.join(__dirname, 'game'), data, fs.readFileSync(path.join(__dirname, 'public.pem')));
  protocol.handle('brawler', r => { const n = new URL(r.url).pathname.slice(1), h = { 'content-type': (TYPE[path.extname(n)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }; if (n === 'save.js') return new Response(saves.script(), { headers: h }); if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(n)) return new Response('', { status: 404 }); try { return new Response(fs.readFileSync(path.join(up.dir(), n)), { headers: h }); } catch (e) { return new Response('', { status: 404 }); } });
  session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(p === 'pointerLock' || p === 'fullscreen'));
  win = new BrowserWindow({ width: 1280, height: 760, minWidth: 640, minHeight: 400, backgroundColor: '#14121a', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'), title: 'Boxing Brawler', webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
  win.removeMenu(); win.on('page-title-updated', e => e.preventDefault()); win.webContents.setWindowOpenHandler(({ url }) => { if (LINKS.includes(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('brawler://game/')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  ipcMain.on('save', (e, s) => { try { saves.write(s); } catch (x) { } });
  ipcMain.on('export', async () => { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'boxing-brawler-save.json'), filters: [{ name: 'Save', extensions: ['json'] }] }); if (!r.canceled) try { fs.writeFileSync(r.filePath, saves.read()); tell('Save copied.'); } catch (x) { tell('That did not work.', x.message); } });
  ipcMain.on('import', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Save', extensions: ['json'] }] }); if (r.canceled) return; try { if (fs.statSync(r.filePaths[0]).size > 1 << 20 || !saves.write(String(fs.readFileSync(r.filePaths[0])))) throw 0; load(); tell('Save loaded.'); } catch (x) { tell('That is not a Boxing Brawler save.'); } });
  ipcMain.on('link', (e, u) => { if (LINKS.includes(u)) shell.openExternal(u); }); ipcMain.on('folder', () => shell.openPath(saves.dir)); ipcMain.on('update', () => update(true));
  load(); setTimeout(() => update(false), 6000);
});
