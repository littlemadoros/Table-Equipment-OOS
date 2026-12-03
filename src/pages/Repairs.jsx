/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useEffect, useState } from 'react';
import { call, fromLocal, nowLocal, today } from '../api.js';
import { Field, Modal, useAction, useLoad } from '../ui.jsx';
import { t as T } from '../i18n.js';

const COLS = [['접수', '#C26A1B'], ['진행', '#B7862E'], ['완료', '#2F6B4F']];
const won = (n) => T('{n}원', { n: Number(n || 0).toLocaleString('ko-KR') });

export default function Repairs({ params, refreshNav }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [all, reload] = useLoad('repairs', [{}]);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(null);
  useEffect(() => { if (params?.equipId) setCreating(true); }, [params]);

  const inMonth = (r) => (r.occurred_at || '').startsWith(month);
  const doneInMonth = (r) => (r.done_at || '').startsWith(month);
  const cards = (s) => (all || []).filter((r) => r.status === s && (s !== '완료' || doneInMonth(r)));
  const received = (all || []).filter(inMonth);
  const done = (all || []).filter((r) => r.status === '완료' && doneInMonth(r));
  const cost = done.reduce((n, r) => n + (r.cost || 0), 0);
  const refresh = () => { reload(); refreshNav(); };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{T('수리 관리')}</h1>
          <p>{T('접수하면 장비가 수리중이 되고 정비실로 옮겨집니다. 완료 처리하면 창고 보관으로 돌아갑니다. 수리는 봉인과 관계없이 진행합니다.')}</p>
        </div>
        <div className="row">
          <input className="filter" type="month" aria-label={T('조회 월')} value={month} onChange={(e) => setMonth(e.target.value)} />
          <button className="btn primary" onClick={() => setCreating(true)}>{T('수리 접수')}</button>
        </div>
      </div>
      <div className="row" style={{ gap: 20, color: 'var(--ink-2)' }}>
        <span>{T('이 달 접수')} <strong style={{ color: 'var(--ink)' }}>{T('{n}건', { n: received.length })}</strong></span>
        <span>{T('완료')} <strong style={{ color: 'var(--ink)' }}>{T('{n}건', { n: done.length })}</strong></span>
        <span>{T('수리 비용 합계')} <strong style={{ color: 'var(--ink)' }}>{won(cost)}</strong></span>
      </div>
      <div className="board">
        {COLS.map(([s, color]) => (
          <section key={s} className="col" aria-label={T(s)}>
            <div className="col-head"><span className="dot" style={{ background: color }} /><h2>{T(s)}</h2><span className="muted" style={{ marginLeft: 'auto' }}>{T('{n}건', { n: cards(s).length })}</span></div>
            {cards(s).map((r) => (
              <button key={r.id} className="rcard" onClick={() => setOpen(r)}>
                <span className="row" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>{r.asset_no} <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-2)' }}>{T(r.type_name)}</span></span>
                  <span className="muted" style={{ fontSize: 13 }}>{r.occurred_at.slice(5, 10)}</span>
                </span>
                <span style={{ lineHeight: 1.55 }}>{r.fault}</span>
                {r.result && <span style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--ink-2)' }}>{r.result}</span>}
                <span className="tags">
                  {r.from_name && <span>{T('{loc}에서 회수', { loc: T(r.from_name) })}</span>}
                  {r.vendor && <span>{r.vendor}</span>}
                  <span>{T('담당 {name}', { name: r.assignee_name || T('미배정') })}</span>
                  {s === '완료' && r.cost > 0 && <span>{won(r.cost)}</span>}
                </span>
              </button>
            ))}
            {cards(s).length === 0 && <p className="muted" style={{ padding: '8px 6px', fontSize: 13 }}>{s === '완료' ? T('이 달에 완료한 수리가 없습니다.') : T('없습니다.')}</p>}
          </section>
        ))}
      </div>
      {creating && <CreateRepair initial={params?.equipId} onClose={() => setCreating(false)} onDone={() => { setCreating(false); refresh(); }} />}
      {open && <RepairDetail r={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); refresh(); }} />}
    </>
  );
}

