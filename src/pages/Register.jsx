/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useEffect, useMemo, useState } from 'react';
import { call, today, typeLabel, typeTree } from '../api.js';
import { Field, Icon, Modal, Pill, ReasonModal, Tabs, useAction, useLoad } from '../ui.jsx';
import { t as T } from '../i18n.js';

export default function Register({ user, refreshNav }) {
  const [tab, setTab] = useState('equip');
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{T('등록 관리')}</h1>
          <p>{tab === 'seal'
            ? T('봉인은 카지노감독기구가 발급하고 부착합니다. 해제는 감독기구 승인을 받은 뒤에만 기록할 수 있고, 새로 부착하면 재발급을 등록하세요.')
            : tab === 'types' ? T('장비 종류와 세부 종류를 정합니다. 여기서 정한 종류가 장비 등록 화면의 선택 목록이 됩니다.')
              : T('슈, 셔플러 같은 테이블 장비를 등록합니다. 봉인이 없는 장비는 노란 줄로 표시되며 테이블에 배치할 수 없습니다.')}</p>
        </div>
      </div>
      <Tabs label={T('등록 관리 화면')} value={tab} onChange={setTab} items={[['equip', '장비'], ['types', '장비 종류|tab'], ['seal', '봉인']]} />
      {tab === 'equip' && <EquipmentTab user={user} refreshNav={refreshNav} />}
      {tab === 'types' && <TypesTab user={user} />}
      {tab === 'seal' && <SealTab user={user} refreshNav={refreshNav} />}
    </>
  );
}

// ================= 장비 =================
const EMPTY = { id: null, type_id: '', maker: '', model: '', asset_no: '', serial: '', intro_date: today(), seal_no: '', seal_date: '', memo: '' };

