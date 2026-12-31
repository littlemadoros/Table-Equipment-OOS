/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useMemo, useState } from 'react';
import { call, monthStart, today, typeLabel, typeTree } from '../api.js';
import { useAction, useLoad } from '../ui.jsx';
import { t as T } from '../i18n.js';

const LIST = [
  ['status', '장비 현황', '종류별, 상태별 장비 대수와 사용률'],
  ['seal', '봉인 현황', '장비별 봉인번호와 봉인일자, 미봉인 장비'],
  ['move', '이동 이력', '게임기구 변동 내역 양식으로 출력'],
  ['repair', '수리 이력', '카드셔플기 및 전자슈 장애일지 양식으로 출력'],
  ['card', '장비 이력 카드', '장비 한 대의 도입, 이동, 수리, 봉인 전체 기록'],
  ['disposed', '폐기 장비', '폐기 처리한 장비와 폐기 사유']
];
const TITLE = { status: '슈, 셔플러 현황', seal: '봉인 현황', move: '게임기구 변동 내역', repair: '카드셔플기 및 전자슈 장애일지', card: '장비 이력 카드', disposed: '폐기 장비 목록' };

export default function Reports({ user }) {
  const [kind, setKind] = useState('move');
  const [period, setPeriod] = useState({ from: monthStart(), to: today(), typeId: '' });
  const [cardId, setCardId] = useState('');
  const [types] = useLoad('types');
  const tree = useMemo(() => typeTree(types || []), [types]);
  const [run] = useAction();
  const [csv, setCsv] = useState(null); // 현재 리포트의 표 데이터

  const usesPeriod = kind === 'move' || kind === 'repair';
  const title = T(TITLE[kind]);
  const printed = T('출력일 {date} 출력자 {name}', { date: today(), name: user.name });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{T('리포트')}</h1>
          <p>{T('리포트를 고르고 조건을 정하면 미리보기가 나옵니다. 그대로 인쇄하거나 PDF, Excel로 저장할 수 있습니다.')}</p>
        </div>
        <div className="row">
          <button className="btn" disabled={!csv} onClick={() => run(() => call('saveCsv', title, csv))}>{T('Excel로 저장')}</button>
          <button className="btn" onClick={() => run(() => call('print'))}>{T('인쇄')}</button>
          <button className="btn primary" onClick={() => run(() => call('savePdf', title))}>{T('PDF로 저장')}</button>
        </div>
      </div>
      <div className="split">
        <nav className="report-list side" aria-label={T('리포트 종류')} style={{ flexBasis: 240 }}>
          {LIST.map(([k, n, d]) => (
            <button key={k} className="report-item" aria-pressed={kind === k} onClick={() => { setKind(k); setCsv(null); }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{T(n)}</span><small>{T(d)}</small>
            </button>
          ))}
        </nav>
        <section className="card grow print-area" aria-label={T('미리보기')} style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {(usesPeriod || kind === 'card' || kind === 'status' || kind === 'seal') && (
            <div className="row no-print" style={{ paddingBottom: 16, borderBottom: '1px solid var(--line-2)' }}>
              {usesPeriod && <>
                <label className="row" style={{ fontWeight: 600 }}>{T('기간')}<input className="filter" type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} aria-label={T('시작일')} /></label>
                <span aria-hidden="true">~</span>
                <input className="filter" type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} aria-label={T('종료일')} />
              </>}
              {kind !== 'card' && (
                <select className="filter" aria-label={T('장비 종류')} value={period.typeId} onChange={(e) => setPeriod({ ...period, typeId: e.target.value })}>
                  <option value="">{T('종류 전체')}</option>{tree.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              )}
              {kind === 'card' && <CardPicker value={cardId} onChange={setCardId} />}
            </div>
          )}
          {kind === 'move' && <MoveDoc f={period} printed={printed} setCsv={setCsv} />}
          {kind === 'repair' && <RepairDoc f={period} printed={printed} setCsv={setCsv} />}
          {kind === 'status' && <StatusDoc f={period} printed={printed} setCsv={setCsv} />}
          {kind === 'seal' && <SealDoc f={period} printed={printed} setCsv={setCsv} />}
          {kind === 'card' && <CardDoc id={cardId} printed={printed} setCsv={setCsv} />}
          {kind === 'disposed' && <DisposedDoc printed={printed} setCsv={setCsv} />}
        </section>
      </div>
    </>
  );
}

