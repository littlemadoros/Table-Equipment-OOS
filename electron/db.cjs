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
  seed(db);
  return db;
}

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

function saveUser(db, u) {
  const name = String(u.name || '').trim();
  if (!name) fail('성명을 입력하세요.');
  const role = u.role === '관리자' ? '관리자' : '일반';
  if (u.id) {
    db.prepare('UPDATE users SET name=?, dept=?, role=?, active=? WHERE id=?').run(name, u.dept || '', role, u.active ? 1 : 0, u.id);
    return u.id;
  }
  const username = String(u.username || '').trim();
  if (!/^[A-Za-z0-9_.-]{2,20}$/.test(username)) fail('아이디는 영문, 숫자 2~20자로 입력하세요.');
  if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) fail('이미 있는 아이디입니다.');
  return db.prepare('INSERT INTO users (username,name,dept,role,pw_hash,must_change) VALUES (?,?,?,?,?,1)')
    .run(username, name, u.dept || '', role, bcrypt.hashSync(username, 10)).lastInsertRowid;
}
const unlockUser = (db, id) => db.prepare('UPDATE users SET locked=0, fail_count=0 WHERE id=?').run(id);
function resetPassword(db, id) {
  const u = db.prepare('SELECT username FROM users WHERE id=?').get(id);
  if (!u) fail('사용자를 찾을 수 없습니다.');
  db.prepare('UPDATE users SET pw_hash=?, must_change=1, locked=0, fail_count=0 WHERE id=?').run(bcrypt.hashSync(u.username, 10), id);
}

// ---------- 장비 종류 ----------
const listTypes = (db) => db.prepare(`
  SELECT t.*, (SELECT COUNT(*) FROM equipment e WHERE e.type_id=t.id AND e.status<>'폐기') AS cnt
  FROM equip_types t ORDER BY COALESCE(t.parent_id, t.id), t.parent_id IS NOT NULL, t.sort, t.id`).all();

