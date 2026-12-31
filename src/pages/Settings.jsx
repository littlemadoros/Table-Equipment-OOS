/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useState } from 'react';
import { call, monthStart, today } from '../api.js';
import { Field, Pill, Tabs, useAction, useLoad } from '../ui.jsx';
import { t as T } from '../i18n.js';
import { LangSwitch } from '../ui.jsx';
import { SHAPES } from './FloorPlan.jsx';

export default function Settings({ user, lang, onLang }) {
  const admin = user.role === '관리자';
  const [tab, setTab] = useState(admin ? 'users' : 'backup');
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{T('환경설정')}</h1>
          <p>{T('사용자, 장소와 배치도, 데이터 백업을 관리합니다.')} {admin ? '' : T('대부분의 설정은 관리자만 바꿀 수 있습니다.')}</p>
        </div>
      </div>
      <Tabs label={T('설정 항목')} value={tab} onChange={setTab} items={[['users', '사용자'], ['places', '장소와 배치도'], ['backup', '백업과 복원'], ...(admin ? [['audit', '변경 기록']] : []), ['lang', '화면 언어']]} />
      {tab === 'users' && <Users admin={admin} me={user} />}
      {tab === 'places' && <Places admin={admin} />}
      {tab === 'backup' && <Backup admin={admin} />}
      {tab === 'audit' && admin && <Audit />}
      {tab === 'lang' && (
        <section className="card card-pad" style={{ maxWidth: 560 }} aria-label={T('화면 언어')}>
          <h2 className="title">{T('화면 언어')}</h2>
          <p className="muted" style={{ lineHeight: 1.6 }}>{T('메뉴, 화면, 리포트 양식에 쓸 언어를 고르세요. 이 PC에 저장되며 로그인 화면에서도 바꿀 수 있습니다. 직접 입력한 이름과 메모는 바뀌지 않습니다.')}</p>
          <LangSwitch lang={lang} onChange={onLang} />
        </section>
      )}
    </>
  );
}

const EMPTY_USER = { id: null, username: '', name: '', dept: '', role: '일반', active: true };