const Doc = ({ title, sub, count, printed, children }) => (
  <div className="doc">
    <div className="doc-title"><h2>{title}</h2>{sub && <p className="muted">{sub}</p>}</div>
    <div className="doc-meta"><span>{count != null ? T('총 {n}건', { n: count }) : ''}</span><span>{printed}</span></div>
    <div className="scroll-x">{children}</div>
  </div>
);
const useCsv = (setCsv, head, rows) => { React.useEffect(() => { if (rows) setCsv([head, ...rows]); }, [JSON.stringify(rows)]); }; // eslint-disable-line

function MoveDoc({ f, printed, setCsv }) {
  const [list] = useLoad('moves', [{ ...f, asc: true }]);
  const rows = list?.map((m) => [m.moved_at, m.asset_no, m.model, T(m.from_name || '신규'), T(m.to_name), T(m.reason), m.note]);
  const head = ['일시', '고유번호', '모델명', '비치 전 장소', '비치 후 장소', '이동 사유', '비고'].map((h) => T(h));
  useCsv(setCsv, head, rows);
  return (
    <Doc title={T('게임기구 변동 내역')} sub={T('기간 {from} ~ {to}', { from: f.from, to: f.to })} count={rows?.length} printed={printed}>
      <table className="form" style={{ minWidth: 720 }}>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{(rows || []).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j === 0 ? 'nowrap' : ''} style={j === 1 ? { fontWeight: 700 } : undefined}>{c}</td>)}</tr>)}</tbody>
      </table>
      {rows && rows.length === 0 && <p className="empty">{T('이 기간에 이동한 기록이 없습니다.')}</p>}
    </Doc>
  );
}

function RepairDoc({ f, printed, setCsv }) {
  const [list] = useLoad('repairs', [{ ...f, asc: true }]);
  const rows = list?.map((r) => [r.occurred_at, T(r.type_name), r.asset_no, r.seal_no || '', r.fault, r.result || (r.status === '완료' ? '' : T('({status} 중)', { status: T(r.status) })), r.assignee_dept || '', r.assignee_name || '']);
  useCsv(setCsv, ['발생일시', '기구종류', '자산번호', '봉인번호', '장애내용', '조치결과', '소속', '성명', '서명'].map((h) => T(h)), rows);
  return (
    <Doc title={T('카드셔플기 및 전자슈 장애일지')} sub={T('기간 {from} ~ {to}', { from: f.from, to: f.to })} count={rows?.length} printed={printed}>
      <table className="form">
        <thead>
          <tr>
            {['발생일시', '기구종류', '자산번호', '봉인번호', '장애내용', '조치결과'].map((h) => <th key={h} rowSpan="2">{T(h)}</th>)}
            <th colSpan="3" scope="colgroup">{T('담당자')}</th>
          </tr>
          <tr><th>{T('소속')}</th><th>{T('성명')}</th><th>{T('서명')}</th></tr>
        </thead>
        <tbody>{(rows || []).map((r, i) => (
          <tr key={i}>
            <td className="nowrap">{r[0]}</td><td className="nowrap">{r[1]}</td><td style={{ fontWeight: 700 }}>{r[2]}</td><td>{r[3]}</td>
            <td>{r[4]}</td><td>{r[5]}</td><td className="nowrap">{r[6]}</td><td className="nowrap">{r[7]}</td><td className="sign" />
          </tr>
        ))}</tbody>
      </table>
      {rows && rows.length === 0 && <p className="empty">{T('이 기간에 발생한 장애가 없습니다.')}</p>}
      <p className="hint" style={{ marginTop: 10 }}>{T('서명란은 출력한 뒤 담당자가 직접 서명합니다.')}</p>
    </Doc>
  );
}

