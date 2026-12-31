/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useEffect, useMemo, useState } from 'react';
import { call, fromLocal, monthStart, nowLocal, today, typeTree } from '../api.js';
import { Field, Icon, ReasonModal, locChip, useAction, useLoad } from '../ui.jsx';
import { t as T } from '../i18n.js';

export const REASONS = ['설치', '교체', '수리 입고', '수리 복귀', '보관', '기타'];

export default function Moves({ user, params, refreshNav }) {
  const [f, setF] = useState({ from: monthStart(), to: today(), reason: '', typeId: '', includeCanceled: false });
  const [cancel, setCancel] = useState(null);
  const admin = user.role === '관리자';
  const [list, reload] = useLoad('moves', [f]);
  const [equip, reloadEquip] = useLoad('equipment', [{}]);
  const [locs] = useLoad('locations');
  const [types] = useLoad('types');
  const tree = useMemo(() => typeTree(types || []), [types]);
  const [m, setM] = useState({ equipId: '', toLoc: '', movedAt: nowLocal(), reason: '', note: '', bump: {} });
  const [run, busy] = useAction();

  useEffect(() => {
    if (params?.equipId) setM((x) => ({ ...x, equipId: String(params.equipId) }));
    if (params?.toLoc) setM((x) => ({ ...x, toLoc: String(params.toLoc), reason: '설치' }));
  }, [params]);

  const e = (equip || []).find((x) => x.id === Number(m.equipId));
  const to = (locs || []).find((l) => l.id === Number(m.toLoc));
  const occupants = to?.kind === 'table' ? (equip || []).filter((x) => x.location_id === to.id && x.id !== e?.id) : [];
  // 같은 최상위 종류(슈는 슈, 셔플러는 셔플러)면 교체로 보고, 다른 종류면 함께 두는 것으로 본다
  const root = (x) => { const t = (types || []).find((y) => y.id === x?.type_id); return t?.parent_id || t?.id; };
  const bumped = (o) => m.bump[o.id] ?? (!!e && root(o) === root(e));
  const blockTable = e && (!e.seal_no || e.status === '수리중');

  const submit = async (ev) => {
    ev.preventDefault();
    const ok = await run(() => call('move', { equipId: Number(m.equipId), toLoc: Number(m.toLoc), movedAt: fromLocal(m.movedAt), reason: m.reason, note: m.note, bumpIds: occupants.filter(bumped).map((o) => o.id) }), T('이동을 등록했습니다.'));
    if (ok) { setM({ ...m, equipId: '', toLoc: '', note: '', bump: {}, movedAt: nowLocal() }); reload(); reloadEquip(); refreshNav(); }
  };
  const exportCsv = () => run(() => call('saveCsv', T('이동 이력'), [
    ['일시', '관리번호', '종류', '모델명', '출발지', '도착지', '사유', '비고', '담당'].map((h) => T(h)),
    ...(list || []).map((x) => [x.moved_at, x.asset_no, T(x.type_name), x.model, T(x.from_name), T(x.to_name), T(x.reason), x.canceled_at ? `[${T('취소|기록')}: ${x.cancel_reason}] ${x.note}` : x.note, x.user_name])
  ]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{T('이동 관리')}</h1>
          <p>{T('슈와 셔플러를 테이블, 창고, 정비실 사이에서 옮긴 기록입니다. 이동을 등록하면 장비의 현재 위치와 배치도가 함께 바뀝니다.')}</p>
        </div>
        <button className="btn" onClick={exportCsv}>{T('Excel로 내보내기')}</button>
      </div>
      <div className="split">
        <section className="card grow" aria-label={T('이동 이력')}>
          <div className="card-head">
            <h2>{T('이동 이력')}</h2>
            <input className="filter" type="date" aria-label={T('시작일')} value={f.from} onChange={(x) => setF({ ...f, from: x.target.value })} />
            <span aria-hidden="true">~</span>
            <input className="filter" type="date" aria-label={T('종료일')} value={f.to} onChange={(x) => setF({ ...f, to: x.target.value })} />
            <select className="filter" aria-label={T('장비 종류')} value={f.typeId} onChange={(x) => setF({ ...f, typeId: x.target.value })}>
              <option value="">{T('종류 전체')}</option>{tree.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <select className="filter" aria-label={T('이동 사유')} value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })}>
              <option value="">{T('사유 전체')}</option>{REASONS.map((r) => <option key={r} value={r}>{T(r)}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={f.includeCanceled} onChange={(x) => setF({ ...f, includeCanceled: x.target.checked })} />{T('취소한 기록도 보기')}</label>
          </div>
          <div className="scroll-x">
            <table className="grid" style={{ minWidth: 780 }}>
              <thead><tr><th>{T('일시')}</th><th>{T('관리번호')}</th><th>{T('종류')}</th><th>{T('출발지에서 도착지로')}</th><th>{T('사유')}</th><th>{T('비고')}</th><th>{T('담당')}</th>{admin && <th><span className="sr">{T('작업')}</span></th>}</tr></thead>
              <tbody>{(list || []).map((x) => (
                <tr key={x.id} style={x.canceled_at ? { opacity: 0.6 } : undefined}>
                  <td className="nowrap muted">{x.moved_at}</td><td className="num">{x.asset_no}</td><td className="nowrap">{T(x.type_name)}</td>
                  <td><span className="row" style={{ flexWrap: 'nowrap', whiteSpace: 'nowrap' }}><span className="chip">{T(x.from_name || '신규')}</span><Icon.arrow /><span className={`chip ${locChip(x.to_kind)}`}>{T(x.to_name)}</span></span></td>
                  <td className="nowrap">{T(x.reason)}</td>
                  {x.canceled_at
                    ? <td title={x.cancel_reason}><span className="pill 취소">{T('취소|기록')}</span> <span className="muted">{x.cancel_reason}</span></td>
                    : <td className="ellipsis muted" title={x.note}>{x.note}</td>}
                  <td className="nowrap">{x.user_name}</td>
                  {admin && <td style={{ textAlign: 'right' }}>{x.cancelable ? <button className="btn sm" onClick={() => setCancel(x)}>{T('취소')}</button> : null}</td>}
                </tr>
              ))}</tbody>
            </table>
            {list && list.length === 0 && <p className="empty">{T('이 기간에 이동한 기록이 없습니다.')}</p>}
          </div>
        </section>

        <form className="card card-pad side" aria-label={T('이동 등록')} onSubmit={submit}>
          <h2 className="title">{T('이동 등록')}</h2>
          <Field label={T('장비')}>
            <select value={m.equipId} onChange={(x) => setM({ ...m, equipId: x.target.value, bump: {} })} required>
              <option value="">{T('고르세요')}</option>
              {(equip || []).map((x) => <option key={x.id} value={x.id}>{x.asset_no} {T(x.type_name)} {x.model ? `(${x.model})` : ''}</option>)}
            </select>
          </Field>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <Field label={T('출발지')} className="grow" ><input readOnly value={e ? T(e.location_name || '-') : ''} /></Field>
            <span style={{ paddingBottom: 12, color: 'var(--muted)' }}><Icon.arrow /></span>
            <Field label={T('도착지')} className="grow">
              <select value={m.toLoc} onChange={(x) => setM({ ...m, toLoc: x.target.value, bump: {} })} required>
                <option value="">{T('고르세요')}</option>
                {(locs || []).filter((l) => l.active && l.id !== e?.location_id).map((l) => (
                  <option key={l.id} value={l.id} disabled={l.kind === 'table' && blockTable}>{T(l.name)}{l.kind === 'table' && blockTable ? T(' (배치 불가)') : ''}</option>
                ))}
              </select>
            </Field>
          </div>
          <p className="hint" style={{ marginTop: -6 }}>
            {e && !e.seal_no ? T('{no}는 봉인이 없어 테이블을 도착지로 고를 수 없습니다.', { no: e.asset_no })
              : e && e.status === '수리중' ? T('{no}는 수리 중이라 테이블을 도착지로 고를 수 없습니다.', { no: e.asset_no })
                : T('출발지는 장비의 현재 위치로 자동 입력됩니다. 봉인이 없는 장비는 테이블을 도착지로 고를 수 없습니다.')}
          </p>
          <div className="grid2">
            <Field label={T('이동 일시')}><input type="datetime-local" value={m.movedAt} onChange={(x) => setM({ ...m, movedAt: x.target.value })} /></Field>
            <Field label={T('사유')}>
              <select value={m.reason} onChange={(x) => setM({ ...m, reason: x.target.value })} required>
                <option value="">{T('고르세요')}</option>{REASONS.map((r) => <option key={r} value={r}>{T(r)}</option>)}
              </select>
            </Field>
          </div>
          <Field label={T('비고')}><textarea rows="3" value={m.note} onChange={(x) => setM({ ...m, note: x.target.value })} placeholder={T('이동 경위나 교체 사유를 적어 두세요')} /></Field>
          {e && occupants.length > 0 && (
            <fieldset className="card-pad" style={{ border: '1px solid var(--line)', borderRadius: 8, margin: 0, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <legend style={{ fontWeight: 600, fontSize: 13, padding: '0 4px' }}>{T('{loc}에 있는 장비', { loc: T(to.name) })}</legend>
              {occupants.map((o) => (
                <label key={o.id} className="check"><input type="checkbox" checked={bumped(o)} onChange={(x) => setM({ ...m, bump: { ...m.bump, [o.id]: x.target.checked } })} />
                  {T('{no} {type} 창고로 회수', { no: o.asset_no, type: T(o.type_name) })}</label>
              ))}
              <p className="hint">{T('같은 종류는 교체로 보고 미리 체크합니다. 체크하지 않은 장비는 테이블에 함께 둡니다.')}</p>
            </fieldset>
          )}
          <button className="btn primary" style={{ minHeight: 48 }} disabled={busy}>{T('이동 등록')}</button>
        </form>
      </div>
      {cancel && (
        <ReasonModal title={T('{no} 이동 취소', { no: cancel.asset_no })} action={T('이동 취소')} danger
          desc={`${cancel.moved_at} ${T(cancel.from_name || '신규')} → ${T(cancel.to_name)}. ${T('장비가 이전 장소로 돌아갑니다. 교체로 함께 옮긴 장비도 같이 되돌립니다. 이 기록은 리포트에서 빠지고 취소 표시로 남습니다.')}`}
          onSubmit={(reason) => call('cancelMove', cancel.id, reason)}
          onClose={(ok) => { setCancel(null); if (ok) { reload(); reloadEquip(); refreshNav(); } }} />
      )}
    </>
  );
}
