/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
// 업무 규칙과 데이터 변환 테스트. 실행: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const D = require('../electron/db.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tequip-'));
let n = 0;
function setup() {
  const db = D.open(path.join(dir, `t${++n}.db`));
  const T = Object.fromEntries(D.listTypes(db).map((t) => [t.name, t.id]));
  const L = Object.fromEntries(D.listLocations(db).map((l) => [l.name, l.id]));
  const add = (no, seal = '', extra = {}) => D.saveEquipment(db, { type_id: T['셔플러'], asset_no: no, model: 'M1', seal_no: seal, seal_date: seal ? '2026-01-01' : '', ...extra }, 1);
  const move = (id, to, at, o = {}) => D.doMove(db, { equipId: id, toLoc: L[to], reason: '설치', movedAt: at, ...o }, 1);
  const where = (id) => { const e = D.getEquipment(db, id); return `${e.location_name}/${e.status}`; };
  return { db, T, L, add, move, where };
}
const no = (fn, re) => assert.throws(fn, (e) => e instanceof D.AppError && re.test(e.message));

test('지난 기록은 이름을 바꿔도 그대로다', () => {
  const { db, L, add, move } = setup();
  D.saveUser(db, { username: 'kim', name: '김', dept: 'A팀', role: '일반' }, 1);
  const e = add('SH-001', 'S-1');
  move(e, 'BC-01', '2026-02-01 10:00');
  const r = D.createRepair(db, { equipId: e, fault: '걸림', occurredAt: '2026-02-02 10:00', assigneeId: 2 }, 1);
  D.completeRepair(db, { id: r, result: '청소', doneAt: '2026-02-02 11:00' }, 1);
  D.saveUser(db, { id: 2, name: '김철수', dept: 'B팀', role: '일반', active: true }, 1);
  D.saveLocation(db, { ...D.listLocations(db).find((l) => l.id === L['BC-01']), name: 'BC-99' }, 1);
  D.saveEquipment(db, { ...D.getEquipment(db, e), asset_no: 'SH-777', model: 'M2' }, 1);
  const rep = D.listRepairs(db)[0];
  assert.deepEqual([rep.asset_no, rep.assignee_name, rep.assignee_dept, rep.from_name], ['SH-001', '김', 'A팀', 'BC-01']);
  const m = D.listMoves(db, { asc: true })[0];
  assert.deepEqual([m.asset_no, m.model, m.to_name], ['SH-001', 'M1', 'BC-01']);
  const acts = D.listAudits(db).map((a) => a.action);
  for (const a of ['사용자 수정', '장소 수정', '장비 수정']) assert.ok(acts.includes(a), a);
  const d = D.listAudits(db, { q: 'SH-777' })[0].detail.find((x) => x.field === '관리번호');
  assert.deepEqual(d, { field: '관리번호', before: 'SH-001', after: 'SH-777' });
});

test('변경 기록은 고치거나 지울 수 없다', () => {
  const { db, add } = setup();
  add('SH-001');
  assert.throws(() => db.prepare('DELETE FROM audit_log').run(), /append-only/);
  assert.throws(() => db.prepare(`UPDATE audit_log SET action='x'`).run(), /append-only/);
});

test('봉인번호와 제조번호 중복을 막는다', () => {
  const { db, add } = setup();
  const a = add('SH-001', 'S-1', { maker: 'X', serial: 'SN1' });
  no(() => add('SH-002', ' s-1 '), /이미 SH-001/);
  no(() => add('SH-002', '', { maker: 'x', serial: 'sn1' }), /제조번호/);
  add('SH-003', '', { maker: 'Y', serial: 'SN1' });
  const b = add('SH-002');
  D.releaseSeal(db, { equipId: a, approved: true, eventDate: '2026-02-01', approvedDate: '2026-02-01' }, 1);
  no(() => D.attachSeal(db, { equipId: b, sealNo: 'S-1', eventDate: '2026-02-02' }, 1), /이미 SH-001/);
  no(() => D.attachSeal(db, { equipId: a, sealNo: 'S-1', eventDate: '2026-02-02' }, 1), /이미 SH-001/);
  D.attachSeal(db, { equipId: a, sealNo: 'S-2', eventDate: '2026-02-02' }, 1);
});