function StatusDoc({ f, printed, setCsv }) {
  const [rows] = useLoad('statusReport', [{ typeId: f.typeId }]);
  const data = (rows || []).map((r) => ({ ...r, total: r.inuse + r.repair + r.store }));
  const max = Math.max(1, ...data.map((d) => d.total));
  const sum = data.reduce((s, d) => ({ inuse: s.inuse + d.inuse, repair: s.repair + d.repair, store: s.store + d.store, total: s.total + d.total, unsealed: s.unsealed + d.unsealed }), { inuse: 0, repair: 0, store: 0, total: 0, unsealed: 0 });
  const rate = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
  useCsv(setCsv, ['종류', '사용중', '수리중', '보관', '합계', '사용률', '봉인 없음'].map((h) => T(h)), rows && data.map((d) => [T(d.name), d.inuse, d.repair, d.store, d.total, rate(d.inuse, d.total), d.unsealed]));
  const seg = (n, bg, fg) => n > 0 && <span className="seg-b" style={{ width: `${(n / max) * 100}%`, background: bg, color: fg }}>{n}</span>;
  return (
    <Doc title={T('슈, 셔플러 현황')} sub={T('{date} 기준, 창고와 정비실 포함', { date: today() })} printed={printed}>
      <p style={{ fontSize: 15, marginBottom: 14 }}>{T('전체 {total}대 중 {inuse}대 사용 중', { total: sum.total, inuse: sum.inuse })}</p>
      <div className="row" style={{ gap: 18, fontSize: 13, marginBottom: 10 }}>
        <span className="legend"><i style={{ background: '#2F6B4F' }} />{T('사용중')}</span>
        <span className="legend"><i style={{ background: '#C26A1B' }} />{T('수리중')}</span>
        <span className="legend"><i style={{ background: '#C9D3E4' }} />{T('보관')}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        {data.map((d) => (
          <div key={d.id} className="bar" role="img" aria-label={T('{name} 사용 중 {a}, 수리중 {b}, 보관 {c}', { name: T(d.name), a: d.inuse, b: d.repair, c: d.store })}>
            <span>{T(d.name)}</span>
            <div className="track">{seg(d.inuse, '#2F6B4F', '#fff')}{seg(d.repair, '#C26A1B', '#fff')}{seg(d.store, '#C9D3E4', '#17201B')}</div>
            <span style={{ width: 64, textAlign: 'right' }}>{T('{n}대', { n: d.total })}</span>
          </div>
        ))}
      </div>
      <table className="form" style={{ minWidth: 560 }}>
        <thead><tr>{['종류', '사용중', '수리중', '보관', '합계', '사용률', '봉인 없음'].map((h) => <th key={h}>{T(h)}</th>)}</tr></thead>
        <tbody>
          {data.map((d) => <tr key={d.id}><td style={{ fontWeight: 600 }}>{T(d.name)}</td><td>{d.inuse}</td><td>{d.repair}</td><td>{d.store}</td><td style={{ fontWeight: 600 }}>{d.total}</td><td>{rate(d.inuse, d.total)}</td><td>{d.unsealed}</td></tr>)}
          <tr style={{ fontWeight: 700 }}><td>{T('합계')}</td><td>{sum.inuse}</td><td>{sum.repair}</td><td>{sum.store}</td><td>{sum.total}</td><td>{rate(sum.inuse, sum.total)}</td><td>{sum.unsealed}</td></tr>
        </tbody>
      </table>
      <p className="hint" style={{ marginTop: 10 }}>{T('사용률은 테이블에 설치되어 사용 중인 대수를 전체 대수로 나눈 값입니다.')}</p>
    </Doc>
  );
}