function saveType(db, t) {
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
    db.prepare('UPDATE equip_types SET parent_id=?,name=?,code=?,sort=?,memo=?,active=? WHERE id=?').run(...args, t.id);
    return t.id;
  }
  return db.prepare('INSERT INTO equip_types (parent_id,name,code,sort,memo,active) VALUES (?,?,?,?,?,?)').run(...args).lastInsertRowid;
}
function deleteType(db, id) {
  if (db.prepare('SELECT 1 FROM equipment WHERE type_id=?').get(id)) fail('등록된 장비가 있어 삭제할 수 없습니다. 대신 사용 중을 해제하세요.');
  if (db.prepare('SELECT 1 FROM equip_types WHERE parent_id=?').get(id)) fail('세부 종류가 있어 삭제할 수 없습니다.');
  db.prepare('DELETE FROM equip_types WHERE id=?').run(id);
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
const locOf = (db, kind) => db.prepare('SELECT * FROM locations WHERE kind=? ORDER BY id LIMIT 1').get(kind);
function saveLocation(db, l) {
  const name = String(l.name || '').trim();
  if (!name) fail('장소 이름을 입력하세요.');
  const kind = ['table', 'store', 'repair'].includes(l.kind) ? l.kind : 'table';
  const dup = db.prepare('SELECT id FROM locations WHERE name=?').get(name);
  if (dup && dup.id !== l.id) fail('같은 이름의 장소가 있습니다.');
  const args = [name, kind, l.floor || '메인 플로어', l.zone || '', l.shape || 'bj', Math.round(l.x || 40), Math.round(l.y || 40), Number(l.sort) || 0, l.active === false ? 0 : 1];
  if (l.id) {
    db.prepare('UPDATE locations SET name=?,kind=?,floor=?,zone=?,shape=?,x=?,y=?,sort=?,active=? WHERE id=?').run(...args, l.id);
    return l.id;
  }
  return db.prepare('INSERT INTO locations (name,kind,floor,zone,shape,x,y,sort,active) VALUES (?,?,?,?,?,?,?,?,?)').run(...args).lastInsertRowid;
}
const moveLocation = (db, id, x, y) => db.prepare('UPDATE locations SET x=?, y=? WHERE id=?').run(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), id);
function deleteLocation(db, id) {
  if (db.prepare('SELECT 1 FROM equipment WHERE location_id=?').get(id)) fail('이 장소에 장비가 있어 삭제할 수 없습니다.');
  if (db.prepare('SELECT 1 FROM moves WHERE from_loc=? OR to_loc=?').get(id, id)) fail('이동 기록이 있는 장소는 삭제할 수 없습니다. 사용 안 함으로 바꾸세요.');
  db.prepare('DELETE FROM locations WHERE id=?').run(id);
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

function saveEquipment(db, e, userId) {
  if (!e.type_id) fail('장비 종류를 고르세요.');
  const asset = String(e.asset_no || '').trim().toUpperCase();
  if (!asset) fail('관리번호를 입력하세요.');
  const dup = db.prepare('SELECT id FROM equipment WHERE asset_no=?').get(asset);
  if (dup && dup.id !== e.id) fail(`관리번호 ${asset}는 이미 등록되어 있습니다.`);
  const seal = String(e.seal_no || '').trim();
  if (seal && !e.seal_date) fail('봉인번호를 입력했으면 봉인일자도 입력하세요.');
  const tx = db.transaction(() => {
    if (e.id) {
      const cur = getEquipment(db, e.id);
      if (!cur) fail('장비를 찾을 수 없습니다.');
      // 봉인 정보는 봉인 화면에서만 바꿀 수 있다
      db.prepare('UPDATE equipment SET type_id=?,maker=?,model=?,asset_no=?,serial=?,intro_date=?,memo=? WHERE id=?')
        .run(e.type_id, e.maker || '', e.model || '', asset, e.serial || '', e.intro_date || '', e.memo || '', e.id);
      return e.id;
    }
    const store = locOf(db, 'store');
    const id = db.prepare(`INSERT INTO equipment (type_id,maker,model,asset_no,serial,intro_date,seal_no,seal_date,memo,status,location_id,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(e.type_id, e.maker || '', e.model || '', asset, e.serial || '', e.intro_date || '',
      seal || null, seal ? e.seal_date : null, e.memo || '', STATUS.STORE, store?.id || null, now()).lastInsertRowid;
    if (seal) {
      db.prepare(`INSERT INTO seal_events (equip_id,kind,seal_no,event_date,user_id,created_at) VALUES (?,?,?,?,?,?)`)
        .run(id, '최초 부착', seal, e.seal_date, userId, now());
    }
    return id;
  });
  return tx();
}

function disposeEquipment(db, id, reason, userId) {
  const e = getEquipment(db, id);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.location_kind === 'table') fail('테이블에 설치된 장비는 먼저 창고로 이동한 뒤 폐기하세요.');
  if (db.prepare(`SELECT 1 FROM repairs WHERE equip_id=? AND status<>'완료'`).get(id)) fail('진행 중인 수리가 있어 폐기할 수 없습니다.');
  db.prepare(`UPDATE equipment SET status='폐기', memo = TRIM(memo || ' ' || ?) WHERE id=?`).run(`[폐기 ${today()}] ${reason || ''}`, id);
}

// ---------- 이동 ----------
function doMove(db, { equipId, toLoc, movedAt, reason, note, bumpExisting }, userId) {
  const e = getEquipment(db, equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비는 이동할 수 없습니다.');
  const to = db.prepare('SELECT * FROM locations WHERE id=?').get(toLoc);
  if (!to) fail('도착지를 고르세요.');
  if (to.id === e.location_id) fail('출발지와 도착지가 같습니다.');
  if (!reason) fail('이동 사유를 고르세요.');
  if (to.kind === 'table' && !e.seal_no) fail(`${e.asset_no}는 봉인이 없어 테이블에 배치할 수 없습니다. 봉인 재발급을 먼저 등록하세요.`);
  if (to.kind === 'table' && e.status === STATUS.REPAIR) fail(`${e.asset_no}는 수리 중이라 테이블에 배치할 수 없습니다. 수리를 완료하세요.`);
  const at = movedAt || now();
  const tx = db.transaction(() => {
    if (to.kind === 'table' && bumpExisting) {
      const store = locOf(db, 'store');
      const others = db.prepare('SELECT id FROM equipment WHERE location_id=? AND id<>?').all(to.id, e.id);
      for (const o of others) {
        insertMove(db, o.id, to.id, store.id, at, '보관', `${e.asset_no} 교체로 회수`, userId);
        db.prepare('UPDATE equipment SET location_id=?, status=? WHERE id=?').run(store.id, STATUS.STORE, o.id);
      }
    }
    insertMove(db, e.id, e.location_id, to.id, at, reason, note || '', userId);
    const status = e.status === STATUS.REPAIR ? STATUS.REPAIR : to.kind === 'table' ? STATUS.USE : STATUS.STORE;
    db.prepare('UPDATE equipment SET location_id=?, status=? WHERE id=?').run(to.id, status, e.id);
  });
  tx();
}
const insertMove = (db, equipId, from, to, at, reason, note, userId) =>
  db.prepare('INSERT INTO moves (equip_id,from_loc,to_loc,moved_at,reason,note,user_id) VALUES (?,?,?,?,?,?,?)').run(equipId, from || null, to, at, reason, note, userId);

function listMoves(db, f = {}) {
  const where = ['1=1'];
  const args = [];
  if (f.from) { where.push('m.moved_at >= ?'); args.push(f.from); }
  if (f.to) { where.push('m.moved_at <= ?'); args.push(f.to + ' 23:59'); }
  if (f.reason) { where.push('m.reason = ?'); args.push(f.reason); }
  if (f.typeId) { where.push('(e.type_id = ? OR t.parent_id = ?)'); args.push(f.typeId, f.typeId); }
  return db.prepare(`
    SELECT m.*, e.asset_no, e.model, t.name AS type_name, lf.name AS from_name, lt.name AS to_name, lt.kind AS to_kind, u.name AS user_name
    FROM moves m JOIN equipment e ON e.id=m.equip_id JOIN equip_types t ON t.id=e.type_id
    LEFT JOIN locations lf ON lf.id=m.from_loc LEFT JOIN locations lt ON lt.id=m.to_loc LEFT JOIN users u ON u.id=m.user_id
    WHERE ${where.join(' AND ')} ORDER BY m.moved_at ${f.asc ? 'ASC' : 'DESC'}, m.id ${f.asc ? 'ASC' : 'DESC'}`).all(...args);
}

// ---------- 수리 ----------
function createRepair(db, r, userId) {
  const e = getEquipment(db, r.equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (e.status === STATUS.DISPOSED) fail('폐기한 장비입니다.');
  if (!String(r.fault || '').trim()) fail('장애 내용을 입력하세요.');
  if (db.prepare(`SELECT 1 FROM repairs WHERE equip_id=? AND status<>'완료'`).get(e.id)) fail(`${e.asset_no}는 이미 수리가 진행 중입니다.`);
  const at = r.occurredAt || now();
  const repairLoc = locOf(db, 'repair');
  const tx = db.transaction(() => {
    const id = db.prepare(`INSERT INTO repairs (equip_id,occurred_at,fault,vendor,status,seal_no,from_loc,assignee_id,created_by)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(e.id, at, r.fault.trim(), r.vendor || '', '접수', e.seal_no || null, e.location_id, r.assigneeId || null, userId).lastInsertRowid;
    if (repairLoc && e.location_id !== repairLoc.id) insertMove(db, e.id, e.location_id, repairLoc.id, at, '수리 입고', '', userId);
    db.prepare('UPDATE equipment SET status=?, location_id=? WHERE id=?').run(STATUS.REPAIR, repairLoc?.id || e.location_id, e.id);
    return id;
  });
  return tx();
}
function updateRepair(db, r) {
  const cur = db.prepare('SELECT * FROM repairs WHERE id=?').get(r.id);
  if (!cur) fail('수리 기록을 찾을 수 없습니다.');
  if (cur.status === '완료') fail('완료된 수리는 고칠 수 없습니다.');
  const status = r.status === '진행' ? '진행' : cur.status;
  db.prepare('UPDATE repairs SET fault=?, result=?, vendor=?, cost=?, assignee_id=?, status=? WHERE id=?')
    .run(r.fault ?? cur.fault, r.result ?? cur.result, r.vendor ?? cur.vendor, Number(r.cost ?? cur.cost) || 0, r.assigneeId ?? cur.assignee_id, status, r.id);
}
function completeRepair(db, r, userId) {
  const cur = db.prepare('SELECT * FROM repairs WHERE id=?').get(r.id);
  if (!cur) fail('수리 기록을 찾을 수 없습니다.');
  if (cur.status === '완료') fail('이미 완료된 수리입니다.');
  if (!String(r.result || cur.result || '').trim()) fail('조치 결과를 입력하세요.');
  const at = r.doneAt || now();
  const store = locOf(db, 'store');
  const e = getEquipment(db, cur.equip_id);
  const tx = db.transaction(() => {
    db.prepare(`UPDATE repairs SET status='완료', result=?, cost=?, assignee_id=?, done_at=? WHERE id=?`)
      .run(String(r.result || cur.result).trim(), Number(r.cost ?? cur.cost) || 0, r.assigneeId ?? cur.assignee_id, at, cur.id);
    if (store && e.location_id !== store.id) insertMove(db, e.id, e.location_id, store.id, at, '수리 복귀', '', userId);
    db.prepare('UPDATE equipment SET status=?, location_id=? WHERE id=?').run(STATUS.STORE, store?.id || e.location_id, e.id);
  });
  tx();
}
function listRepairs(db, f = {}) {
  const where = ['1=1'];
  const args = [];
  if (f.from) { where.push('r.occurred_at >= ?'); args.push(f.from); }
  if (f.to) { where.push('r.occurred_at <= ?'); args.push(f.to + ' 23:59'); }
  if (f.status) { where.push('r.status = ?'); args.push(f.status); }
  if (f.typeId) { where.push('(e.type_id = ? OR t.parent_id = ?)'); args.push(f.typeId, f.typeId); }
  return db.prepare(`
    SELECT r.*, e.asset_no, e.model, t.name AS type_name, lf.name AS from_name, u.name AS assignee_name, u.dept AS assignee_dept
    FROM repairs r JOIN equipment e ON e.id=r.equip_id JOIN equip_types t ON t.id=e.type_id
    LEFT JOIN locations lf ON lf.id=r.from_loc LEFT JOIN users u ON u.id=r.assignee_id
    WHERE ${where.join(' AND ')} ORDER BY r.occurred_at ${f.asc ? 'ASC' : 'DESC'}, r.id`).all(...args);
}

// ---------- 봉인 ----------
function releaseSeal(db, { equipId, approvedDate, eventDate, reason, approved }, userId) {
  const e = getEquipment(db, equipId);
  if (!e) fail('장비를 찾을 수 없습니다.');
  if (!e.seal_no) fail('봉인되지 않은 장비입니다.');
  if (!approved) fail('카지노감독기구의 해제 승인을 받았는지 확인란에 체크하세요.');
  if (e.location_kind === 'table') fail('테이블에 설치된 장비입니다. 봉인을 해제하기 전에 창고나 정비실로 이동하세요.');
  const tx = db.transaction(() => {
    db.prepare(`INSERT INTO seal_events (equip_id,kind,seal_no,event_date,approved_date,reason,user_id,created_at) VALUES (?,?,?,?,?,?,?,?)`)
      .run(e.id, '해제', e.seal_no, eventDate || today(), approvedDate || null, reason || '', userId, now());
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
  const date = eventDate || today();
  const first = !db.prepare('SELECT 1 FROM seal_events WHERE equip_id=?').get(e.id);
  const tx = db.transaction(() => {
    db.prepare(`INSERT INTO seal_events (equip_id,kind,seal_no,event_date,memo,user_id,created_at) VALUES (?,?,?,?,?,?,?)`)
      .run(e.id, first ? '최초 부착' : '재발급 부착', no, date, memo || '', userId, now());
    db.prepare('UPDATE equipment SET seal_no=?, seal_date=? WHERE id=?').run(no, date, e.id);
  });
  tx();
}
function listSealEvents(db, f = {}) {
  const where = ['1=1'];
  const args = [];
  if (f.kind) { where.push('s.kind = ?'); args.push(f.kind); }
  if (f.equipId) { where.push('s.equip_id = ?'); args.push(f.equipId); }
  return db.prepare(`SELECT s.*, e.asset_no, t.name AS type_name, u.name AS user_name FROM seal_events s
    JOIN equipment e ON e.id=s.equip_id JOIN equip_types t ON t.id=e.type_id LEFT JOIN users u ON u.id=s.user_id
    WHERE ${where.join(' AND ')} ORDER BY s.event_date DESC, s.id DESC`).all(...args);
}

// ---------- 리포트 ----------
function statusReport(db) {
  const rows = db.prepare(`
    SELECT t.id, t.name, t.parent_id,
      SUM(CASE WHEN e.status='사용중' THEN 1 ELSE 0 END) AS inuse,
      SUM(CASE WHEN e.status='수리중' THEN 1 ELSE 0 END) AS repair,
      SUM(CASE WHEN e.status='보관' THEN 1 ELSE 0 END) AS store,
      SUM(CASE WHEN e.status<>'폐기' AND (e.seal_no IS NULL OR e.seal_no='') THEN 1 ELSE 0 END) AS unsealed
    FROM equip_types t LEFT JOIN equipment e ON e.type_id=t.id
    GROUP BY t.id ORDER BY COALESCE(t.parent_id, t.id), t.parent_id IS NOT NULL, t.sort`).all();
  return rows.filter((r) => r.inuse + r.repair + r.store > 0);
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
    openRepairs: count(`SELECT COUNT(*) c FROM repairs WHERE status<>'완료'`),
    unsealed: count(`SELECT COUNT(*) c FROM equipment WHERE status<>'폐기' AND (seal_no IS NULL OR seal_no='')`)
  };
}

module.exports = {
  AppError, STATUS, open, now, today,
  login, changePassword, listUsers, saveUser, unlockUser, resetPassword,
  listTypes, saveType, deleteType, nextAssetNo,
  listLocations, saveLocation, moveLocation, deleteLocation,
  listEquipment, getEquipment, saveEquipment, disposeEquipment,
  doMove, listMoves,
  createRepair, updateRepair, completeRepair, listRepairs,
  releaseSeal, attachSeal, listSealEvents,
  statusReport, equipmentHistory, dashboard
};