function CreateRepair({ initial, onClose, onDone }) {
  const [equip] = useLoad('equipment', [{}]);
  const [users] = useLoad('users');
  const [f, setF] = useState({ equipId: initial ? String(initial) : '', occurredAt: nowLocal(), fault: '', vendor: '', assigneeId: '' });
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const ok = await run(() => call('createRepair', { ...f, equipId: Number(f.equipId), occurredAt: fromLocal(f.occurredAt), assigneeId: f.assigneeId ? Number(f.assigneeId) : null }), T('수리를 접수했습니다.'));
    if (ok) onDone();
  };
  return (
    <Modal title={T('수리 접수')} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label={T('장비')}>
          <select value={f.equipId} onChange={(e) => setF({ ...f, equipId: e.target.value })} required>
            <option value="">{T('고르세요')}</option>
            {(equip || []).filter((e) => e.status !== '수리중').map((e) => <option key={e.id} value={e.id}>{e.asset_no} {T(e.type_name)} ({T(e.location_name)})</option>)}
          </select>
        </Field>
        <div className="grid2">
          <Field label={T('발생일시')}><input type="datetime-local" value={f.occurredAt} onChange={(e) => setF({ ...f, occurredAt: e.target.value })} required /></Field>
          <Field label={T('담당자')}>
            <select value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>
              <option value="">{T('미배정')}</option>{(users || []).filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}{u.dept ? ` (${u.dept})` : ''}</option>)}
            </select>
          </Field>
        </div>
        <Field label={T('장애 내용')}><textarea rows="3" value={f.fault} onChange={(e) => setF({ ...f, fault: e.target.value })} required /></Field>
        <Field label={T('수리 업체')} hint={T('자체 정비면 비워 두세요.')}><input value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
        <p className="hint">{T('접수하면 장비가 정비실로 이동되고 상태가 수리중으로 바뀝니다.')}</p>
        <button className="btn primary" disabled={busy}>{T('수리 접수')}</button>
      </form>
    </Modal>
  );
}

function RepairDetail({ r, onClose, onDone }) {
  const [users] = useLoad('users');
  const [f, setF] = useState({ fault: r.fault, result: r.result || '', vendor: r.vendor || '', cost: r.cost || 0, assigneeId: r.assignee_id ? String(r.assignee_id) : '', doneAt: nowLocal() });
  const [run, busy] = useAction();
  const closed = r.status === '완료';
  const payload = (extra = {}) => ({ id: r.id, ...f, cost: Number(f.cost) || 0, assigneeId: f.assigneeId ? Number(f.assigneeId) : null, ...extra });
  const save = async (status) => { if (await run(() => call('updateRepair', payload({ status })), status === '진행' ? T('진행으로 바꿨습니다.') : T('저장했습니다.'))) onDone(); };
  const complete = async () => { if (await run(() => call('completeRepair', payload({ doneAt: fromLocal(f.doneAt) })), T('수리를 완료했습니다. 장비는 창고로 돌아갑니다.'))) onDone(); };
  return (
    <Modal title={T('{no} 수리 ({status})', { no: r.asset_no, status: T(r.status) })} onClose={onClose}>
      <p className="muted">{T(r.type_name)}, {T('발생 {at}', { at: r.occurred_at })}{r.from_name ? `, ${T('{loc}에서 회수', { loc: T(r.from_name) })}` : ''}{closed ? `, ${T('완료 {at}', { at: r.done_at })}` : ''}</p>
      <fieldset disabled={closed} style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label={T('장애 내용')}><textarea rows="2" value={f.fault} onChange={(e) => setF({ ...f, fault: e.target.value })} /></Field>
        <Field label={T('조치 결과')}><textarea rows="3" value={f.result} onChange={(e) => setF({ ...f, result: e.target.value })} placeholder={T('완료하려면 조치 결과를 입력하세요')} /></Field>
        <div className="grid2">
          <Field label={T('담당자')}>
            <select value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>
              <option value="">{T('미배정')}</option>{(users || []).map((u) => <option key={u.id} value={u.id}>{u.name}{u.dept ? ` (${u.dept})` : ''}</option>)}
            </select>
          </Field>
          <Field label={T('수리 업체')}><input value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
          <Field label={T('비용 (원)')}><input type="number" min="0" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></Field>
          {!closed && <Field label={T('완료 일시')}><input type="datetime-local" value={f.doneAt} onChange={(e) => setF({ ...f, doneAt: e.target.value })} /></Field>}
        </div>
      </fieldset>
      {!closed && (
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => save()}>{T('저장')}</button>
          {r.status === '접수' && <button className="btn outline" disabled={busy} onClick={() => save('진행')}>{T('진행으로 변경')}</button>}
          <button className="btn primary" disabled={busy} onClick={complete} style={{ marginLeft: 'auto' }}>{T('완료 처리')}</button>
        </div>
      )}
    </Modal>
  );
}