function SealDoc({ f, printed, setCsv }) {
  const [list] = useLoad('equipment', [{ typeId: f.typeId }]);
  const rows = list && [...list].sort((a, b) => (!!a.seal_no - !!b.seal_no) || a.asset_no.localeCompare(b.asset_no))
    .map((e) => [e.asset_no, typeLabel(e), e.model, e.seal_no || T('미봉인'), e.seal_date || '', T(e.location_name), T(e.status), !e.seal_no]);
  const head = ['관리번호', '종류', '모델명', '봉인번호', '봉인일자', '위치', '상태'].map((h) => T(h));
  useCsv(setCsv, head, rows && rows.map((r) => r.slice(0, 7)));
  return (
    <Doc title={T('봉인 현황')} sub={T('{date} 기준', { date: today() })} count={rows?.length} printed={printed}>
      <table className="form" style={{ minWidth: 640 }}>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{(rows || []).map((r, i) => <tr key={i} style={r[7] ? { background: 'var(--alert-bg)' } : undefined}>{r.slice(0, 7).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </Doc>
  );
}

function CardPicker({ value, onChange }) {
  const [list] = useLoad('equipment', [{ includeDisposed: true }]);
  return (
    <select className="filter" aria-label={T('장비')} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{T('장비를 고르세요')}</option>{(list || []).map((e) => <option key={e.id} value={e.id}>{e.asset_no} {T(e.type_name)}</option>)}
    </select>
  );
}

function CardDoc({ id, printed, setCsv }) {
  const [h] = useLoad('history', [Number(id)], []);
  const ok = id && h?.equipment;
  const rows = ok ? [
    ...h.moves.map((m) => [m.moved_at, T('이동'), `${T(m.from_name || '신규')} → ${T(m.to_name)}`, T(m.reason) + (m.note ? `, ${m.note}` : '')]),
    ...h.repairs.map((r) => [r.occurred_at, T('수리'), r.fault, `${T(r.status)}${r.result ? `, ${r.result}` : ''}`]),
    ...h.seals.map((s) => [s.event_date, T('봉인'), `${T(s.kind)} ${s.seal_no}`, s.reason || s.memo || ''])
  ].sort((a, b) => a[0].localeCompare(b[0])) : null;
  useCsv(setCsv, ['일시', '구분', '내용', '비고'].map((h) => T(h)), rows);
  if (!id) return <p className="empty">{T('위에서 장비를 고르세요.')}</p>;
  if (!ok) return null;
  const e = h.equipment;
  return (
    <Doc title={T('장비 이력 카드')} sub={`${e.asset_no} ${typeLabel(e)}`} count={rows.length} printed={printed}>
      <table className="form" style={{ marginBottom: 16 }}>
        <tbody>
          <tr><th>{T('관리번호')}</th><td>{e.asset_no}</td><th>{T('종류')}</th><td>{typeLabel(e)}</td></tr>
          <tr><th>{T('제조사')}</th><td>{e.maker}</td><th>{T('모델명')}</th><td>{e.model}</td></tr>
          <tr><th>{T('제조번호')}</th><td>{e.serial}</td><th>{T('도입일자')}</th><td>{e.intro_date}</td></tr>
          <tr><th>{T('봉인번호')}</th><td>{e.seal_no || T('미봉인')}</td><th>{T('봉인일자')}</th><td>{e.seal_date}</td></tr>
          <tr><th>{T('현재 위치')}</th><td>{T(e.location_name)}</td><th>{T('상태')}</th><td>{T(e.status)}</td></tr>
        </tbody>
      </table>
      <table className="form">
        <thead><tr><th>{T('일시')}</th><th>{T('구분')}</th><th>{T('내용')}</th><th>{T('비고')}</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j === 0 ? 'nowrap' : ''}>{c}</td>)}</tr>)}</tbody>
      </table>
    </Doc>
  );
}

function DisposedDoc({ printed, setCsv }) {
  const [list] = useLoad('equipment', [{ status: '폐기', includeDisposed: true }]);
  const head = ['관리번호', '종류', '제조사', '모델명', '제조번호', '도입일자', '메모 (폐기 사유)'].map((h) => T(h));
  const rows = list?.map((e) => [e.asset_no, typeLabel(e), e.maker, e.model, e.serial, e.intro_date, e.memo]);
  useCsv(setCsv, head, rows);
  return (
    <Doc title={T('폐기 장비 목록')} sub={T('{date} 기준', { date: today() })} count={rows?.length} printed={printed}>
      <table className="form" style={{ minWidth: 640 }}>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{(rows || []).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
      {rows && rows.length === 0 && <p className="empty">{T('폐기한 장비가 없습니다.')}</p>}
    </Doc>
  );
}