function EquipmentTab({ user, refreshNav }) {
  const [f, setF] = useState({ q: '', typeId: '', maker: '', status: '', includeDisposed: false });
  const [list, reload] = useLoad('equipment', [f]);
  const [types] = useLoad('types');
  const tree = useMemo(() => typeTree(types || []), [types]);
  const [form, setForm] = useState(EMPTY);
  const [hist, setHist] = useState(null);
  const [disposing, setDisposing] = useState(false);
  const [run, busy] = useAction();
  const makers = useMemo(() => [...new Set((list || []).map((e) => e.maker).filter(Boolean))].sort(), [list]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // 종류를 고르면 관리번호 자동 채우기 (새 장비일 때만)
  const pickType = async (typeId) => {
    const next = { ...form, type_id: typeId ? Number(typeId) : '' };
    if (!form.id && typeId) next.asset_no = await call('nextAssetNo', Number(typeId)).catch(() => form.asset_no);
    setForm(next);
  };
  const edit = (e) => setForm({ ...EMPTY, ...e, seal_no: e.seal_no || '', seal_date: e.seal_date || '' });
  const save = async (ev) => {
    ev.preventDefault();
    const ok = await run(() => call('saveEquipment', form), form.id ? T('장비 정보를 저장했습니다.') : T('{no}를 등록했습니다.', { no: form.asset_no }));
    if (ok) { setForm(EMPTY); reload(); refreshNav(); }
  };
  const exportCsv = () => run(() => call('saveCsv', T('장비 목록'), [
    ['관리번호', '종류', '제조사', '모델명', '제조번호', '도입일자', '봉인번호', '봉인일자', '상태', '위치', '메모'].map((h) => T(h)),
    ...(list || []).map((e) => [e.asset_no, typeLabel(e), e.maker, e.model, e.serial, e.intro_date, e.seal_no, e.seal_date, T(e.status), T(e.location_name), e.memo])
  ]));

  return (
    <div className="split">
      <section className="card grow" aria-label={T('장비 목록')}>
        <div className="row" style={{ justifyContent: 'flex-end', padding: '12px 16px 0' }}><button className="btn sm" onClick={exportCsv}>{T('Excel로 내보내기')}</button></div>
        <div className="card-head">
          <label className="search"><Icon.search /><span className="sr">{T('검색')}</span>
            <input type="search" placeholder={T('관리번호, 제조번호, 봉인번호, 모델명으로 검색')} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
          <select className="filter" aria-label={T('장비 종류')} value={f.typeId} onChange={(e) => setF({ ...f, typeId: e.target.value })}>
            <option value="">{T('종류 전체')}</option>{tree.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <select className="filter" aria-label={T('제조사')} value={f.maker} onChange={(e) => setF({ ...f, maker: e.target.value })}>
            <option value="">{T('제조사 전체')}</option>{makers.map((m) => <option key={m}>{m}</option>)}
          </select>
          <select className="filter" aria-label={T('상태')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, includeDisposed: e.target.value === '폐기' })}>
            <option value="">{T('상태 전체')}</option>{['사용중', '보관', '수리중', '폐기'].map((s) => <option key={s} value={s}>{T(s)}</option>)}
          </select>
        </div>
        <div className="scroll-x">
          <table className="grid" style={{ minWidth: 1060 }}>
            <thead><tr>{['관리번호', '종류', '모델명', '봉인번호', '봉인일자', '상태', '위치', '제조사', '제조번호', '도입일자', '메모'].map((h) => <th key={h} scope="col">{T(h)}</th>)}</tr></thead>
            <tbody>
              {(list || []).map((e) => (
                <tr key={e.id} className={`click ${form.id === e.id ? 'sel' : ''} ${!e.seal_no && e.status !== '폐기' ? 'warn' : ''}`} onClick={() => edit(e)}>
                  <td className="num">{e.asset_no}</td><td className="nowrap">{typeLabel(e)}</td><td className="nowrap">{e.model}</td>
                  <td style={{ fontWeight: 600 }} className="nowrap">{e.seal_no || T('미봉인')}</td><td className="nowrap">{e.seal_date || '-'}</td>
                  <td><Pill value={e.status} /></td><td className="nowrap">{T(e.location_name)}</td>
                  <td className="nowrap">{e.maker}</td><td className="muted">{e.serial}</td><td className="nowrap muted">{e.intro_date}</td>
                  <td className="ellipsis muted" title={e.memo}>{e.memo}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && list.length === 0 && <p className="empty">{T('조건에 맞는 장비가 없습니다. 오른쪽에서 새 장비를 등록하세요.')}</p>}
        </div>
        <div className="card-foot">{list ? T('{n}대', { n: list.length }) : ''}</div>
      </section>

      <aside className="card side" aria-label={T('장비 등록')}>
        <form className="card-pad" onSubmit={save}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="title">{form.id ? T('{no} 수정', { no: form.asset_no }) : T('장비 등록')}</h2>
            {form.id && <button type="button" className="btn sm" onClick={() => setForm(EMPTY)}>{T('새로 등록')}</button>}
          </div>
          <div className="grid2">
            <Field label={T('장비 종류')}>
              <select value={form.type_id} onChange={(e) => pickType(e.target.value)} required>
                <option value="">{T('고르세요')}</option>{tree.filter((t) => t.active || t.id === form.type_id).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </Field>
            <Field label={T('관리번호')}><input value={form.asset_no} onChange={set('asset_no')} required /></Field>
            <Field label={T('제조사')}><input value={form.maker} onChange={set('maker')} /></Field>
            <Field label={T('모델명')}><input value={form.model} onChange={set('model')} /></Field>
            <Field label={T('제조번호')}><input value={form.serial} onChange={set('serial')} placeholder={T('장비 라벨의 S/N')} /></Field>
            <Field label={T('도입일자')}><input type="date" value={form.intro_date} onChange={set('intro_date')} /></Field>
            {!form.id && <p className="hint span2" style={{ marginTop: -4 }}>{T('관리번호는 장비 종류의 코드로 시작하는 다음 번호가 자동으로 들어갑니다. 고쳐 쓸 수 있습니다.')}</p>}
          </div>
          <fieldset className="box grid2">
            <legend>{T('봉인 (감독기구 부착 후 입력)')}</legend>
            <Field label={T('봉인번호')}><input value={form.seal_no} onChange={set('seal_no')} readOnly={!!form.id} /></Field>
            <Field label={T('봉인일자')}><input type="date" value={form.seal_date} onChange={set('seal_date')} readOnly={!!form.id} /></Field>
          </fieldset>
          <p className="hint" style={{ marginTop: -6 }}>{form.id ? T('봉인 정보는 봉인 탭에서 해제나 재발급으로 바꿉니다.') : T('봉인이 없는 장비는 테이블에 배치할 수 없습니다. 지금 비워 두면 봉인 탭에서 부착을 등록할 수 있습니다.')}</p>
          <Field label={T('메모')}><textarea rows="3" value={form.memo} onChange={set('memo')} placeholder={T('특이사항')} /></Field>
          {form.id && <p className="hint">{T('현재 위치 {loc}, 상태 {status}', { loc: T(form.location_name), status: T(form.status) })}</p>}
          <div className="btn-row">
            {form.id && <button type="button" className="btn" onClick={async () => setHist(await call('history', form.id))}>{T('이력 보기')}</button>}
            <button className="btn primary" style={{ flex: 2 }} disabled={busy || form.status === '폐기'}>{T('장비 저장')}</button>
          </div>
          {form.id && user.role === '관리자' && form.status !== '폐기' && <button type="button" className="btn danger" onClick={() => setDisposing(true)}>{T('폐기 처리')}</button>}
        </form>
      </aside>
      {disposing && (
        <ReasonModal title={T('{no} 폐기', { no: form.asset_no })} desc={T('폐기하면 되돌릴 수 없고, 이동하거나 수정할 수 없게 됩니다. 지난 기록은 그대로 남습니다.')} action={T('폐기 처리')} danger
          onSubmit={(reason) => call('disposeEquipment', form.id, reason)}
          onClose={(ok) => { setDisposing(false); if (ok) { setForm(EMPTY); reload(); refreshNav(); } }} />
      )}
      {hist && <HistoryModal h={hist} onClose={() => setHist(null)} />}
    </div>
  );
}

function HistoryModal({ h, onClose }) {
  const rows = [
    ...h.moves.map((m) => [m.moved_at, T('이동'), `${T(m.from_name || '-')} → ${T(m.to_name)} (${T(m.reason)})`]),
    ...h.repairs.map((r) => [r.occurred_at, T('수리'), `${r.fault} / ${T(r.status)}${r.result ? `, ${r.result}` : ''}`]),
    ...h.seals.map((s) => [s.event_date, T('봉인'), `${T(s.kind)} ${s.seal_no}`])
  ].sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <Modal title={T('{no} 이력', { no: h.equipment.asset_no })} onClose={onClose} wide>
      <p className="muted">{typeLabel(h.equipment)}, {h.equipment.maker} {h.equipment.model}, {T('도입')} {h.equipment.intro_date || '-'}</p>
      <table className="grid">
        <thead><tr><th>{T('일시')}</th><th>{T('구분')}</th><th>{T('내용')}</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td className="nowrap">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody>
      </table>
      {rows.length === 0 && <p className="empty">{T('아직 기록이 없습니다.')}</p>}
    </Modal>
  );
}

// ================= 장비 종류 =================
function TypesTab({ user }) {
  const [types, reload] = useLoad('types');
  const tree = useMemo(() => typeTree(types || []), [types]);
  const [form, setForm] = useState(null);
  const [run, busy] = useAction();
  const admin = user.role === '관리자';
  useEffect(() => { if (!form && tree.length) setForm(tree[0]); }, [tree, form]);
  const roots = tree.filter((t) => !t.parent_id);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const parentCode = form?.parent_id ? roots.find((r) => r.id === Number(form.parent_id))?.code : '';

  const save = async (ev) => {
    ev.preventDefault();
    const id = await run(() => call('saveType', { ...form, parent_id: form.parent_id ? Number(form.parent_id) : null, active: !!form.active }), T('종류를 저장했습니다.'));
    if (id) { reload(); setForm({ ...form, id }); }
  };
  const del = async () => { if (window.confirm(T('{name} 종류를 삭제할까요?', { name: T(form.name) })) && await run(() => call('deleteType', form.id), T('삭제했습니다.'))) { setForm(null); reload(); } };

  return (
    <div className="split">
      <section className="card side" aria-label={T('종류 목록')} style={{ padding: 8, flexBasis: 360 }}>
        <div className="row" style={{ justifyContent: 'space-between', padding: '10px 12px', borderBottom: '1px solid var(--line-2)', fontSize: 13 }}>
          <span className="muted">{T('종류')}</span><span className="muted">{T('등록 장비')}</span>
        </div>
        {tree.map((t) => (
          <button key={t.id} onClick={() => setForm(t)} aria-pressed={form?.id === t.id}
            style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', border: 0, borderRadius: 8, cursor: 'pointer', minHeight: 46,
              padding: `0 12px 0 ${t.depth ? 36 : 12}px`, background: form?.id === t.id ? 'var(--ok-bg)' : 'transparent', boxShadow: form?.id === t.id ? 'inset 0 0 0 1.5px var(--ok-strong)' : 'none', opacity: t.active ? 1 : 0.55 }}>
            <span style={{ fontWeight: t.depth ? 400 : 700, fontSize: 15 }}>{T(t.name)}</span>
            {t.code && <span style={{ fontSize: 12, fontWeight: 600, background: '#ECEFEB', padding: '2px 7px', borderRadius: 5 }}>{t.code}</span>}
            {!t.active && <span className="muted" style={{ fontSize: 12 }}>{T('사용 안 함')}</span>}
            <span style={{ marginLeft: 'auto' }}>{T('{n}대', { n: t.cnt })}</span>
          </button>
        ))}
        {admin && (
          <div className="row" style={{ padding: 8 }}>
            <button className="btn sm" onClick={() => setForm({ id: null, parent_id: '', name: '', code: '', sort: roots.length + 1, memo: '', active: true })}>{T('종류 추가')}</button>
            {form?.id && !form.parent_id && <button className="btn sm outline" onClick={() => setForm({ id: null, parent_id: form.id, name: '', code: '', sort: tree.filter((t) => t.parent_id === form.id).length + 1, memo: '', active: true })}>{T('{name}의 세부 종류 추가', { name: T(form.name) })}</button>}
          </div>
        )}
      </section>

      {form && (
        <form className="card card-pad grow" style={{ padding: 24 }} onSubmit={save}>
          <div>
            <div className="muted" style={{ fontSize: 13 }}>{form.parent_id ? T('세부 종류') : T('최상위 종류')}</div>
            <h2 style={{ fontSize: 24, marginTop: 2 }}>{form.id ? T(form.name) : T('새 종류')}</h2>
          </div>
          <fieldset disabled={!admin} style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="grid2" style={{ maxWidth: 640, gap: 14 }}>
              <Field label={T('상위 종류')}>
                <select value={form.parent_id || ''} onChange={set('parent_id')}>
                  <option value="">{T('없음 (최상위)')}</option>{roots.filter((r) => r.id !== form.id).map((r) => <option key={r.id} value={r.id}>{T(r.name)}</option>)}
                </select>
              </Field>
              <Field label={T('종류 이름')}><input value={form.name} onChange={set('name')} required /></Field>
              <Field label={T('관리번호 코드')}><input value={form.code} onChange={set('code')} placeholder={parentCode ? T('{code} (상위 코드 사용)', { code: parentCode }) : T('예: SU')} /></Field>
              <Field label={T('표시 순서')}><input type="number" value={form.sort} onChange={set('sort')} /></Field>
              <p className="hint span2" style={{ marginTop: -6 }}>{form.parent_id
                ? T('비워 두면 상위 종류의 코드({code})를 그대로 씁니다. 따로 정하면 관리번호가 그 코드로 시작합니다.', { code: parentCode || '-' })
                : T('이 종류로 등록하는 장비의 관리번호가 코드-001처럼 이 코드로 시작합니다.')}</p>
              <Field label={T('메모')} className="span2"><textarea rows="3" value={form.memo} onChange={set('memo')} placeholder={T('이 종류에 대한 설명')} /></Field>
              <label className="check span2"><input type="checkbox" checked={!!form.active} onChange={set('active')} />{T('사용 중 (해제하면 새 장비 등록 목록에서만 숨겨집니다)')}</label>
            </div>
          </fieldset>
          {admin ? (
            <div className="row" style={{ borderTop: '1px solid var(--line-2)', paddingTop: 16 }}>
              <button className="btn primary" disabled={busy}>{T('종류 저장')}</button>
              {form.id && <button type="button" className="btn" disabled={form.cnt > 0} onClick={del}>{T('삭제')}</button>}
              {form.id && form.cnt > 0 && <span className="hint">{T('등록된 장비 {n}대가 있어 삭제할 수 없습니다. 대신 사용 중을 해제하세요.', { n: form.cnt })}</span>}
            </div>
          ) : <p className="hint">{T('종류는 관리자만 바꿀 수 있습니다.')}</p>}
        </form>
      )}
    </div>
  );
}