test('봉인 정정: 해제 기록과 장비까지 함께 고치고 번호를 풀어 준다', () => {
  const { db, add } = setup();
  const a = add('SH-001', 'S-9'); const b = add('SH-002');
  const ev = D.listSealEvents(db, { equipId: a })[0];
  no(() => D.correctSeal(db, { eventId: ev.id, sealNo: 'S-1', eventDate: '2026-01-01' }, '', 1), /사유/);
  D.correctSeal(db, { eventId: ev.id, sealNo: 'S-1', eventDate: '2026-01-02' }, '오타', 1);
  assert.equal(D.getEquipment(db, a).seal_no, 'S-1');
  D.attachSeal(db, { equipId: b, sealNo: 'S-9', eventDate: '2026-01-03' }, 1);
  D.releaseSeal(db, { equipId: a, approved: true, eventDate: '2026-02-01' }, 1);
  D.correctSeal(db, { eventId: ev.id, sealNo: 'S-3', eventDate: '2026-01-02' }, '오타', 1);
  assert.deepEqual(D.listSealEvents(db, { equipId: a }).map((s) => s.seal_no), ['S-3', 'S-3']);
  assert.equal(D.getEquipment(db, a).seal_no, null);
  no(() => D.correctSeal(db, { eventId: ev.id, sealNo: 'S-9', eventDate: '2026-01-02' }, '오타', 1), /이미 SH-002/);
});

test('장소 변경으로 봉인 규칙을 피할 수 없다', () => {
  const { db, L, add, move } = setup();
  const loc = (id) => D.listLocations(db).find((l) => l.id === id);
  no(() => D.saveLocation(db, { ...loc(L['창고']), kind: 'table' }, 1), /하나 이상/);
  add('SH-001');
  no(() => D.saveLocation(db, { ...loc(L['창고']), kind: 'table' }, 1), /구분/);
  no(() => D.saveLocation(db, { ...loc(L['정비실']), active: false }, 1), /하나 이상/);
  no(() => D.deleteLocation(db, L['정비실'], 1), /하나 이상/);
  const s = add('SH-002', 'S-2'); move(s, 'BJ-01', '2026-02-01 10:00');
  no(() => D.saveLocation(db, { ...loc(L['BJ-01']), active: false }, 1), /장비가 있어/);
});

test('날짜를 검사한다', () => {
  const { db, add, move } = setup();
  const e = add('SH-001', 'S-1');
  no(() => move(e, 'BJ-01', '2999-01-01 00:00'), /나중/);
  no(() => move(e, 'BJ-01', '2026-02-31 00:00'), /올바르게/);
  no(() => move(e, 'BJ-01', '2025-12-31 10:00'), /봉인일자/);
  move(e, 'BJ-01', '2026-02-10 10:00');
  no(() => move(e, 'BJ-02', '2026-02-09 10:00'), /직전 이동/);
  const r = D.createRepair(db, { equipId: e, fault: 'x', occurredAt: '2026-02-11 10:00' }, 1);
  no(() => D.completeRepair(db, { id: r, result: 'y', doneAt: '2026-02-10 10:00' }, 1), /발생일시/);
  no(() => add('SH-002', 'S-2', { seal_date: '2999-01-01' }), /나중/);
});

test('먼저 교체한 뒤 접수해도 장애가 난 테이블이 남는다', () => {
  const { db, add, move, where } = setup();
  const a = add('SH-001', 'S-1'); const b = add('SH-002', 'S-2');
  move(a, 'BJ-01', '2026-02-01 10:00');
  move(b, 'BJ-01', '2026-02-02 21:20', { bumpIds: [a] });
  D.createRepair(db, { equipId: a, fault: 'x', occurredAt: '2026-02-02 21:15' }, 1);
  assert.equal(D.listRepairs(db)[0].from_name, 'BJ-01');
  assert.equal(D.listMoves(db)[0].moved_at, '2026-02-02 21:20');
  assert.equal(where(a), '정비실/수리중');
});

test('이동 취소: 최근 것만, 교체는 한꺼번에', () => {
  const { db, add, move, where } = setup();
  const a = add('SH-001', 'S-1'); const b = add('SH-002', 'S-2');
  move(a, 'BJ-01', '2026-02-01 10:00');
  move(b, 'BJ-01', '2026-02-02 10:00', { bumpIds: [a] });
  const ms = D.listMoves(db);
  const first = ms.find((m) => m.moved_at === '2026-02-01 10:00');
  no(() => D.cancelMove(db, first.id, '실수', 1), /최근 이동부터/);
  no(() => D.cancelMove(db, ms[0].id, ' ', 1), /사유/);
  D.cancelMove(db, ms[0].id, '실수', 1);
  assert.deepEqual([where(a), where(b)], ['BJ-01/사용중', '창고/보관']);
  assert.equal(D.listMoves(db).length, 1);
  assert.equal(D.listMoves(db, { includeCanceled: true }).length, 3);
  D.cancelMove(db, first.id, '실수', 1);
  assert.equal(where(a), '창고/보관');
});

