/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useEffect, useMemo, useState } from 'react';
import { call, fromLocal, monthStart, nowLocal, today, typeTree } from '../api.js';
import { Field, Icon, locChip, useAction, useLoad } from '../ui.jsx';

export const REASONS = ['설치', '교체', '수리 입고', '수리 복귀', '보관', '기타'];

export default function Moves({ params, refreshNav }) {
  const [f, setF] = useState({ from: monthStart(), to: today(), reason: '', typeId: '' });
  const [list, reload] = useLoad('moves', [f]);
  const [equip, reloadEquip] = useLoad('equipment', [{}]);
  const [locs] = useLoad('locations');
  const [types] = useLoad('types');
  const tree = useMemo(() => typeTree(types || []), [types]);
  const [m, setM] = useState({ equipId: '', toLoc: '', movedAt: nowLocal(), reason: '', note: '', bumpExisting: true });
  const [run, busy] = useAction();

  useEffect(() => {
    if (params?.equipId) setM((x) => ({ ...x, equipId: String(params.equipId) }));
    if (params?.toLoc) setM((x) => ({ ...x, toLoc: String(params.toLoc), reason: '설치' }));
  }, [params]);

  const e = (equip || []).find((x) => x.id === Number(m.equipId));
  const to = (locs || []).find((l) => l.id === Number(m.toLoc));
  const occupants = to?.kind === 'table' ? (equip || []).filter((x) => x.location_id === to.id && x.id !== e?.id) : [];
  const blockTable = e && (!e.seal_no || e.status === '수리중');

  const submit = async (ev) => {
    ev.preventDefault();
    const ok = await run(() => call('move', { ...m, equipId: Number(m.equipId), toLoc: Number(m.toLoc), movedAt: fromLocal(m.movedAt) }), '이동을 등록했습니다.');
    if (ok) { setM({ ...m, equipId: '', toLoc: '', note: '', movedAt: nowLocal() }); reload(); reloadEquip(); refreshNav(); }
  };
  const exportCsv = () => run(() => call('saveCsv', '이동 이력', [
    ['일시', '관리번호', '종류', '모델명', '출발지', '도착지', '사유', '비고', '담당'],
    ...(list || []).map((x) => [x.moved_at, x.asset_no, x.type_name, x.model, x.from_name, x.to_name, x.reason, x.note, x.user_name])
  ]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>이동 관리</h1>
          <p>슈와 셔플러를 테이블, 창고, 정비실 사이에서 옮긴 기록입니다. 이동을 등록하면 장비의 현재 위치와 배치도가 함께 바뀝니다.</p>
        </div>
        <button className="btn" onClick={exportCsv}>Excel로 내보내기</button>
      </div>
      <div className="split">
        <section className="card grow" aria-label="이동 이력">
          <div className="card-head">
            <h2>이동 이력</h2>
            <input className="filter" type="date" aria-label="시작일" value={f.from} onChange={(x) => setF({ ...f, from: x.target.value })} />
            <span aria-hidden="true">~</span>
            <input className="filter" type="date" aria-label="종료일" value={f.to} onChange={(x) => setF({ ...f, to: x.target.value })} />
            <select className="filter" aria-label="장비 종류" value={f.typeId} onChange={(x) => setF({ ...f, typeId: x.target.value })}>
              <option value="">종류 전체</option>{tree.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <select className="filter" aria-label="이동 사유" value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })}>
              <option value="">사유 전체</option>{REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div className="scroll-x">
            <table className="grid" style={{ minWidth: 780 }}>
              <thead><tr><th>일시</th><th>관리번호</th><th>종류</th><th>출발지에서 도착지로</th><th>사유</th><th>비고</th><th>담당</th></tr></thead>
              <tbody>{(list || []).map((x) => (
                <tr key={x.id}>
                  <td className="nowrap muted">{x.moved_at}</td><td className="num">{x.asset_no}</td><td className="nowrap">{x.type_name}</td>
                  <td><span className="row"><span className="chip">{x.from_name || '신규'}</span><Icon.arrow /><span className={`chip ${locChip(x.to_kind)}`}>{x.to_name}</span></span></td>
                  <td>{x.reason}</td><td className="ellipsis muted" title={x.note}>{x.note}</td><td>{x.user_name}</td>
                </tr>
              ))}</tbody>
            </table>
            {list && list.length === 0 && <p className="empty">이 기간에 이동한 기록이 없습니다.</p>}
          </div>
        </section>

        <form className="card card-pad side" aria-label="이동 등록" onSubmit={submit}>
          <h2 className="title">이동 등록</h2>
          <Field label="장비">
            <select value={m.equipId} onChange={(x) => setM({ ...m, equipId: x.target.value })} required>
              <option value="">고르세요</option>
              {(equip || []).map((x) => <option key={x.id} value={x.id}>{x.asset_no} {x.type_name} {x.model ? `(${x.model})` : ''}</option>)}
            </select>
          </Field>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <Field label="출발지" className="grow" ><input readOnly value={e ? e.location_name || '-' : ''} /></Field>
            <span style={{ paddingBottom: 12, color: 'var(--muted)' }}><Icon.arrow /></span>
            <Field label="도착지" className="grow">
              <select value={m.toLoc} onChange={(x) => setM({ ...m, toLoc: x.target.value })} required>
                <option value="">고르세요</option>
                {(locs || []).filter((l) => l.active && l.id !== e?.location_id).map((l) => (
                  <option key={l.id} value={l.id} disabled={l.kind === 'table' && blockTable}>{l.name}{l.kind === 'table' && blockTable ? ' (배치 불가)' : ''}</option>
                ))}
              </select>
            </Field>
          </div>
          <p className="hint" style={{ marginTop: -6 }}>
            {e && !e.seal_no ? `${e.asset_no}는 봉인이 없어 테이블을 도착지로 고를 수 없습니다.`
              : e && e.status === '수리중' ? `${e.asset_no}는 수리 중이라 테이블을 도착지로 고를 수 없습니다.`
                : '출발지는 장비의 현재 위치로 자동 입력됩니다. 봉인이 없는 장비는 테이블을 도착지로 고를 수 없습니다.'}
          </p>
          <div className="grid2">
            <Field label="이동 일시"><input type="datetime-local" value={m.movedAt} onChange={(x) => setM({ ...m, movedAt: x.target.value })} /></Field>
            <Field label="사유">
              <select value={m.reason} onChange={(x) => setM({ ...m, reason: x.target.value })} required>
                <option value="">고르세요</option>{REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
          </div>
          <Field label="비고"><textarea rows="3" value={m.note} onChange={(x) => setM({ ...m, note: x.target.value })} placeholder="이동 경위나 교체 사유를 적어 두세요" /></Field>
          {occupants.length > 0 && (
            <label className="check"><input type="checkbox" checked={m.bumpExisting} onChange={(x) => setM({ ...m, bumpExisting: x.target.checked })} />
              도착 테이블의 기존 장비({occupants.map((o) => o.asset_no).join(', ')})를 창고로 함께 이동</label>
          )}
          <button className="btn primary" style={{ minHeight: 48 }} disabled={busy}>이동 등록</button>
        </form>
      </div>
    </>
  );
}
