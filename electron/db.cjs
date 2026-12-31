/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
// SQLite 데이터 계층과 업무 규칙
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const MAX_FAIL = 5;
const STATUS = { USE: '사용중', STORE: '보관', REPAIR: '수리중', DISPOSED: '폐기' };

class AppError extends Error {}
const fail = (msg) => { throw new AppError(msg); };
const now = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const today = () => now().slice(0, 10);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  dept TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '일반',
  pw_hash TEXT NOT NULL,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  must_change INTEGER NOT NULL DEFAULT 1,
  last_login TEXT
);
CREATE TABLE IF NOT EXISTS equip_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER REFERENCES equip_types(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  memo TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'table',      -- table | store | repair
  floor TEXT NOT NULL DEFAULT '메인 플로어',
  zone TEXT NOT NULL DEFAULT '',
  shape TEXT NOT NULL DEFAULT 'bj',        -- bj bc pk rl sb
  x INTEGER NOT NULL DEFAULT 40,
  y INTEGER NOT NULL DEFAULT 40,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS equipment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type_id INTEGER NOT NULL REFERENCES equip_types(id),
  maker TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  asset_no TEXT NOT NULL UNIQUE,
  serial TEXT NOT NULL DEFAULT '',
  intro_date TEXT NOT NULL DEFAULT '',
  seal_no TEXT,
  seal_date TEXT,
  memo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '보관',
  location_id INTEGER REFERENCES locations(id),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  equip_id INTEGER NOT NULL REFERENCES equipment(id),
  from_loc INTEGER REFERENCES locations(id),
  to_loc INTEGER NOT NULL REFERENCES locations(id),
  moved_at TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS repairs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  equip_id INTEGER NOT NULL REFERENCES equipment(id),
  occurred_at TEXT NOT NULL,
  fault TEXT NOT NULL,
  result TEXT NOT NULL DEFAULT '',
  vendor TEXT NOT NULL DEFAULT '',
  cost INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT '접수',     -- 접수 | 진행 | 완료
  seal_no TEXT,
  from_loc INTEGER REFERENCES locations(id),
  assignee_id INTEGER REFERENCES users(id),
  done_at TEXT,
  created_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS seal_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  equip_id INTEGER NOT NULL REFERENCES equipment(id),
  kind TEXT NOT NULL,                      -- 최초 부착 | 해제 | 재발급 부착
  seal_no TEXT NOT NULL,
  event_date TEXT NOT NULL,
  approved_date TEXT,
  reason TEXT NOT NULL DEFAULT '',
  memo TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS ix_moves_at ON moves(moved_at);
CREATE INDEX IF NOT EXISTS ix_repairs_at ON repairs(occurred_at);
CREATE INDEX IF NOT EXISTS ix_seal_equip ON seal_events(equip_id);
`;

// ---------- 스키마 버전 ----------
// 0: v1.0, v1.1 / 1: v1.2 (기록 당시 값 보존, 취소, 변경 기록)
// 2: v1.3 (현장 조치)
const SCHEMA_VERSION = 2;
const schemaVersion = (db) => db.pragma('user_version', { simple: true });

const TO_V1 = `
ALTER TABLE moves ADD COLUMN asset_no TEXT;
ALTER TABLE moves ADD COLUMN model TEXT;
ALTER TABLE moves ADD COLUMN type_name TEXT;
ALTER TABLE moves ADD COLUMN from_name TEXT;
ALTER TABLE moves ADD COLUMN to_name TEXT;
ALTER TABLE moves ADD COLUMN user_name TEXT;
ALTER TABLE moves ADD COLUMN repair_id INTEGER;
ALTER TABLE moves ADD COLUMN group_id INTEGER;
ALTER TABLE moves ADD COLUMN canceled_at TEXT;
ALTER TABLE moves ADD COLUMN cancel_reason TEXT;
ALTER TABLE repairs ADD COLUMN asset_no TEXT;
ALTER TABLE repairs ADD COLUMN model TEXT;
ALTER TABLE repairs ADD COLUMN type_name TEXT;
ALTER TABLE repairs ADD COLUMN from_name TEXT;
ALTER TABLE repairs ADD COLUMN assignee_name TEXT;
ALTER TABLE repairs ADD COLUMN assignee_dept TEXT;
ALTER TABLE repairs ADD COLUMN canceled_at TEXT;
ALTER TABLE repairs ADD COLUMN cancel_reason TEXT;
ALTER TABLE seal_events ADD COLUMN asset_no TEXT;
ALTER TABLE seal_events ADD COLUMN type_name TEXT;
ALTER TABLE seal_events ADD COLUMN user_name TEXT;
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX ix_audit_at ON audit_log(at);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
UPDATE moves SET
  asset_no=(SELECT asset_no FROM equipment e WHERE e.id=equip_id), model=(SELECT model FROM equipment e WHERE e.id=equip_id),
  type_name=(SELECT t.name FROM equipment e JOIN equip_types t ON t.id=e.type_id WHERE e.id=equip_id),
  from_name=(SELECT name FROM locations l WHERE l.id=from_loc), to_name=(SELECT name FROM locations l WHERE l.id=to_loc),
  user_name=(SELECT name FROM users u WHERE u.id=user_id),
  repair_id=CASE reason
    WHEN '수리 입고' THEN (SELECT r.id FROM repairs r WHERE r.equip_id=moves.equip_id AND r.occurred_at=moves.moved_at LIMIT 1)
    WHEN '수리 복귀' THEN (SELECT r.id FROM repairs r WHERE r.equip_id=moves.equip_id AND r.done_at=moves.moved_at LIMIT 1) END;
UPDATE repairs SET
  asset_no=(SELECT asset_no FROM equipment e WHERE e.id=equip_id), model=(SELECT model FROM equipment e WHERE e.id=equip_id),
  type_name=(SELECT t.name FROM equipment e JOIN equip_types t ON t.id=e.type_id WHERE e.id=equip_id),
  from_name=(SELECT name FROM locations l WHERE l.id=from_loc),
  assignee_name=(SELECT name FROM users u WHERE u.id=assignee_id), assignee_dept=(SELECT dept FROM users u WHERE u.id=assignee_id);
UPDATE seal_events SET
  asset_no=(SELECT asset_no FROM equipment e WHERE e.id=equip_id),
  type_name=(SELECT t.name FROM equipment e JOIN equip_types t ON t.id=e.type_id WHERE e.id=equip_id),
  user_name=(SELECT name FROM users u WHERE u.id=user_id);
`;

const STEPS = [TO_V1, 'ALTER TABLE repairs ADD COLUMN on_site INTEGER NOT NULL DEFAULT 0;'];

function migrate(db, file) {
  const v = schemaVersion(db);
  if (v > SCHEMA_VERSION) fail('이 데이터는 더 최신 버전의 프로그램에서 만들어졌습니다. 최신 버전으로 실행하세요.');
  if (v === SCHEMA_VERSION) return;
  // 쓰던 데이터가 있으면 변환하기 전 상태를 그대로 남겨 둔다
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c > 0) {
    const copy = `${file}.before-v1.3-${now().replace(/[-: ]/g, '')}-${Date.now() % 100000}`;
    db.prepare('VACUUM INTO ?').run(copy);
  }
  db.transaction(() => { STEPS.slice(v).forEach((sql) => db.exec(sql)); db.pragma(`user_version = ${SCHEMA_VERSION}`); })();
}

// 복원할 파일이 이 프로그램의 데이터인지 확인한다 (사본에 대해서만 부른다)
function checkFile(file) {
  let d;
  try {
    d = new Database(file, { fileMustExist: true });
    const names = d.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all().map((r) => r.name);
    const ok = d.pragma('quick_check', { simple: true }) === 'ok' && ['users', 'equipment', 'moves', 'repairs', 'seal_events'].every((n) => names.includes(n));
    return ok && schemaVersion(d) <= SCHEMA_VERSION;
  } catch { return false; } finally { try { d?.close(); } catch { /* 무시 */ } }
}

function seed(db) {
  const hasUser = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  if (hasUser) return;
  const tx = db.transaction(() => {
    db.prepare(`INSERT INTO users (username,name,dept,role,pw_hash,must_change) VALUES (?,?,?,?,?,1)`)
      .run('admin', '관리자', '', '관리자', bcrypt.hashSync('admin', 10));
    const t = db.prepare('INSERT INTO equip_types (parent_id,name,code,sort) VALUES (?,?,?,?)');
    const shoe = t.run(null, '슈', 'SU', 1).lastInsertRowid;
    t.run(shoe, '엔젤슈', '', 1);
    t.run(shoe, '비슈', '', 2);
    t.run(null, '셔플러', 'SH', 2);
    const l = db.prepare('INSERT INTO locations (name,kind,floor,zone,shape,x,y,sort) VALUES (?,?,?,?,?,?,?,?)');
    l.run('창고', 'store', '', '', '', 0, 0, 1);
    l.run('정비실', 'repair', '', '', '', 0, 0, 2);
    const T = [
      ['BJ-01', 'A 구역 블랙잭', 'bj', 60, 70], ['BJ-02', 'A 구역 블랙잭', 'bj', 220, 70], ['BJ-03', 'A 구역 블랙잭', 'bj', 380, 70],
      ['BJ-04', 'A 구역 블랙잭', 'bj', 60, 200], ['BJ-05', 'A 구역 블랙잭', 'bj', 220, 200], ['BJ-06', 'A 구역 블랙잭', 'bj', 380, 200],
      ['BC-01', 'B 구역 바카라', 'bc', 580, 70], ['BC-02', 'B 구역 바카라', 'bc', 770, 70],
      ['BC-03', 'B 구역 바카라', 'bc', 580, 200], ['BC-04', 'B 구역 바카라', 'bc', 770, 200],
      ['PK-01', 'C 구역 포커', 'pk', 60, 370]
    ];
    T.forEach((r, i) => l.run(r[0], 'table', '메인 플로어', r[1], r[2], r[3], r[4], 10 + i));
  });
  tx();
}

function open(file) {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  migrate(db, file);
  seed(db);
  return db;
}

// ---------- 변경 기록 ----------
const userName = (db, id) => (id ? db.prepare('SELECT name FROM users WHERE id=?').get(id)?.name : '') || '';
function audit(db, userId, action, target, detail = [], reason = '', name) {
  db.prepare('INSERT INTO audit_log (at,user_id,user_name,action,target,detail,reason) VALUES (?,?,?,?,?,?,?)')
    .run(now(), userId || null, name ?? userName(db, userId), action, String(target || ''), JSON.stringify(detail), String(reason || '').trim());
}
// fields: [[이름, 이전, 이후], ...] 에서 바뀐 것만 남긴다
const diff = (fields) => fields.map(([field, a, b]) => ({ field, before: String(a ?? ''), after: String(b ?? '') })).filter((x) => x.before !== x.after);
function listAudits(db, f = {}) {
  const where = ['1=1'];
  const args = [];
  if (f.from) { where.push('at >= ?'); args.push(f.from); }
  if (f.to) { where.push('at <= ?'); args.push(f.to + ' 23:59'); }
  if (f.q) { where.push('(target LIKE ? OR detail LIKE ? OR user_name LIKE ? OR reason LIKE ?)'); const q = `%${f.q}%`; args.push(q, q, q, q); }
  return db.prepare(`SELECT * FROM audit_log WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 1000`).all(...args)
    .map((r) => ({ ...r, detail: JSON.parse(r.detail) }));
}
const needReason = (v) => { const s = String(v || '').trim(); if (!s) fail('사유를 입력하세요.'); return s; };

// ---------- 날짜 검사 ----------
const isDate = (v) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v; };
function checkAt(v) {
  const s = String(v || '');
  if (!isDate(s.slice(0, 10)) || !/^ ([01]\d|2[0-3]):[0-5]\d$/.test(s.slice(10))) fail('일시를 올바르게 입력하세요.');
  if (s > now()) fail('지금보다 나중 일시는 입력할 수 없습니다.');
  return s;
}
function checkDate(v) {
  const s = String(v || '');
  if (!isDate(s)) fail('날짜를 올바르게 입력하세요.');
  if (s > today()) fail('오늘보다 나중 날짜는 입력할 수 없습니다.');
  return s;
}
const lastMove = (db, equipId) => db.prepare('SELECT * FROM moves WHERE equip_id=? AND canceled_at IS NULL ORDER BY id DESC LIMIT 1').get(equipId);
// 직전 이동 시각. 예전에 잘못 들어간 미래 일시는 기준으로 쓰지 않는다
const lastMoveAt = (db, equipId) => { const m = lastMove(db, equipId); return m && m.moved_at <= now() ? m.moved_at : ''; };
const checkOrder = (db, e, at) => { const last = lastMoveAt(db, e.id); if (at < last) fail(`${e.asset_no}의 직전 이동(${last})보다 빠른 일시는 입력할 수 없습니다.`); };

// ---------- 사용자 ----------
const publicUser = (u) => u && ({ id: u.id, username: u.username, name: u.name, dept: u.dept, role: u.role, mustChange: !!u.must_change });

function login(db, username, password) {
  const u = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());
  if (!u || !u.active) fail('아이디나 비밀번호가 맞지 않습니다.');
  if (u.locked) fail('계정이 잠겼습니다. 관리자에게 잠금 해제를 요청하세요.');
  if (!bcrypt.compareSync(String(password || ''), u.pw_hash)) {
    const n = u.fail_count + 1;
    const locked = n >= MAX_FAIL ? 1 : 0;
    db.prepare('UPDATE users SET fail_count=?, locked=? WHERE id=?').run(n, locked, u.id);
    if (locked) fail(`비밀번호를 ${MAX_FAIL}회 틀려 계정이 잠겼습니다. 관리자에게 잠금 해제를 요청하세요.`);
    fail(`비밀번호가 맞지 않습니다. ${MAX_FAIL - n}회 더 틀리면 계정이 잠깁니다.`);
  }
  db.prepare('UPDATE users SET fail_count=0, last_login=? WHERE id=?').run(now(), u.id);
  return publicUser(u);
}

function changePassword(db, userId, current, next) {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(userId);
  if (!u || !bcrypt.compareSync(String(current || ''), u.pw_hash)) fail('현재 비밀번호가 맞지 않습니다.');
  if (String(next || '').length < 4) fail('새 비밀번호는 4자 이상이어야 합니다.');
  if (next === current) fail('새 비밀번호가 현재 비밀번호와 같습니다.');
  db.prepare('UPDATE users SET pw_hash=?, must_change=0 WHERE id=?').run(bcrypt.hashSync(next, 10), userId);
  return publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(userId));
}

const listUsers = (db) => db.prepare(`SELECT id,username,name,dept,role,locked,active,last_login FROM users ORDER BY id`).all();

function saveUser(db, u, by) {
  const name = String(u.name || '').trim();
  if (!name) fail('성명을 입력하세요.');
  const role = u.role === '관리자' ? '관리자' : '일반';
  if (u.id) {
    const cur = db.prepare('SELECT * FROM users WHERE id=?').get(u.id);
    if (!cur) fail('사용자를 찾을 수 없습니다.');
    const active = u.active ? 1 : 0;
    if (cur.role === '관리자' && cur.active && (role !== '관리자' || !active)
      && !db.prepare(`SELECT 1 FROM users WHERE role='관리자' AND active=1 AND id<>?`).get(cur.id)) fail('사용 중인 관리자가 한 명은 있어야 합니다.');
    db.transaction(() => {
      db.prepare('UPDATE users SET name=?, dept=?, role=?, active=? WHERE id=?').run(name, u.dept || '', role, active, u.id);
      const d = diff([['성명', cur.name, name], ['소속', cur.dept, u.dept || ''], ['권한', cur.role, role], ['상태', cur.active ? '사용 중' : '사용 안 함', active ? '사용 중' : '사용 안 함']]);
      if (d.length) audit(db, by, '사용자 수정', cur.username, d);
    })();
    return u.id;
  }
  const username = String(u.username || '').trim();
  if (!/^[A-Za-z0-9_.-]{2,20}$/.test(username)) fail('아이디는 영문, 숫자 2~20자로 입력하세요.');
  if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) fail('이미 있는 아이디입니다.');
  return db.transaction(() => {
    const id = db.prepare('INSERT INTO users (username,name,dept,role,pw_hash,must_change) VALUES (?,?,?,?,?,1)')
      .run(username, name, u.dept || '', role, bcrypt.hashSync(username, 10)).lastInsertRowid;
    audit(db, by, '사용자 등록', username, diff([['성명', '', name], ['소속', '', u.dept || ''], ['권한', '', role]]));
    return id;
  })();
}
function unlockUser(db, id, by) {
  const u = db.prepare('SELECT username FROM users WHERE id=?').get(id);
  if (!u) fail('사용자를 찾을 수 없습니다.');
  db.transaction(() => {
    db.prepare('UPDATE users SET locked=0, fail_count=0 WHERE id=?').run(id);
    audit(db, by, '잠금 해제', u.username);
  })();
}
function resetPassword(db, id, by) {
  const u = db.prepare('SELECT username FROM users WHERE id=?').get(id);
  if (!u) fail('사용자를 찾을 수 없습니다.');
  db.transaction(() => {
    db.prepare('UPDATE users SET pw_hash=?, must_change=1, locked=0, fail_count=0 WHERE id=?').run(bcrypt.hashSync(u.username, 10), id);
    audit(db, by, '비밀번호 초기화', u.username);
  })();
}

// ---------- 장비 종류 ----------
const listTypes = (db) => db.prepare(`
  SELECT t.*, (SELECT COUNT(*) FROM equipment e WHERE e.type_id=t.id AND e.status<>'폐기') AS cnt
  FROM equip_types t ORDER BY COALESCE(t.parent_id, t.id), t.parent_id IS NOT NULL, t.sort, t.id`).all();

function saveType(db, t, by) {
  const name = String(t.name || '').trim();
  if (!name) fail('종류 이름을 입력하세요.');
  const code = String(t.code || '').trim().toUpperCase();
  if (!t.parent_id && !/^[A-Z]{1,4}$/.test(code)) fail('최상위 종류에는 영문 1~4자의 관리번호 코드가 필요합니다.');
  if (code && !/^[A-Z]{1,4}$/.test(code)) fail('관리번호 코드는 영문 1~4자로 입력하세요.');
  if (t.parent_id) {
    const p = db.prepare('SELECT parent_id FROM equip_types WHERE id=?').get(t.parent_id);
    if (!p) fail('상위 종류를 찾을 수 없습니다.');
    if (p.parent_id) fail('세부 종류 아래에는 다시 세부 종류를 둘 수 없습니다.');
  }
  const args = [t.parent_id || null, name, code, Number(t.sort) || 0, t.memo || '', t.active === false ? 0 : 1];
  if (t.id) {
    if (t.parent_id && Number(t.parent_id) === Number(t.id)) fail('자기 자신을 상위 종류로 지정할 수 없습니다.');
    if (t.parent_id && db.prepare('SELECT 1 FROM equip_types WHERE parent_id=?').get(t.id)) fail('세부 종류가 있는 종류는 다른 종류 아래로 옮길 수 없습니다.');
    const cur = db.prepare('SELECT * FROM equip_types WHERE id=?').get(t.id);
    if (!cur) fail('장비 종류를 찾을 수 없습니다.');
    db.transaction(() => {
      db.prepare('UPDATE equip_types SET parent_id=?,name=?,code=?,sort=?,memo=?,active=? WHERE id=?').run(...args, t.id);
      const pn = (id) => (id ? db.prepare('SELECT name FROM equip_types WHERE id=?').get(id)?.name : '');
      const d = diff([['상위 종류', pn(cur.parent_id), pn(t.parent_id)], ['종류 이름', cur.name, name], ['관리번호 코드', cur.code, code], ['메모', cur.memo, t.memo || ''], ['상태', cur.active ? '사용 중' : '사용 안 함', args[5] ? '사용 중' : '사용 안 함']]);
      if (d.length) audit(db, by, '장비 종류 수정', cur.name, d);
    })();
    return t.id;
  }
  return db.transaction(() => {
    const id = db.prepare('INSERT INTO equip_types (parent_id,name,code,sort,memo,active) VALUES (?,?,?,?,?,?)').run(...args).lastInsertRowid;
    audit(db, by, '장비 종류 추가', name);
    return id;
  })();
}
function deleteType(db, id, by) {
  if (db.prepare('SELECT 1 FROM equipment WHERE type_id=?').get(id)) fail('등록된 장비가 있어 삭제할 수 없습니다. 대신 사용 중을 해제하세요.');
  if (db.prepare('SELECT 1 FROM equip_types WHERE parent_id=?').get(id)) fail('세부 종류가 있어 삭제할 수 없습니다.');
  const cur = db.prepare('SELECT name FROM equip_types WHERE id=?').get(id);
  db.transaction(() => { db.prepare('DELETE FROM equip_types WHERE id=?').run(id); audit(db, by, '장비 종류 삭제', cur?.name); })();
}
function typeCode(db, typeId) {
  const t = db.prepare('SELECT * FROM equip_types WHERE id=?').get(typeId);
  if (!t) fail('장비 종류를 찾을 수 없습니다.');
  if (t.code) return t.code;
  return db.prepare('SELECT code FROM equip_types WHERE id=?').get(t.parent_id)?.code || 'EQ';
}
function nextAssetNo(db, typeId) {
  const code = typeCode(db, typeId);
  const rows = db.prepare(`SELECT asset_no FROM equipment WHERE asset_no LIKE ?`).all(code + '-%');
  const max = rows.reduce((m, r) => Math.max(m, parseInt(r.asset_no.slice(code.length + 1), 10) || 0), 0);
  return `${code}-${String(max + 1).padStart(3, '0')}`;
}

// ---------- 장소 ----------
const listLocations = (db) => db.prepare('SELECT * FROM locations ORDER BY sort, id').all();
const locOf = (db, kind) => db.prepare('SELECT * FROM locations WHERE kind=? AND active=1 ORDER BY id LIMIT 1').get(kind);
const KIND_NAME = { table: '테이블', store: '창고', repair: '정비실' };
const onlyOne = (db, l) => l.kind !== 'table' && l.active && !db.prepare('SELECT 1 FROM locations WHERE kind=? AND active=1 AND id<>?').get(l.kind, l.id);
function saveLocation(db, l, by) {
  const name = String(l.name || '').trim();
  if (!name) fail('장소 이름을 입력하세요.');
  const kind = ['table', 'store', 'repair'].includes(l.kind) ? l.kind : 'table';
  const dup = db.prepare('SELECT id FROM locations WHERE name=?').get(name);
  if (dup && dup.id !== l.id) fail('같은 이름의 장소가 있습니다.');
  const args = [name, kind, l.floor || '메인 플로어', l.zone || '', l.shape || 'bj', Math.round(l.x || 40), Math.round(l.y || 40), Number(l.sort) || 0, l.active === false ? 0 : 1];
  if (l.id) {
    const cur = db.prepare('SELECT * FROM locations WHERE id=?').get(l.id);
    if (!cur) fail('장소를 찾을 수 없습니다.');
    const occupied = db.prepare('SELECT 1 FROM equipment WHERE location_id=?').get(l.id);
    const active = args[8];
    if (kind !== cur.kind && (occupied || db.prepare('SELECT 1 FROM moves WHERE from_loc=? OR to_loc=?').get(l.id, l.id))) fail('장비가 있거나 이동 기록이 있는 장소는 구분을 바꿀 수 없습니다. 새 장소를 추가하세요.');
    if (!active && cur.active && occupied) fail('이 장소에 장비가 있어 사용을 해제할 수 없습니다. 장비를 먼저 옮기세요.');
    if ((!active || kind !== cur.kind) && onlyOne(db, cur)) fail('창고와 정비실은 하나 이상 사용 중이어야 합니다.');
    db.transaction(() => {
      db.prepare('UPDATE locations SET name=?,kind=?,floor=?,zone=?,shape=?,x=?,y=?,sort=?,active=? WHERE id=?').run(...args, l.id);
      const d = diff([['이름', cur.name, name], ['구분', KIND_NAME[cur.kind], KIND_NAME[kind]], ['플로어', cur.floor, args[2]], ['구역', cur.zone, args[3]], ['상태', cur.active ? '사용 중' : '사용 안 함', active ? '사용 중' : '사용 안 함']]);
      if (d.length) audit(db, by, '장소 수정', cur.name, d);
    })();
    return l.id;
  }
  return db.transaction(() => {
    const id = db.prepare('INSERT INTO locations (name,kind,floor,zone,shape,x,y,sort,active) VALUES (?,?,?,?,?,?,?,?,?)').run(...args).lastInsertRowid;
    audit(db, by, '장소 추가', name, diff([['구분', '', KIND_NAME[kind]]]));
    return id;
  })();
}
const moveLocation = (db, id, x, y) => db.prepare('UPDATE locations SET x=?, y=? WHERE id=?').run(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), id);
function deleteLocation(db, id, by) {
  if (db.prepare('SELECT 1 FROM equipment WHERE location_id=?').get(id)) fail('이 장소에 장비가 있어 삭제할 수 없습니다.');
  if (db.prepare('SELECT 1 FROM moves WHERE from_loc=? OR to_loc=?').get(id, id)) fail('이동 기록이 있는 장소는 삭제할 수 없습니다. 사용 안 함으로 바꾸세요.');
  const cur = db.prepare('SELECT * FROM locations WHERE id=?').get(id);
  if (!cur) fail('장소를 찾을 수 없습니다.');
  if (onlyOne(db, cur)) fail('창고와 정비실은 하나 이상 사용 중이어야 합니다.');
  db.transaction(() => { db.prepare('DELETE FROM locations WHERE id=?').run(id); audit(db, by, '장소 삭제', cur.name); })();
}

// ---------- 장비 ----------
const EQUIP_SELECT = `
  SELECT e.*, t.name AS type_name, p.name AS parent_type_name, l.name AS location_name, l.kind AS location_kind
  FROM equipment e
  JOIN equip_types t ON t.id = e.type_id
  LEFT JOIN equip_types p ON p.id = t.parent_id
  LEFT JOIN locations l ON l.id = e.location_id`;

function listEquipment(db, f = {}) {
  const where = [];
  const args = [];
  if (!f.includeDisposed) where.push(`e.status <> '폐기'`);
  if (f.q) { where.push('(e.asset_no LIKE ? OR e.serial LIKE ? OR e.seal_no LIKE ? OR e.model LIKE ?)'); const q = `%${f.q}%`; args.push(q, q, q, q); }
  if (f.typeId) { where.push('(e.type_id = ? OR t.parent_id = ?)'); args.push(f.typeId, f.typeId); }
  if (f.maker) { where.push('e.maker = ?'); args.push(f.maker); }
  if (f.status) { where.push('e.status = ?'); args.push(f.status); }
  if (f.unsealed) where.push(`(e.seal_no IS NULL OR e.seal_no = '')`);
  return db.prepare(`${EQUIP_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.asset_no`).all(...args);
}
const getEquipment = (db, id) => db.prepare(`${EQUIP_SELECT} WHERE e.id=?`).get(id);

// 봉인번호는 한 번 쓰면 다른 장비에도, 같은 장비에도 다시 쓸 수 없다
function checkSealUnused(db, no, skipEvents = []) {
  const rows = db.prepare(`SELECT id, asset_no FROM seal_events WHERE UPPER(TRIM(seal_no))=UPPER(?)`).all(no).filter((x) => !skipEvents.includes(x.id));
  const hit = rows[0] || (skipEvents.length ? null : db.prepare('SELECT asset_no FROM equipment WHERE UPPER(TRIM(seal_no))=UPPER(?)').get(no));
  if (hit) fail(`봉인번호 ${no}는 이미 ${hit.asset_no}에 사용한 번호입니다.`);
}
const sealDuplicates = (db) => db.prepare(`SELECT UPPER(TRIM(seal_no)) AS seal_no, GROUP_CONCAT(asset_no, ', ') AS assets FROM equipment
  WHERE seal_no IS NOT NULL AND seal_no<>'' AND status<>'폐기' GROUP BY UPPER(TRIM(seal_no)) HAVING COUNT(*)>1`).all();
function checkSerial(db, e) {
  const serial = String(e.serial || '').trim();
  if (!serial) return;
  const hit = db.prepare(`SELECT asset_no FROM equipment WHERE UPPER(TRIM(serial))=UPPER(?) AND UPPER(TRIM(maker))=UPPER(?) AND id<>?`).get(serial, String(e.maker || '').trim(), e.id || 0);
  if (hit) fail(`제조번호 ${serial}는 이미 ${hit.asset_no}에 등록되어 있습니다.`);
}

function saveEquipment(db, e, userId) {
  if (!e.type_id) fail('장비 종류를 고르세요.');
  const asset = String(e.asset_no || '').trim().toUpperCase();
  if (!asset) fail('관리번호를 입력하세요.');
  const dup = db.prepare('SELECT id FROM equipment WHERE asset_no=?').get(asset);
  if (dup && dup.id !== e.id) fail(`관리번호 ${asset}는 이미 등록되어 있습니다.`);
  const seal = String(e.seal_no || '').trim();
  if (!e.id && seal && !e.seal_date) fail('봉인번호를 입력했으면 봉인일자도 입력하세요.');
  if (!e.id && seal) { checkDate(e.seal_date); checkSealUnused(db, seal); }
  if (e.intro_date && !isDate(e.intro_date)) fail('날짜를 올바르게 입력하세요.');
  const tx = db.transaction(() => {
    if (e.id) {
      const cur = getEquipment(db, e.id);
      if (!cur) fail('장비를 찾을 수 없습니다.');
      if (cur.status === STATUS.DISPOSED) fail('폐기한 장비입니다.');
      if ((e.serial || '') !== cur.serial || (e.maker || '') !== cur.maker) checkSerial(db, e);
      // 봉인 정보는 봉인 화면에서만 바꿀 수 있다
      db.prepare('UPDATE equipment SET type_id=?,maker=?,model=?,asset_no=?,serial=?,intro_date=?,memo=? WHERE id=?')
        .run(e.type_id, e.maker || '', e.model || '', asset, e.serial || '', e.intro_date || '', e.memo || '', e.id);
      const next = getEquipment(db, e.id);
      const d = diff([['관리번호', cur.asset_no, next.asset_no], ['종류', cur.type_name, next.type_name], ['제조사', cur.maker, next.maker], ['모델명', cur.model, next.model],
        ['제조번호', cur.serial, next.serial], ['도입일자', cur.intro_date, next.intro_date], ['메모', cur.memo, next.memo]]);
      if (d.length) audit(db, userId, '장비 수정', cur.asset_no, d);
      return e.id;
    }
    checkSerial(db, e);
    const store = locOf(db, 'store');
    const id = db.prepare(`INSERT INTO equipment (type_id,maker,model,asset_no,serial,intro_date,seal_no,seal_date,memo,status,location_id,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(e.type_id, e.maker || '', e.model || '', asset, e.serial || '', e.intro_date || '',
      seal || null, seal ? e.seal_date : null, e.memo || '', STATUS.STORE, store?.id || null, now()).lastInsertRowid;
    if (seal) {
      insertSeal(db, getEquipment(db, id), { kind: '최초 부착', no: seal, date: e.seal_date }, userId);
    }
    audit(db, userId, '장비 등록', asset);
    return id;
  });
  return tx();
}