test('고른 장비만 회수하고 나머지는 테이블에 함께 둔다', () => {
  const { db, T, add, move, where } = setup();
  const sh = add('SH-001', 'S-1'); const su = add('SU-001', 'S-2', { type_id: T['엔젤슈'] }); const su2 = add('SU-002', 'S-3', { type_id: T['비슈'] });
  move(sh, 'BJ-01', '2026-02-01 10:00'); move(su, 'BJ-01', '2026-02-01 10:10');
  assert.deepEqual([where(sh), where(su)], ['BJ-01/사용중', 'BJ-01/사용중']);
  move(su2, 'BJ-01', '2026-02-02 10:00', { bumpIds: [su] });
  assert.deepEqual([where(sh), where(su), where(su2)], ['BJ-01/사용중', '창고/보관', 'BJ-01/사용중']);
});

test('현장 조치: 옮기지 않고 완료로 남기며, 취소해도 위치가 그대로다', () => {
  const { db, add, move, where } = setup();
  const a = add('SH-001', 'S-1'); move(a, 'BJ-01', '2026-02-01 10:00');
  const base = { equipId: a, fault: '카드 걸림', onSite: true, occurredAt: '2026-02-02 10:00' };
  no(() => D.createRepair(db, base, 1), /조치 결과/);
  no(() => D.createRepair(db, { ...base, result: '제거', doneAt: '2026-02-02 09:00' }, 1), /발생일시/);
  const id = D.createRepair(db, { ...base, result: '걸린 카드 제거', doneAt: '2026-02-02 10:05' }, 1);
  const r = D.listRepairs(db)[0];
  assert.deepEqual([r.status, r.from_name, r.result, r.seal_no, r.done_at], ['완료', 'BJ-01', '걸린 카드 제거', 'S-1', '2026-02-02 10:05']);
  assert.equal(where(a), 'BJ-01/사용중'); assert.equal(D.listMoves(db).length, 1);
  D.cancelRepair(db, id, '중복 등록', 1);
  assert.equal(where(a), 'BJ-01/사용중'); assert.equal(D.listRepairs(db).length, 0);
});

test('봉인을 해제한 뒤에는 이동을 취소해 테이블로 되돌릴 수 없다', () => {
  const { db, L, add, move, where } = setup();
  const a = add('SH-001', 'S-1'); move(a, 'BJ-01', '2026-02-01 10:00'); move(a, '창고', '2026-02-02 10:00');
  D.releaseSeal(db, { equipId: a, approved: true, eventDate: '2026-02-03' }, 1);
  no(() => D.cancelMove(db, D.listMoves(db)[0].id, '실수', 1), /봉인이 없어/);
  assert.equal(where(a), '창고/보관'); assert.ok(L);
});

test('수리 접수 취소와 완료 뒤 정정', () => {
  const { db, add, move, where } = setup();
  D.saveUser(db, { username: 'kim', name: '김', dept: 'A팀', role: '일반' }, 1);
  const a = add('SH-001', 'S-1'); move(a, 'BJ-01', '2026-02-01 10:00');
  const r = D.createRepair(db, { equipId: a, fault: 'x', occurredAt: '2026-02-02 10:00' }, 1);
  no(() => D.cancelMove(db, D.listMoves(db)[0].id, '실수', 1), /수리로 자동/);
  D.cancelRepair(db, r, '장비 착오', 1);
  assert.equal(where(a), 'BJ-01/사용중');
  assert.equal(D.listRepairs(db).length, 0); assert.equal(D.dashboard(db).openRepairs, 0);
  const r2 = D.createRepair(db, { equipId: a, fault: 'x', occurredAt: '2026-02-03 10:00', assigneeId: 2 }, 1);
  D.updateRepair(db, { id: r2, assigneeId: null }); assert.equal(D.listRepairs(db)[0].assignee_name, null);
  D.completeRepair(db, { id: r2, result: 'y', doneAt: '2026-02-03 11:00', assigneeId: 2 }, 1);
  D.saveUser(db, { id: 2, name: '김', dept: 'B팀', role: '일반', active: true }, 1);
  D.correctRepair(db, { id: r2, fault: 'x', result: '롤러 교체', vendor: '', cost: 100, assigneeId: 2 }, '누락', 1);
  const x = D.listRepairs(db)[0];
  assert.deepEqual([x.result, x.cost, x.assignee_dept], ['롤러 교체', 100, 'A팀']);
  no(() => D.cancelRepair(db, r2, 'z', 1), /정정/);
});

