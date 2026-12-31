/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
// Electron 메인 프로세스: 창, 세션, IPC, 백업
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const D = require('./db.cjs');
const { tr } = require('./messages.cjs');

let win = null;
let db = null;
let session = null; // 로그인한 사용자
let lang = 'ko'; // 화면 언어 (오류 메시지와 대화상자용)

const dataDir = () => app.getPath('userData');
const dbPath = () => path.join(dataDir(), 'table-equipment.db');
const settingsPath = () => path.join(dataDir(), 'settings.json');
const readSettings = () => { try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch { return {}; } };
const writeSettings = (s) => fs.writeFileSync(settingsPath(), JSON.stringify(s, null, 2));
const defaultBackupDir = () => path.join(app.getPath('documents'), 'TableEquip', 'backup');
const stamp = () => D.now().replace(/[-: ]/g, '') + String(new Date().getSeconds()).padStart(2, '0');

function openDb() { db = D.open(dbPath()); }

async function backupTo(dir, { prune = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `table-equipment-${stamp()}.db`);
  await db.backup(file);
  const s = readSettings();
  s.lastBackup = D.now();
  writeSettings(s);
  if (!prune) return file;
  // 최근 30개만 남긴다
  const olds = fs.readdirSync(dir).filter((f) => /^table-equipment-\d+\.db$/.test(f)).sort().reverse().slice(30);
  olds.forEach((f) => { try { fs.unlinkSync(path.join(dir, f)); } catch { /* 무시 */ } });
  return file;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 680,
    title: tr(lang, '테이블 장비 관리'),
    backgroundColor: '#ffffff',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.removeMenu();
  if (process.env.VITE_DEV) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

// ---- 권한 ----
const needLogin = () => { if (!session) throw new D.AppError('로그인이 필요합니다.'); return session; };
const needAdmin = () => { const s = needLogin(); if (s.role !== '관리자') throw new D.AppError('관리자만 할 수 있습니다.'); return s; };

// ---- API 표 ----
const api = {
  // 세션, 언어
  setLang: (l) => { lang = l === 'en' ? 'en' : 'ko'; if (win) win.setTitle(tr(lang, '테이블 장비 관리')); return lang; },
  login: (u, p) => (session = D.login(db, u, p)),
  logout: () => { session = null; },
  me: () => session,
  changePassword: (cur, next) => (session = D.changePassword(db, needLogin().id, cur, next)),

  // 공통
  dashboard: () => (needLogin(), D.dashboard(db)),
  types: () => (needLogin(), D.listTypes(db)),
  saveType: (t) => (needAdmin(), D.saveType(db, t, session.id)),
  deleteType: (id) => (needAdmin(), D.deleteType(db, id, session.id)),
  nextAssetNo: (typeId) => (needLogin(), D.nextAssetNo(db, typeId)),
  locations: () => (needLogin(), D.listLocations(db)),
  saveLocation: (l) => (needAdmin(), D.saveLocation(db, l, session.id)),
  moveLocation: (id, x, y) => (needAdmin(), D.moveLocation(db, id, x, y)),
  deleteLocation: (id) => (needAdmin(), D.deleteLocation(db, id, session.id)),

  // 장비
  equipment: (f) => (needLogin(), D.listEquipment(db, f)),
  getEquipment: (id) => (needLogin(), D.getEquipment(db, id)),
  saveEquipment: (e) => D.saveEquipment(db, e, needLogin().id),
  disposeEquipment: (id, reason) => (needAdmin(), D.disposeEquipment(db, id, reason, session.id)),
  history: (id) => (needLogin(), D.equipmentHistory(db, id)),

  // 이동, 수리, 봉인
  move: (m) => D.doMove(db, m, needLogin().id),
  cancelMove: (id, reason) => (needAdmin(), D.cancelMove(db, id, reason, session.id)),
  moves: (f) => (needLogin(), D.listMoves(db, f)),
  createRepair: (r) => D.createRepair(db, r, needLogin().id),
  updateRepair: (r) => (needLogin(), D.updateRepair(db, r)),
  completeRepair: (r) => D.completeRepair(db, r, needLogin().id),
  cancelRepair: (id, reason) => (needAdmin(), D.cancelRepair(db, id, reason, session.id)),
  correctRepair: (r, reason) => (needAdmin(), D.correctRepair(db, r, reason, session.id)),
  repairs: (f) => (needLogin(), D.listRepairs(db, f)),
  releaseSeal: (s) => (needAdmin(), D.releaseSeal(db, s, session.id)),
  attachSeal: (s) => D.attachSeal(db, s, needLogin().id),
  correctSeal: (s, reason) => (needAdmin(), D.correctSeal(db, s, reason, session.id)),
  sealDuplicates: () => (needLogin(), D.sealDuplicates(db)),
  sealEvents: (f) => (needLogin(), D.listSealEvents(db, f)),
  statusReport: (f) => (needLogin(), D.statusReport(db, f)),
  audits: (f) => (needAdmin(), D.listAudits(db, f)),

  // 사용자
  users: () => (needLogin(), D.listUsers(db)),
  saveUser: (u) => (needAdmin(), D.saveUser(db, u, session.id)),
  unlockUser: (id) => (needAdmin(), D.unlockUser(db, id, session.id)),
  resetPassword: (id) => (needAdmin(), D.resetPassword(db, id, session.id)),

  // 백업
  backupInfo: () => {
    needLogin();
    const s = readSettings();
    const st = fs.statSync(dbPath());
    return { dbFile: dbPath(), size: st.size, lastBackup: s.lastBackup || null, backupDir: s.backupDir || defaultBackupDir() };
  },
  chooseBackupDir: async () => {
    needAdmin();
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const s = readSettings(); s.backupDir = r.filePaths[0]; writeSettings(s);
    return s.backupDir;
  },
  backupNow: async () => { needAdmin(); return backupTo(readSettings().backupDir || defaultBackupDir()); },
  restore: async () => {
    needAdmin();
    const r = await dialog.showOpenDialog(win, { filters: [{ name: tr(lang, '백업 파일'), extensions: ['db'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return false;
    const src = r.filePaths[0];
    // 고른 파일을 먼저 사본으로 확보하고 검사한다. 문제가 있으면 현재 데이터는 그대로 둔다
    const tmp = path.join(dataDir(), 'restore-candidate.db');
    const clean = (f) => { for (const ext of ['', '-wal', '-shm']) { try { fs.unlinkSync(f + ext); } catch { /* 없음 */ } } };
    clean(tmp);
    fs.copyFileSync(src, tmp);
    if (!D.checkFile(tmp)) { clean(tmp); throw new D.AppError('이 프로그램의 백업 파일이 아니거나 파일이 손상되었습니다. 현재 데이터는 그대로입니다.'); }
    // 복원 전에 현재 데이터를 한 번 더 백업한다 (이때는 오래된 백업을 정리하지 않는다)
    await backupTo(readSettings().backupDir || defaultBackupDir(), { prune: false });
    const by = session.name;
    db.close();
    try {
      for (const ext of ['-wal', '-shm']) { try { fs.unlinkSync(dbPath() + ext); } catch { /* 없음 */ } }
      fs.renameSync(tmp, dbPath());
    } finally {
      openDb();
    }
    session = null;
    D.audit(db, null, '백업 복원', path.basename(src), [], '', by);
    return true;
  },

  // 출력
  savePdf: async (title) => {
    needLogin();
    const r = await dialog.showSaveDialog(win, { defaultPath: `${title}-${D.today()}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return null;
    const pdf = await win.webContents.printToPDF({ landscape: true, pageSize: 'A4', printBackground: true, margins: { marginType: 'default' } });
    fs.writeFileSync(r.filePath, pdf);
    shell.showItemInFolder(r.filePath);
    return r.filePath;
  },
  print: () => { needLogin(); win.webContents.print({ printBackground: true, landscape: true }); },
  saveCsv: async (title, rows) => {
    needLogin();
    const r = await dialog.showSaveDialog(win, { defaultPath: `${title}-${D.today()}.csv`, filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }] });
    if (r.canceled || !r.filePath) return null;
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    fs.writeFileSync(r.filePath, '﻿' + rows.map((row) => row.map(esc).join(',')).join('\r\n'), 'utf8');
    shell.showItemInFolder(r.filePath);
    return r.filePath;
  }
};

ipcMain.handle('api', async (_e, method, args) => {
  const fn = api[method];
  if (!fn) return { ok: false, error: tr(lang, `알 수 없는 요청: ${method}`) };
  try {
    return { ok: true, data: await fn(...(args || [])) };
  } catch (err) {
    if (!(err instanceof D.AppError)) console.error(err);
    return { ok: false, error: tr(lang, err instanceof D.AppError ? err.message : `처리 중 오류가 났습니다: ${err.message}`) };
  }
});

// 같은 데이터를 두 창에서 열지 않는다
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  try { openDb(); } catch (err) {
    dialog.showErrorBox(tr(lang, '테이블 장비 관리'), tr(lang, err.message));
    app.exit(1);
    return;
  }
  createWindow();
});

// 종료할 때 자동 백업
let quitting = false;
app.on('before-quit', async (e) => {
  if (quitting || !db) return;
  e.preventDefault();
  quitting = true;
  try { await backupTo(readSettings().backupDir || defaultBackupDir()); } catch (err) { console.error('자동 백업 실패', err); }
  try { db.close(); } catch { /* 무시 */ }
  app.quit();
});
app.on('window-all-closed', () => app.quit());