// ================= 봉인 =================
function SealTab({ user, refreshNav }) {
  const [kind, setKind] = useState('');
  const [events, reloadEvents] = useLoad('sealEvents', [{ kind }]);
  const [releases, reloadReleases] = useLoad('sealEvents', [{ kind: '해제' }]);
  const [dups, reloadDups] = useLoad('sealDuplicates');
  const [equip, reloadEquip] = useLoad('equipment', [{}]);
  const [fix, setFix] = useState(null); // 정정 중인 부착 기록
  const [mode, setMode] = useState('attach');
  const [run, busy] = useAction();
  const admin = user.role === '관리자';
  const unsealed = (equip || []).filter((e) => !e.seal_no);
  const sealed = (equip || []).filter((e) => e.seal_no);
  const [a, setA] = useState({ equipId: '', sealNo: '', eventDate: today(), memo: '' });
  const [r, setR] = useState({ equipId: '', approvedDate: today(), eventDate: today(), reason: '', approved: false });
  const lastSeal = (id) => (releases || []).find((s) => s.equip_id === Number(id));
  const reload = () => { reloadEvents(); reloadReleases(); reloadDups(); reloadEquip(); refreshNav(); };

  const attach = async (ev) => {
    ev.preventDefault();
    if (await run(() => call('attachSeal', { ...a, equipId: Number(a.equipId) }), T('봉인 부착을 등록했습니다.'))) { setA({ ...a, equipId: '', sealNo: '', memo: '' }); reload(); }
  };
  const release = async (ev) => {
    ev.preventDefault();
    if (await run(() => call('releaseSeal', { ...r, equipId: Number(r.equipId) }), T('봉인 해제를 등록했습니다.'))) { setR({ ...r, equipId: '', reason: '', approved: false }); reload(); }
  };
  const selR = sealed.find((e) => e.id === Number(r.equipId));

  return (
    <>
      {unsealed.length > 0 && (
        <section className="alert" aria-label={T('봉인 없는 장비')}>
          <div style={{ flex: '1 1 260px' }}>
            <h2>{T('봉인 없는 장비 {n}대', { n: unsealed.length })}</h2>
            <p style={{ fontSize: 13, marginTop: 2 }}>{T('재발급이 등록될 때까지 테이블에 배치할 수 없습니다.')}</p>
          </div>
          <div className="row">
            {unsealed.map((e) => (
              <button key={e.id} className="chip" style={{ background: '#fff', borderColor: 'var(--alert-line)', cursor: 'pointer' }}
                onClick={() => { setMode('attach'); setA({ ...a, equipId: String(e.id) }); }}>
                <strong>{e.asset_no}</strong> {T(e.type_name)}
              </button>
            ))}
          </div>
        </section>
      )}
      {dups?.length > 0 && (
        <section className="alert" aria-label={T('겹치는 봉인번호')}>
          <div style={{ flex: '1 1 260px' }}>
            <h2>{T('겹치는 봉인번호 {n}건', { n: dups.length })}</h2>
            <p style={{ fontSize: 13, marginTop: 2 }}>{T('실제 봉인을 확인한 뒤, 잘못 입력한 쪽을 아래 봉인 이력에서 정정하세요.')}</p>
          </div>
          <div className="row">{dups.map((d) => <span key={d.seal_no} className="chip" style={{ background: '#fff', borderColor: 'var(--alert-line)' }}><strong>{d.seal_no}</strong> {d.assets}</span>)}</div>
        </section>
      )}
      <div className="split">
        <section className="card grow" aria-label={T('봉인 이력')}>
          <div className="card-head">
            <h2>{T('봉인 이력')}</h2>
            <select className="filter" aria-label={T('구분')} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">{T('구분 전체')}</option>{['최초 부착', '해제', '재발급 부착'].map((k) => <option key={k} value={k}>{T(k)}</option>)}
            </select>
          </div>
          <div className="scroll-x">
            <table className="grid" style={{ minWidth: 640 }}>
              <thead><tr><th>{T('일자')}</th><th>{T('관리번호')}</th><th>{T('종류')}</th><th>{T('구분')}</th><th>{T('봉인번호')}</th><th>{T('사유, 메모')}</th><th>{T('등록자')}</th>{admin && <th><span className="sr">{T('작업')}</span></th>}</tr></thead>
              <tbody>{(events || []).map((s) => (
                <tr key={s.id}>
                  <td className="nowrap muted">{s.event_date}</td><td className="num">{s.asset_no}</td><td>{T(s.type_name)}</td>
                  <td><Pill value={s.kind} /></td><td style={{ fontWeight: 600 }}>{s.seal_no}</td>
                  <td className="ellipsis muted" title={s.reason || s.memo}>{s.kind === '해제' && s.approved_date ? T('승인 {date} ', { date: s.approved_date }) : ''}{s.reason || s.memo}</td>
                  <td className="nowrap">{s.user_name}</td>
                  {admin && <td style={{ textAlign: 'right' }}>{s.kind !== '해제' && <button className="btn sm" onClick={() => setFix({ ...s, no: s.seal_no, date: s.event_date })}>{T('정정')}</button>}</td>}
                </tr>
              ))}</tbody>
            </table>
            {events && events.length === 0 && <p className="empty">{T('봉인 기록이 없습니다.')}</p>}
          </div>
        </section>

        <aside className="card card-pad side" aria-label={T('봉인 등록')}>
          {admin ? <div className="seg" role="tablist" aria-label={T('등록 종류')}>
            <button role="tab" aria-selected={mode === 'release'} onClick={() => setMode('release')}>{T('해제 승인 등록')}</button>
            <button role="tab" aria-selected={mode === 'attach'} onClick={() => setMode('attach')}>{T('부착, 재발급 등록')}</button>
          </div> : <><h2 className="title">{T('부착, 재발급 등록')}</h2><p className="hint">{T('봉인 해제는 관리자만 등록할 수 있습니다.')}</p></>}
          {mode === 'attach' ? (
            <form onSubmit={attach} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label={T('장비 (봉인 없는 장비만)')}>
                <select value={a.equipId} onChange={(e) => setA({ ...a, equipId: e.target.value })} required>
                  <option value="">{T('고르세요')}</option>{unsealed.map((e) => <option key={e.id} value={e.id}>{e.asset_no} {T(e.type_name)} ({T(e.location_name)})</option>)}
                </select>
              </Field>
              {a.equipId && <Field label={T('이전 봉인번호')}><input readOnly value={lastSeal(a.equipId) ? T('{no} ({date} 해제)', { no: lastSeal(a.equipId).seal_no, date: lastSeal(a.equipId).event_date }) : T('없음 (최초 부착)')} /></Field>}
              <div className="grid2">
                <Field label={T('새 봉인번호')}><input value={a.sealNo} onChange={(e) => setA({ ...a, sealNo: e.target.value })} placeholder={T('부착된 봉인의 번호')} required /></Field>
                <Field label={T('부착일자')}><input type="date" value={a.eventDate} onChange={(e) => setA({ ...a, eventDate: e.target.value })} required /></Field>
              </div>
              <Field label={T('메모')}><textarea rows="2" value={a.memo} onChange={(e) => setA({ ...a, memo: e.target.value })} placeholder={T('특이사항')} /></Field>
              <button className="btn primary" disabled={busy}>{T('부착 등록')}</button>
              <p className="hint">{T('등록하면 장비의 봉인번호와 봉인일자가 바뀌고, 테이블에 배치할 수 있게 됩니다.')}</p>
            </form>
          ) : (
            <form onSubmit={release} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label={T('장비 (봉인된 장비만)')} hint={T('테이블에 설치된 장비는 먼저 창고나 정비실로 옮겨야 해제할 수 있습니다.')}>
                <select value={r.equipId} onChange={(e) => setR({ ...r, equipId: e.target.value })} required>
                  <option value="">{T('고르세요')}</option>{sealed.map((e) => <option key={e.id} value={e.id}>{e.asset_no} {T(e.type_name)} ({T(e.location_name)})</option>)}
                </select>
              </Field>
              <Field label={T('해제할 봉인번호')}><input readOnly value={selR ? selR.seal_no : ''} /></Field>
              <div className="grid2">
                <Field label={T('승인일자')}><input type="date" value={r.approvedDate} onChange={(e) => setR({ ...r, approvedDate: e.target.value })} /></Field>
                <Field label={T('해제일자')}><input type="date" value={r.eventDate} onChange={(e) => setR({ ...r, eventDate: e.target.value })} required /></Field>
              </div>
              <Field label={T('해제 사유')}><textarea rows="2" value={r.reason} onChange={(e) => setR({ ...r, reason: e.target.value })} /></Field>
              <label className="check"><input type="checkbox" checked={r.approved} onChange={(e) => setR({ ...r, approved: e.target.checked })} />{T('카지노감독기구의 해제 승인을 받았습니다')}</label>
              <button className="btn primary" disabled={busy || !r.approved}>{T('해제 승인 등록')}</button>
              <p className="hint">{T('등록하면 장비가 봉인 없음 상태가 되어 테이블 배치가 막힙니다.')}</p>
            </form>
          )}
        </aside>
      </div>
      {fix && (
        <ReasonModal title={T('{no} 봉인 정정', { no: fix.asset_no })} action={T('정정')}
          desc={T('번호나 일자를 잘못 입력했을 때만 쓰세요. 봉인이 실제로 바뀌었다면 해제와 재발급을 등록해야 합니다.')}
          onSubmit={(reason) => call('correctSeal', { eventId: fix.id, sealNo: fix.no, eventDate: fix.date }, reason)}
          onClose={(ok) => { setFix(null); if (ok) reload(); }}>
          <div className="grid2">
            <Field label={T('봉인번호')}><input value={fix.no} onChange={(e) => setFix({ ...fix, no: e.target.value })} required /></Field>
            <Field label={T('부착일자')}><input type="date" value={fix.date} onChange={(e) => setFix({ ...fix, date: e.target.value })} required /></Field>
          </div>
        </ReasonModal>
      )}
    </>
  );
}