function Users({ admin, me }) {
  const [list, reload] = useLoad('users');
  const [form, setForm] = useState(EMPTY_USER);
  const [run, busy] = useAction();
  const status = (u) => (u.locked ? '잠김' : u.active ? '사용 중' : '사용 안 함');
  const save = async (e) => {
    e.preventDefault();
    if (await run(() => call('saveUser', form), form.id ? T('사용자 정보를 저장했습니다.') : T('{id}를 등록했습니다. 첫 비밀번호는 아이디와 같습니다.', { id: form.username }))) { setForm(EMPTY_USER); reload(); }
  };
  const act = async (fn, msg) => { if (await run(fn, msg)) reload(); };

  return (
    <div className="split">
      <section className="card grow" aria-label={T('사용자 목록')}>
        <div className="card-head"><h2>{T('사용자 {n}명', { n: list?.length ?? '' })}</h2></div>
        <div className="scroll-x">
          <table className="grid" style={{ minWidth: 760 }}>
            <thead><tr><th>{T('아이디')}</th><th>{T('성명')}</th><th>{T('소속')}</th><th>{T('권한')}</th><th>{T('상태')}</th><th>{T('마지막 로그인')}</th><th><span className="sr">{T('작업')}</span></th></tr></thead>
            <tbody>{(list || []).map((u) => (
              <tr key={u.id} className={`${admin ? 'click' : ''} ${form.id === u.id ? 'sel' : ''}`} onClick={() => admin && setForm({ ...u, active: !!u.active })}>
                <td className="num">{u.username}</td><td>{u.name}</td><td>{u.dept}</td><td>{T(u.role)}</td>
                <td><Pill value={status(u)} /></td><td className="muted nowrap">{u.last_login || '-'}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                  {admin && u.locked ? <button className="btn sm danger-fill" style={{ marginRight: 6 }} onClick={() => act(() => call('unlockUser', u.id), T('잠금을 해제했습니다.'))}>{T('잠금 해제')}</button> : null}
                  {admin && u.id !== me.id && <button className="btn sm" onClick={() => window.confirm(T('{name}의 비밀번호를 아이디({id})로 초기화할까요?', { name: u.name, id: u.username })) && act(() => call('resetPassword', u.id), T('비밀번호를 초기화했습니다.'))}>{T('비밀번호 초기화')}</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="card-foot">{T('비밀번호를 5회 연속 틀리면 계정이 잠깁니다. 초기화한 사용자는 다음 로그인 때 새 비밀번호를 정해야 합니다.')}</p>
      </section>
      {admin && (
        <form className="card card-pad side" onSubmit={save} aria-label={T('사용자 등록')}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="title">{form.id ? T('{no} 수정', { no: form.username }) : T('사용자 등록')}</h2>
            {form.id && <button type="button" className="btn sm" onClick={() => setForm(EMPTY_USER)}>{T('새로 등록')}</button>}
          </div>
          <div className="grid2">
            <Field label={T('아이디')}><input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} readOnly={!!form.id} required /></Field>
            <Field label={T('성명')}><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label={T('소속')}><input value={form.dept} onChange={(e) => setForm({ ...form, dept: e.target.value })} /></Field>
            <Field label={T('권한')}>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} disabled={form.id === me.id}><option value="일반">{T('일반')}</option><option value="관리자">{T('관리자')}</option></select>
            </Field>
          </div>
          {form.id && form.id !== me.id && <label className="check"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />{T('사용 중')}</label>}
          <p className="hint">{T('소속과 성명은 장애일지의 담당자 칸에 그대로 출력됩니다. 첫 비밀번호는 아이디와 같고, 첫 로그인 때 바꾸게 됩니다.')}</p>
          <button className="btn primary" disabled={busy}>{form.id ? T('사용자 저장') : T('사용자 등록')}</button>
        </form>
      )}
    </div>
  );
}

const EMPTY_PLACE = { id: null, name: '', kind: 'table', floor: '메인 플로어', zone: '', shape: 'bj', x: 40, y: 40, sort: 100, active: true };
const KIND = { table: '테이블', store: '창고', repair: '정비실' };

function Places({ admin }) {
  const [list, reload] = useLoad('locations');
  const [form, setForm] = useState(EMPTY_PLACE);
  const [run, busy] = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async (e) => { e.preventDefault(); if (await run(() => call('saveLocation', form), T('장소를 저장했습니다.'))) { setForm(EMPTY_PLACE); reload(); } };
  const del = async () => { if (window.confirm(T('{name}을 삭제할까요?', { name: T(form.name) })) && await run(() => call('deleteLocation', form.id), T('삭제했습니다.'))) { setForm(EMPTY_PLACE); reload(); } };
  return (
    <div className="split">
      <section className="card grow" aria-label={T('장소 목록')}>
        <div className="card-head"><h2>{T('장소')}</h2><span className="hint">{T('테이블은 장비를 설치하는 자리로만 쓰이며 따로 관리하지 않습니다. 위치는 배치도의 위치 편집에서 끌어서 옮깁니다.')}</span></div>
        <div className="scroll-x">
          <table className="grid" style={{ minWidth: 600 }}>
            <thead><tr><th>{T('이름')}</th><th>{T('구분')}</th><th>{T('플로어')}</th><th>{T('구역')}</th><th>{T('모양')}</th><th>{T('사용')}</th></tr></thead>
            <tbody>{(list || []).map((l) => (
              <tr key={l.id} className={`${admin ? 'click' : ''} ${form.id === l.id ? 'sel' : ''}`} onClick={() => admin && setForm({ ...l, active: !!l.active })}>
                <td className="num">{T(l.name)}</td><td>{T(KIND[l.kind])}</td><td>{l.kind === 'table' ? T(l.floor) : '-'}</td><td>{T(l.zone || '-')}</td>
                <td>{l.kind === 'table' ? T(SHAPES[l.shape]?.label) : '-'}</td><td>{l.active ? T('사용') : T('사용 안 함')}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      {admin && (
        <form className="card card-pad side" onSubmit={save} aria-label={T('장소 등록')}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="title">{form.id ? T('{no} 수정', { no: T(form.name) }) : T('장소 추가')}</h2>
            {form.id && <button type="button" className="btn sm" onClick={() => setForm(EMPTY_PLACE)}>{T('새로 추가')}</button>}
          </div>
          <div className="grid2">
            <Field label={T('이름')}><input value={form.name} onChange={set('name')} placeholder={T('예: BJ-07')} required /></Field>
            <Field label={T('구분')}><select value={form.kind} onChange={set('kind')}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{T(v)}</option>)}</select></Field>
            {form.kind === 'table' && <>
              <Field label={T('플로어')}><input value={form.floor} onChange={set('floor')} placeholder={T('메인 플로어')} /></Field>
              <Field label={T('구역')}><input value={form.zone} onChange={set('zone')} placeholder={T('예: A 구역 블랙잭')} /></Field>
              <Field label={T('모양')} className="span2"><select value={form.shape} onChange={set('shape')}>{Object.entries(SHAPES).map(([k, v]) => <option key={k} value={k}>{T(v.label)}</option>)}</select></Field>
            </>}
          </div>
          <label className="check"><input type="checkbox" checked={form.active} onChange={set('active')} />{T('사용 중')}</label>
          <div className="btn-row">
            {form.id && <button type="button" className="btn" onClick={del}>{T('삭제')}</button>}
            <button className="btn primary" style={{ flex: 2 }} disabled={busy}>{T('장소 저장')}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function Backup({ admin }) {
  const [info, reload] = useLoad('backupInfo');
  const [run, busy] = useAction();
  const size = info ? `${(info.size / 1024 / 1024).toFixed(1)}MB` : '';
  const restore = async () => {
    if (!window.confirm(T('복원하면 지금 데이터가 백업 시점으로 바뀝니다. 복원 전에 현재 데이터를 자동으로 한 번 더 백업합니다. 계속할까요?'))) return;
    const ok = await run(() => call('restore'));
    if (ok === true) { window.alert(T('복원했습니다. 다시 로그인하세요.')); window.location.reload(); }
  };
  return (
    <div className="split">
      <section className="card card-pad grow" aria-label={T('데이터 백업')}>
        <h2 className="title">{T('데이터 백업')}</h2>
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '110px minmax(0,1fr)', rowGap: 10, columnGap: 12 }}>
          <dt className="muted">{T('DB 파일')}</dt><dd style={{ margin: 0, wordBreak: 'break-all' }}>{info?.dbFile} ({size})</dd>
          <dt className="muted">{T('마지막 백업')}</dt><dd style={{ margin: 0 }}>{info?.lastBackup || T('없음')}</dd>
          <dt className="muted">{T('자동 백업')}</dt><dd style={{ margin: 0 }}>{T('프로그램 종료 시, 최근 30개 보관')}</dd>
          <dt className="muted">{T('백업 폴더')}</dt><dd style={{ margin: 0, wordBreak: 'break-all' }}>{info?.backupDir}</dd>
        </dl>
        {admin && (
          <div className="row">
            <button className="btn" disabled={busy} onClick={async () => { if (await run(() => call('chooseBackupDir'))) reload(); }}>{T('백업 폴더 변경')}</button>
            <button className="btn primary" disabled={busy} onClick={async () => { const f = await run(() => call('backupNow')); if (f) { reload(); } }}>{T('지금 백업')}</button>
          </div>
        )}
      </section>
      {admin && (
        <section className="card card-pad side" aria-label={T('백업에서 복원')}>
          <h2 className="title">{T('백업에서 복원')}</h2>
          <p style={{ lineHeight: 1.6, color: 'var(--ink-2)' }}>{T('복원하면 지금 데이터가 백업 시점으로 바뀝니다. 복원 전에 현재 데이터를 자동으로 한 번 더 백업합니다.')}</p>
          <button className="btn danger" disabled={busy} onClick={restore}>{T('백업 파일 선택')}</button>
        </section>
      )}
    </div>
  );
}

// 누가 언제 무엇을 고쳤는지. 이 기록은 프로그램에서 고치거나 지울 수 없다
function Audit() {
  const [f, setF] = useState({ from: monthStart(), to: today(), q: '' });
  const [list] = useLoad('audits', [f]);
  const [run] = useAction();
  // 등록과 취소는 한쪽 값만 있다
  const text = (d) => (d.before && d.after ? `${T(d.field)}: ${T(d.before)} → ${T(d.after)}`
    : /등록|추가|취소/.test(d.act) ? `${T(d.field)}: ${T(d.before || d.after)}` : `${T(d.field)}: ${T(d.before || '없음')} → ${T(d.after || '없음')}`);
  const head = ['일시', '작업|기록', '대상', '내용', '사유', '담당'].map((h) => T(h));
  const exportCsv = () => run(() => call('saveCsv', T('변경 기록'), [head, ...(list || []).map((a) => [a.at, T(a.action), T(a.target), a.detail.map((d) => text({ ...d, act: a.action })).join(', '), a.reason, a.user_name])]));
  return (
    <section className="card" aria-label={T('변경 기록')}>
      <div className="card-head">
        <h2>{T('변경 기록')}</h2>
        <input className="filter" type="date" aria-label={T('시작일')} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <span aria-hidden="true">~</span>
        <input className="filter" type="date" aria-label={T('종료일')} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <input className="filter" type="search" aria-label={T('검색')} placeholder={T('대상, 내용, 담당으로 검색')} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={exportCsv}>{T('Excel로 내보내기')}</button>
      </div>
      <div className="scroll-x">
        <table className="grid" style={{ minWidth: 820 }}>
          <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{(list || []).map((a) => (
            <tr key={a.id}>
              <td className="nowrap muted">{a.at}</td><td className="nowrap">{T(a.action)}</td><td className="num">{T(a.target)}</td>
              <td style={{ lineHeight: 1.6 }}>{a.detail.map((d, i) => <div key={i}>{text({ ...d, act: a.action })}</div>)}</td><td>{a.reason}</td><td className="nowrap">{a.user_name}</td>
            </tr>
          ))}</tbody>
        </table>
        {list && list.length === 0 && <p className="empty">{T('이 기간에 변경한 기록이 없습니다.')}</p>}
      </div>
      <p className="card-foot">{T('수정, 취소, 정정, 폐기, 사용자와 장소 변경, 복원을 남깁니다. 한 번에 최근 1,000건까지 보이며, 프로그램에서 고치거나 지울 수 없습니다.')}</p>
    </section>
  );
}