test('마지막 관리자는 바꿀 수 없다', () => {
  const { db } = setup();
  no(() => D.saveUser(db, { id: 1, name: '관리자', role: '일반', active: true }, 1), /관리자가 한 명/);
});

test('폐기는 사유가 필요하고 기록에 남는다', () => {
  const { db, add } = setup();
  const a = add('SH-001');
  no(() => D.disposeEquipment(db, a, '', 1), /사유/);
  D.disposeEquipment(db, a, '노후', 1);
  assert.equal(D.listAudits(db)[0].reason, '노후');
});

test('현황 리포트 종류 필터', () => {
  const { db, T, add } = setup();
  add('SH-001'); D.saveEquipment(db, { type_id: T['엔젤슈'], asset_no: 'SU-001' }, 1);
  assert.deepEqual(D.statusReport(db, { typeId: String(T['슈']) }).map((r) => r.name), ['엔젤슈']);
  assert.equal(D.statusReport(db).length, 2);
});

test('v1.1 데이터를 변환하고 원본을 남긴다', () => {
  const file = path.join(dir, 'old.db');
  const o = new Database(file); o.exec(D.SCHEMA);
  o.exec(`INSERT INTO users (username,name,dept,role,pw_hash) VALUES ('admin','관리자','팀','관리자','x');
    INSERT INTO equip_types (name,code) VALUES ('셔플러','SH');
    INSERT INTO locations (name,kind) VALUES ('창고','store'),('정비실','repair'),('BJ-01','table');
    INSERT INTO equipment (type_id,asset_no,model,seal_no,seal_date,status,location_id,created_at) VALUES (1,'SH-001','M','S-1','2026-01-01','수리중',2,'x'),(1,'SH-002','M','S-1','2026-01-01','보관',1,'x');
    INSERT INTO moves (equip_id,from_loc,to_loc,moved_at,reason,user_id) VALUES (1,1,3,'2026-02-01 10:00','설치',1),(1,3,2,'2026-02-02 10:00','수리 입고',1);
    INSERT INTO repairs (equip_id,occurred_at,fault,from_loc,assignee_id) VALUES (1,'2026-02-02 10:00','걸림',3,1);
    INSERT INTO seal_events (equip_id,kind,seal_no,event_date,user_id,created_at) VALUES (1,'최초 부착','S-1','2026-01-01',1,'x'),(2,'최초 부착','S-1','2026-01-01',1,'x');`);
  o.close();
  assert.ok(D.checkFile(file));
  const db = D.open(file);
  const m = D.listMoves(db)[0];
  assert.deepEqual([m.asset_no, m.from_name, m.to_name, m.repair_id], ['SH-001', 'BJ-01', '정비실', 1]);
  assert.equal(D.listRepairs(db)[0].assignee_dept, '팀');
  assert.deepEqual(D.sealDuplicates(db), [{ seal_no: 'S-1', assets: 'SH-001, SH-002' }]);
  // 이미 중복된 번호는 정정으로 풀 수 있다
  D.correctSeal(db, { eventId: 2, sealNo: 'S-2', eventDate: '2026-01-01' }, '중복 정리', 1);
  assert.equal(D.sealDuplicates(db).length, 0);
  D.cancelRepair(db, 1, '착오', 1);
  assert.equal(D.getEquipment(db, 1).location_name, 'BJ-01');
  db.close();
  const kept = fs.readdirSync(dir).filter((f) => f.startsWith('old.db.before-v1.3'));
  assert.equal(kept.length, 1);
  D.open(file).close();
  assert.equal(fs.readdirSync(dir).filter((f) => f.startsWith('old.db.before-v1.3')).length, 1);
});

test('백업 파일이 아니면 거른다', () => {
  const f = path.join(dir, 'bad.db');
  fs.writeFileSync(f, 'hello'); assert.equal(D.checkFile(f), false);
  const g = path.join(dir, 'other.db'); const d = new Database(g); d.exec('CREATE TABLE a(b)'); d.close();
  assert.equal(D.checkFile(g), false);
});