function disposeEquipment(db, id, reason, userId) {
  const e = getEquipment(db, id);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비입니다.');
  const why = needReason(reason);
  if (e.location_kind === 'table') fail('테이블에 설치된 장비는 먼저 창고로 이동한 뒤 폐기하세요.');
  if (db.prepare(`SELECT 1 FROM repairs WHERE equip_id=? AND status<>'완료' AND canceled_at IS NULL`).get(id)) fail('진행 중인 수리가 있어 폐기할 수 없습니다.');
  db.transaction(() => {
    db.prepare(`UPDATE equipment SET status='폐기', memo = TRIM(memo || ' ' || ?) WHERE id=?`).run(`[폐기 ${today()}] ${why}`, id);
    audit(db, userId, '장비 폐기', e.asset_no, [], why);
  })();
}

// ---------- 이동 ----------
// bumpIds: 도착 테이블에서 창고로 함께 회수할 장비. 나머지는 그 테이블에 그대로 둔다
function doMove(db, { equipId, toLoc, movedAt, reason, note, bumpIds = [] }, userId) {
  const e = getEquipment(db, equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비는 이동할 수 없습니다.');
  const to = db.prepare('SELECT * FROM locations WHERE id=?').get(toLoc);
  if (!to) fail('도착지를 고르세요.');
  if (to.id === e.location_id) fail('출발지와 도착지가 같습니다.');
  if (!reason) fail('이동 사유를 고르세요.');
  if (to.kind === 'table' && !e.seal_no) fail(`${e.asset_no}는 봉인이 없어 테이블에 배치할 수 없습니다. 봉인 재발급을 먼저 등록하세요.`);
  if (to.kind === 'table' && e.status === STATUS.REPAIR) fail(`${e.asset_no}는 수리 중이라 테이블에 배치할 수 없습니다. 수리를 완료하세요.`);
  if (!to.active) fail('사용하지 않는 장소입니다.');
  const at = checkAt(movedAt || now());
  checkOrder(db, e, at);
  if (to.kind === 'table' && e.seal_date && at.slice(0, 10) < e.seal_date) fail(`${e.asset_no}의 봉인일자(${e.seal_date})보다 먼저 테이블에 배치할 수 없습니다.`);
  const tx = db.transaction(() => {
    let group = null;
    if (to.kind === 'table' && bumpIds.length) {
      const store = locOf(db, 'store');
      const others = db.prepare('SELECT * FROM equipment WHERE location_id=? AND id<>?').all(to.id, e.id).filter((o) => bumpIds.includes(o.id));
      if (others.length) group = Date.now();
      for (const o of others) {
        checkOrder(db, o, at);
        insertMove(db, o.id, to.id, store.id, at, '보관', `${e.asset_no} 교체로 회수`, userId, { group });
        db.prepare('UPDATE equipment SET location_id=?, status=? WHERE id=?').run(store.id, STATUS.STORE, o.id);
      }
    }
    insertMove(db, e.id, e.location_id, to.id, at, reason, note || '', userId, { group });
    const status = e.status === STATUS.REPAIR ? STATUS.REPAIR : to.kind === 'table' ? STATUS.USE : STATUS.STORE;
    db.prepare('UPDATE equipment SET location_id=?, status=? WHERE id=?').run(to.id, status, e.id);
  });
  tx();
}
function insertMove(db, equipId, from, to, at, reason, note, userId, { group = null, repair = null } = {}) {
  const e = getEquipment(db, equipId);
  const ln = (id) => (id ? db.prepare('SELECT name FROM locations WHERE id=?').get(id)?.name : null);
  return db.prepare(`INSERT INTO moves (equip_id,from_loc,to_loc,moved_at,reason,note,user_id,asset_no,model,type_name,from_name,to_name,user_name,group_id,repair_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(equipId, from || null, to, at, reason, note, userId, e.asset_no, e.model, e.type_name, ln(from), ln(to), userName(db, userId), group, repair).lastInsertRowid;
}
const openRepair = (db, equipId) => db.prepare(`SELECT * FROM repairs WHERE equip_id=? AND status<>'완료' AND canceled_at IS NULL`).get(equipId);
const moveText = (m) => `${m.moved_at} ${m.from_name || '신규'} → ${m.to_name}`;

// 이동 한 건을 되돌린다. 그 장비의 가장 최근 이동만 되돌릴 수 있다
function revertMove(db, m, reason) {
  const e = getEquipment(db, m.equip_id);
  if (lastMove(db, m.equip_id)?.id !== m.id) fail(`${e.asset_no}는 이 이동 뒤에 다른 이동이 있어 취소할 수 없습니다. 가장 최근 이동부터 취소하세요.`);
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비입니다.');
  const back = m.from_loc ? db.prepare('SELECT * FROM locations WHERE id=?').get(m.from_loc) : locOf(db, 'store');
  if (!back || !back.active) fail('되돌아갈 장소를 사용하고 있지 않아 취소할 수 없습니다.');
  const repairing = !!openRepair(db, e.id);
  if (back.kind === 'table' && !e.seal_no) fail(`${e.asset_no}는 봉인이 없어 테이블로 되돌릴 수 없습니다.`);
  if (back.kind === 'table' && repairing) fail(`${e.asset_no}는 수리 중이라 테이블로 되돌릴 수 없습니다.`);
  db.prepare('UPDATE moves SET canceled_at=?, cancel_reason=? WHERE id=?').run(now(), reason, m.id);
  db.prepare('UPDATE equipment SET location_id=?, status=? WHERE id=?').run(back.id, repairing ? STATUS.REPAIR : back.kind === 'table' ? STATUS.USE : STATUS.STORE, e.id);
}
function cancelMove(db, id, reason, userId) {
  const why = needReason(reason);
  const m = db.prepare('SELECT * FROM moves WHERE id=?').get(id);
  if (!m) fail('이동 기록을 찾을 수 없습니다.');
  if (m.canceled_at) fail('이미 취소한 기록입니다.');
  if (m.repair_id) fail('수리로 자동 등록된 이동입니다. 수리 관리에서 처리하세요.');
  db.transaction(() => {
    const all = m.group_id ? db.prepare('SELECT * FROM moves WHERE group_id=? AND canceled_at IS NULL ORDER BY id DESC').all(m.group_id) : [m];
    for (const x of all) {
      revertMove(db, x, why);
      audit(db, userId, '이동 취소', x.asset_no, [{ field: '이동', before: moveText(x), after: '' }], why);
    }
  })();
}

function listMoves(db, f = {}) {
  const where = [f.includeCanceled ? '1=1' : 'm.canceled_at IS NULL'];
  const args = [];
  if (f.from) { where.push('m.moved_at >= ?'); args.push(f.from); }
  if (f.to) { where.push('m.moved_at <= ?'); args.push(f.to + ' 23:59'); }
  if (f.reason) { where.push('m.reason = ?'); args.push(f.reason); }
  if (f.typeId) { where.push('(e.type_id = ? OR t.parent_id = ?)'); args.push(f.typeId, f.typeId); }
  return db.prepare(`
    SELECT m.*, lt.kind AS to_kind,
      m.canceled_at IS NULL AND m.repair_id IS NULL AND m.id=(SELECT MAX(x.id) FROM moves x WHERE x.equip_id=m.equip_id AND x.canceled_at IS NULL) AS cancelable
    FROM moves m JOIN equipment e ON e.id=m.equip_id JOIN equip_types t ON t.id=e.type_id LEFT JOIN locations lt ON lt.id=m.to_loc
    WHERE ${where.join(' AND ')} ORDER BY m.moved_at ${f.asc ? 'ASC' : 'DESC'}, m.id ${f.asc ? 'ASC' : 'DESC'}`).all(...args);
}

// ---------- 수리 ----------
const assignee = (db, id) => (id ? db.prepare('SELECT id,name,dept FROM users WHERE id=?').get(id) : null) || { id: null, name: null, dept: null };
// 그 시각에 장비가 있던 장소
function locationAt(db, e, at) {
  const ms = db.prepare('SELECT * FROM moves WHERE equip_id=? AND canceled_at IS NULL ORDER BY id').all(e.id);
  const before = ms.filter((m) => m.moved_at <= at).pop();
  return before ? before.to_loc : ms.length ? ms[0].from_loc : e.location_id;
}
function createRepair(db, r, userId) {
  const e = getEquipment(db, r.equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비입니다.');
  if (!String(r.fault || '').trim()) fail('장애 내용을 입력하세요.');
  if (openRepair(db, e.id)) fail(`${e.asset_no}는 이미 수리가 진행 중입니다.`);
  const at = checkAt(r.occurredAt || now());
  const room = locOf(db, 'repair');
  const last = lastMoveAt(db, e.id);
  // 현장 조치: 장비를 옮기지 않고 그 자리에서 해결한 장애. 이동 기록 없이 완료로 남긴다
  const onSite = r.onSite ? 1 : 0;
  const result = String(r.result || '').trim();
  let doneAt = null;
  if (onSite) {
    if (!result) fail('조치 결과를 입력하세요.');
    doneAt = checkAt(r.doneAt || now());
    if (doneAt < at) fail(`발생일시(${at})보다 빠른 완료 일시는 입력할 수 없습니다.`);
  }
  const tx = db.transaction(() => {
    const from = locationAt(db, e, at);
    const who = assignee(db, r.assigneeId);
    const id = db.prepare(`INSERT INTO repairs (equip_id,occurred_at,fault,vendor,status,seal_no,from_loc,assignee_id,created_by,asset_no,model,type_name,from_name,assignee_name,assignee_dept,on_site,result,cost,done_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(e.id, at, r.fault.trim(), r.vendor || '', onSite ? '완료' : '접수', e.seal_no || null, from, who.id, userId, e.asset_no, e.model, e.type_name,
      from ? db.prepare('SELECT name FROM locations WHERE id=?').get(from)?.name : null, who.name, who.dept, onSite, onSite ? result : '', onSite ? Number(r.cost) || 0 : 0, doneAt).lastInsertRowid;
    if (onSite) return id;
    // 발생 뒤에 이미 옮긴 장비면 정비실 입고는 그 이동 다음으로 기록한다
    if (room && e.location_id !== room.id) insertMove(db, e.id, e.location_id, room.id, at < last ? last : at, '수리 입고', '', userId, { repair: id });
    db.prepare('UPDATE equipment SET status=?, location_id=? WHERE id=?').run(STATUS.REPAIR, room?.id || e.location_id, e.id);
    return id;
  });
  return tx();
}
function findOpenRepair(db, id) {
  const cur = db.prepare('SELECT * FROM repairs WHERE id=?').get(id);
  if (!cur) fail('수리 기록을 찾을 수 없습니다.');
  if (cur.canceled_at) fail('이미 취소한 기록입니다.');
  return cur;
}
const pickAssignee = (db, r, cur) => assignee(db, 'assigneeId' in r ? r.assigneeId : cur.assignee_id);
function updateRepair(db, r) {
  const cur = findOpenRepair(db, r.id);
  if (cur.status === '완료') fail('완료된 수리는 고칠 수 없습니다.');
  if (r.fault != null && !String(r.fault).trim()) fail('장애 내용을 입력하세요.');
  const status = r.status === '진행' ? '진행' : cur.status;
  const who = pickAssignee(db, r, cur);
  db.prepare('UPDATE repairs SET fault=?, result=?, vendor=?, cost=?, assignee_id=?, assignee_name=?, assignee_dept=?, status=? WHERE id=?')
    .run(r.fault ?? cur.fault, r.result ?? cur.result, r.vendor ?? cur.vendor, Number(r.cost ?? cur.cost) || 0, who.id, who.name, who.dept, status, r.id);
}
function completeRepair(db, r, userId) {
  const cur = findOpenRepair(db, r.id);
  if (cur.status === '완료') fail('이미 완료된 수리입니다.');
  if (!String(r.result || cur.result || '').trim()) fail('조치 결과를 입력하세요.');
  if (r.fault != null && !String(r.fault).trim()) fail('장애 내용을 입력하세요.');
  const at = checkAt(r.doneAt || now());
  if (at < cur.occurred_at) fail(`발생일시(${cur.occurred_at})보다 빠른 완료 일시는 입력할 수 없습니다.`);
  const store = locOf(db, 'store');
  const e = getEquipment(db, cur.equip_id);
  checkOrder(db, e, at);
  const who = pickAssignee(db, r, cur);
  const tx = db.transaction(() => {
    db.prepare(`UPDATE repairs SET status='완료', fault=?, result=?, vendor=?, cost=?, assignee_id=?, assignee_name=?, assignee_dept=?, done_at=? WHERE id=?`)
      .run(String(r.fault ?? cur.fault).trim(), String(r.result || cur.result).trim(), r.vendor ?? cur.vendor, Number(r.cost ?? cur.cost) || 0, who.id, who.name, who.dept, at, cur.id);
    if (store && e.location_id !== store.id) insertMove(db, e.id, e.location_id, store.id, at, '수리 복귀', '', userId, { repair: cur.id });
    db.prepare('UPDATE equipment SET status=?, location_id=? WHERE id=?').run(STATUS.STORE, store?.id || e.location_id, e.id);
  });
  tx();
}
// 잘못 접수한 수리를 취소한다. 정비실 입고도 함께 되돌린다
function cancelRepair(db, id, reason, userId) {
  const why = needReason(reason);
  const cur = findOpenRepair(db, id);
  if (cur.status === '완료' && !cur.on_site) fail('완료된 수리는 취소할 수 없습니다. 내용이 틀렸으면 정정하세요.');
  db.transaction(() => {
    db.prepare('UPDATE repairs SET canceled_at=?, cancel_reason=? WHERE id=?').run(now(), why, id);
    const m = db.prepare('SELECT * FROM moves WHERE repair_id=? AND canceled_at IS NULL').get(id);
    if (cur.on_site) { /* 장비를 옮기지 않았으므로 되돌릴 것이 없다 */ } else if (m && lastMove(db, cur.equip_id)?.id === m.id) revertMove(db, m, why);
    else {
      const e = getEquipment(db, cur.equip_id);
      db.prepare('UPDATE equipment SET status=? WHERE id=?').run(e.location_kind === 'table' ? STATUS.USE : STATUS.STORE, e.id);
    }
    audit(db, userId, '수리 접수 취소', cur.asset_no, [{ field: '장애 내용', before: `${cur.occurred_at} ${cur.fault}`, after: '' }], why);
  })();
}
function correctRepair(db, r, reason, userId) {
  const why = needReason(reason);
  const cur = findOpenRepair(db, r.id);
  if (cur.status !== '완료') fail('완료된 수리만 정정할 수 있습니다.');
  const fault = String(r.fault || '').trim();
  const result = String(r.result || '').trim();
  if (!fault) fail('장애 내용을 입력하세요.');
  if (!result) fail('조치 결과를 입력하세요.');
  // 담당자를 바꾸지 않았으면 기록 당시의 소속과 성명을 그대로 둔다
  const same = (r.assigneeId || null) === cur.assignee_id;
  const who = same ? { id: cur.assignee_id, name: cur.assignee_name, dept: cur.assignee_dept } : assignee(db, r.assigneeId);
  const cost = Number(r.cost) || 0;
  const d = diff([['장애 내용', cur.fault, fault], ['조치 결과', cur.result, result], ['수리 업체', cur.vendor, r.vendor || ''], ['비용 (원)', cur.cost, cost], ['담당자', cur.assignee_name, who.name], ['소속', cur.assignee_dept, who.dept]]);
  if (!d.length) fail('바뀐 내용이 없습니다.');
  db.transaction(() => {
    db.prepare('UPDATE repairs SET fault=?, result=?, vendor=?, cost=?, assignee_id=?, assignee_name=?, assignee_dept=? WHERE id=?')
      .run(fault, result, r.vendor || '', cost, who.id, who.name, who.dept, cur.id);
    audit(db, userId, '수리 정정', cur.asset_no, d, why);
  })();
}
function listRepairs(db, f = {}) {
  const where = ['r.canceled_at IS NULL'];
  const args = [];
  if (f.from) { where.push('r.occurred_at >= ?'); args.push(f.from); }
  if (f.to) { where.push('r.occurred_at <= ?'); args.push(f.to + ' 23:59'); }
  if (f.status) { where.push('r.status = ?'); args.push(f.status); }
  if (f.typeId) { where.push('(e.type_id = ? OR t.parent_id = ?)'); args.push(f.typeId, f.typeId); }
  return db.prepare(`
    SELECT r.* FROM repairs r JOIN equipment e ON e.id=r.equip_id JOIN equip_types t ON t.id=e.type_id
    WHERE ${where.join(' AND ')} ORDER BY r.occurred_at ${f.asc ? 'ASC' : 'DESC'}, r.id`).all(...args);
}

// ---------- 봉인 ----------
function insertSeal(db, e, { kind, no, date, approved = null, reason = '', memo = '' }, userId) {
  db.prepare(`INSERT INTO seal_events (equip_id,kind,seal_no,event_date,approved_date,reason,memo,user_id,created_at,asset_no,type_name,user_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(e.id, kind, no, date, approved, reason, memo, userId, now(), e.asset_no, e.type_name, userName(db, userId));
}
function releaseSeal(db, { equipId, approvedDate, eventDate, reason, approved }, userId) {
  const e = getEquipment(db, equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (!e.seal_no) fail('봉인되지 않은 장비입니다.');
  if (!approved) fail('카지노감독기구의 해제 승인을 받았는지 확인란에 체크하세요.');
  if (e.location_kind === 'table') fail('테이블에 설치된 장비입니다. 봉인을 해제하기 전에 창고나 정비실로 이동하세요.');
  const date = checkDate(eventDate || today());
  if (approvedDate) { checkDate(approvedDate); if (approvedDate > date) fail('승인일자가 해제일자보다 늦습니다.'); }
  if (e.seal_date && date < e.seal_date) fail(`봉인일자(${e.seal_date})보다 빠른 해제일자는 입력할 수 없습니다.`);
  const tx = db.transaction(() => {
    insertSeal(db, e, { kind: '해제', no: e.seal_no, date, approved: approvedDate || null, reason: reason || '' }, userId);
    db.prepare('UPDATE equipment SET seal_no=NULL, seal_date=NULL WHERE id=?').run(e.id);
  });
  tx();
}
function attachSeal(db, { equipId, sealNo, eventDate, memo }, userId) {
  const e = getEquipment(db, equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.seal_no) fail('이미 봉인된 장비입니다. 먼저 해제를 등록하세요.');
  const no = String(sealNo || '').trim();
  if (!no) fail('새 봉인번호를 입력하세요.');
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비입니다.');
  const date = checkDate(eventDate || today());
  checkSealUnused(db, no);
  const rel = db.prepare(`SELECT event_date FROM seal_events WHERE equip_id=? AND kind='해제' ORDER BY id DESC LIMIT 1`).get(e.id);
  if (rel && date < rel.event_date) fail(`직전 해제일자(${rel.event_date})보다 빠른 부착일자는 입력할 수 없습니다.`);
  const first = !db.prepare('SELECT 1 FROM seal_events WHERE equip_id=?').get(e.id);
  const tx = db.transaction(() => {
    insertSeal(db, e, { kind: first ? '최초 부착' : '재발급 부착', no, date, memo: memo || '' }, userId);
    db.prepare('UPDATE equipment SET seal_no=?, seal_date=? WHERE id=?').run(no, date, e.id);
  });
  tx();
}
// 봉인번호나 부착일자를 잘못 입력했을 때 고친다 (실제 봉인이 바뀐 것이 아님)
function correctSeal(db, { eventId, sealNo, eventDate }, reason, userId) {
  const why = needReason(reason);
  const ev = db.prepare('SELECT * FROM seal_events WHERE id=?').get(eventId);
  if (!ev || ev.kind === '해제') fail('정정할 봉인 부착 기록을 찾을 수 없습니다.');
  const no = String(sealNo || '').trim();
  if (!no) fail('봉인번호를 입력하세요.');
  const date = checkDate(eventDate);
  const near = (op, dir) => db.prepare(`SELECT * FROM seal_events WHERE equip_id=? AND id ${op} ? ORDER BY id ${dir} LIMIT 1`).get(ev.equip_id, ev.id);
  const prev = near('<', 'DESC');
  const next = near('>', 'ASC'); // 이 봉인의 해제 기록
  if (prev && date < prev.event_date) fail(`직전 해제일자(${prev.event_date})보다 빠른 부착일자는 입력할 수 없습니다.`);
  if (next && date > next.event_date) fail(`해제일자(${next.event_date})보다 늦은 부착일자는 입력할 수 없습니다.`);
  const d = diff([['봉인번호', ev.seal_no, no], ['봉인일자', ev.event_date, date]]);
  if (!d.length) fail('바뀐 내용이 없습니다.');
  if (no.toUpperCase() !== ev.seal_no.trim().toUpperCase()) checkSealUnused(db, no, [ev.id, next?.id]);
  db.transaction(() => {
    db.prepare('UPDATE seal_events SET seal_no=?, event_date=? WHERE id=?').run(no, date, ev.id);
    if (next) db.prepare('UPDATE seal_events SET seal_no=? WHERE id=?').run(no, next.id);
    else db.prepare('UPDATE equipment SET seal_no=?, seal_date=? WHERE id=?').run(no, date, ev.equip_id);
    audit(db, userId, '봉인 정정', ev.asset_no, d, why);
  })();
}
function listSealEvents(db, f = {}) {
  const where = ['1=1'];
  const args = [];
  if (f.kind) { where.push('s.kind = ?'); args.push(f.kind); }
  if (f.equipId) { where.push('s.equip_id = ?'); args.push(f.equipId); }
  return db.prepare(`SELECT s.* FROM seal_events s
    WHERE ${where.join(' AND ')} ORDER BY s.event_date DESC, s.id DESC`).all(...args);
}

// ---------- 리포트 ----------
function statusReport(db, f = {}) {
  const rows = db.prepare(`
    SELECT t.id, t.name, t.parent_id,
      SUM(CASE WHEN e.status='사용중' THEN 1 ELSE 0 END) AS inuse,
      SUM(CASE WHEN e.status='수리중' THEN 1 ELSE 0 END) AS repair,
      SUM(CASE WHEN e.status='보관' THEN 1 ELSE 0 END) AS store,
      SUM(CASE WHEN e.status<>'폐기' AND (e.seal_no IS NULL OR e.seal_no='') THEN 1 ELSE 0 END) AS unsealed
    FROM equip_types t LEFT JOIN equipment e ON e.type_id=t.id
    GROUP BY t.id ORDER BY COALESCE(t.parent_id, t.id), t.parent_id IS NOT NULL, t.sort`).all();
  const type = Number(f.typeId) || 0;
  return rows.filter((r) => r.inuse + r.repair + r.store > 0 && (!type || r.id === type || r.parent_id === type));
}
function equipmentHistory(db, equipId) {
  return {
    equipment: getEquipment(db, equipId),
    moves: listMoves(db, { asc: true }).filter((m) => m.equip_id === equipId),
    repairs: listRepairs(db, { asc: true }).filter((r) => r.equip_id === equipId),
    seals: listSealEvents(db, { equipId }).reverse()
  };
}
function dashboard(db) {
  const count = (sql, ...a) => db.prepare(sql).get(...a).c;
  return {
    store: count(`SELECT COUNT(*) c FROM equipment e JOIN locations l ON l.id=e.location_id WHERE l.kind='store' AND e.status<>'폐기'`),
    repairRoom: count(`SELECT COUNT(*) c FROM equipment e JOIN locations l ON l.id=e.location_id WHERE l.kind='repair' AND e.status<>'폐기'`),
    openRepairs: count(`SELECT COUNT(*) c FROM repairs WHERE status<>'완료' AND canceled_at IS NULL`),
    unsealed: count(`SELECT COUNT(*) c FROM equipment WHERE status<>'폐기' AND (seal_no IS NULL OR seal_no='')`)
  };
}

module.exports = {
  AppError, STATUS, SCHEMA, open, checkFile, now, today, audit, listAudits,
  login, changePassword, listUsers, saveUser, unlockUser, resetPassword,
  listTypes, saveType, deleteType, nextAssetNo,
  listLocations, saveLocation, moveLocation, deleteLocation,
  listEquipment, getEquipment, saveEquipment, disposeEquipment,
  doMove, cancelMove, listMoves,
  createRepair, updateRepair, completeRepair, cancelRepair, correctRepair, listRepairs,
  releaseSeal, attachSeal, correctSeal, sealDuplicates, listSealEvents,
  statusReport, equipmentHistory, dashboard
};
