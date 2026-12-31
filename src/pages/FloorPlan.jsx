/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { call, typeLabel } from '../api.js';
import { useLoad, useAction } from '../ui.jsx';
import { t as T } from '../i18n.js';

export const SHAPES = {
  bj: { w: 130, h: 80, r: '8px 8px 65px 65px', label: '블랙잭 (반원)' },
  bc: { w: 150, h: 86, r: '43px', label: '바카라 (타원)' },
  pk: { w: 170, h: 90, r: '45px', label: '포커 (큰 타원)' },
  rl: { w: 150, h: 72, r: '36px 10px 10px 36px', label: '룰렛' },
  sb: { w: 110, h: 72, r: '12px', label: '사각' }
};
const PALETTE = ['#2F6B4F', '#8A5A12', '#2F4F7A', '#6B3F7A', '#7A3F3F', '#3F6B7A'];
const NAMED = { 셔플러: '#2F6B4F', 엔젤슈: '#8A5A12', 비슈: '#2F4F7A' };
export const kindColor = (types, typeId) => {
  const t = types.find((x) => x.id === typeId);
  if (!t) return '#5B655F';
  if (NAMED[t.name]) return NAMED[t.name];
  return PALETTE[(t.id - 1) % PALETTE.length];
};

export default function FloorPlan({ user, go, dash }) {
  const [locs, reloadLocs] = useLoad('locations');
  const [equip, reloadEquip] = useLoad('equipment', [{}]);
  const [types] = useLoad('types');
  const [floor, setFloor] = useState(null);
  const [picked, setPicked] = useState(null);
  const [editing, setEditing] = useState(false);
  const [pos, setPos] = useState({}); // 편집 중 위치
  const drag = useRef(null);
  const [box, setBox] = useState(null); // 화면이 준비된 뒤에 생기므로 state로 받는다
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (!box) return undefined;
    const ro = new ResizeObserver(([en]) => setScale(Math.min(1, en.contentRect.width / 980)));
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);
  const [run] = useAction();

  const tables = useMemo(() => (locs || []).filter((l) => l.kind === 'table' && l.active), [locs]);
  const floors = useMemo(() => [...new Set(tables.map((t) => t.floor || '메인 플로어'))], [tables]);
  useEffect(() => { if (!floor && floors.length) setFloor(floors[0]); }, [floors, floor]);
  const shown = tables.filter((t) => (t.floor || '메인 플로어') === floor);
  const at = (locId) => (equip || []).filter((e) => e.location_id === locId);
  const sel = shown.find((t) => t.id === picked) || null;
  const installed = shown.reduce((n, t) => n + at(t.id).length, 0);
  const zones = useMemo(() => {
    const z = {};
    shown.forEach((t) => { if (!t.zone) return; const p = pos[t.id] || t; if (!z[t.zone] || p.y < z[t.zone].y || (p.y === z[t.zone].y && p.x < z[t.zone].x)) z[t.zone] = { x: p.x, y: p.y }; });
    return Object.entries(z);
  }, [shown, pos]);

  const onDown = (e, t) => {
    if (!editing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pos[t.id] || { x: t.x, y: t.y };
    drag.current = { id: t.id, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, moved: false };
  };
  const onMoveP = (e) => {
    const d = drag.current; if (!d) return;
    const snap = (v) => Math.max(0, Math.round(v / 10) * 10);
    const x = snap(d.ox + (e.clientX - d.sx) / scale), y = snap(d.oy + (e.clientY - d.sy) / scale);
    d.moved = true;
    setPos((p) => ({ ...p, [d.id]: { x: Math.min(x, 880), y: Math.min(y, 440) } }));
  };
  const onUp = () => {
    const d = drag.current; drag.current = null;
    if (d?.moved) { const p = pos[d.id]; if (p) run(() => call('moveLocation', d.id, p.x, p.y)); }
  };
  const finishEdit = () => { setEditing(false); setPos({}); reloadLocs(); };

  if (!locs || !equip || !types) return null;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{T('배치도')}</h1>
          <p>{T('슈와 셔플러가 어느 테이블에 설치되어 있는지 보여 줍니다. 테이블을 누르면 설치된 장비와 봉인 정보가 열립니다.')}</p>
        </div>
        <div className="row">
          {floors.length > 1 && (
            <div className="seg dark" role="tablist" aria-label={T('플로어')}>
              {floors.map((f) => <button key={f} role="tab" aria-selected={floor === f} onClick={() => { setFloor(f); setPicked(null); }}>{T(f)}</button>)}
            </div>
          )}
          {user.role === '관리자' && (editing
            ? <button className="btn primary" onClick={finishEdit}>{T('위치 편집 끝내기')}</button>
            : <button className="btn" style={{ borderColor: 'var(--ink)' }} onClick={() => setEditing(true)}>{T('위치 편집')}</button>)}
        </div>
      </div>

      <div className="split">
        <section className="card grow" aria-label={T('플로어 도면')} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="row" style={{ gap: 18, color: 'var(--ink-2)' }}>
            {types.filter((t) => t.active && (t.parent_id || !types.some((c) => c.parent_id === t.id))).map((t) => (
              <span key={t.id} className="legend"><i style={{ background: kindColor(types, t.id) }} />{T(t.name)}</span>
            ))}
            <span className="row" style={{ marginLeft: 'auto' }}>
              <span className="chip">{T('이 플로어 설치 {n}대', { n: installed })}</span>
              <button className="chip to-repair" style={{ cursor: 'pointer' }} onClick={() => go('repairs')}>{T('정비실 {n}대', { n: dash?.repairRoom ?? 0 })}</button>
              <button className="chip to-store" style={{ cursor: 'pointer' }} onClick={() => go('register')}>{T('창고 {n}대', { n: dash?.store ?? 0 })}</button>
            </span>
          </div>
          {editing && <p className="hint">{T('테이블을 끌어서 위치를 옮기세요. 놓는 즉시 저장됩니다. 테이블 추가와 이름 변경은 환경설정의 장소 탭에서 합니다.')}</p>}
          <div ref={setBox} style={{ height: 500 * scale }}>
            <div className={`floor ${editing ? 'editing' : ''}`} onPointerMove={onMoveP} onPointerUp={onUp} style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
              {zones.map(([z, p]) => <span key={z} className="zone-label" style={{ left: p.x, top: Math.max(4, p.y - 26) }}>{T(z)}</span>)}
              {shown.length === 0 && <p className="empty">{T('이 플로어에 테이블이 없습니다. 환경설정의 장소 탭에서 테이블을 추가하세요.')}</p>}
              {shown.map((t) => {
                const s = SHAPES[t.shape] || SHAPES.sb;
                const p = pos[t.id] || t;
                const list = at(t.id);
                const e = list[0];
                return (
                  <button key={t.id} className={`spot ${e ? '' : 'empty'} ${picked === t.id ? 'on' : ''}`}
                    style={{ left: p.x, top: p.y, width: s.w, height: s.h, borderRadius: s.r, touchAction: 'none' }}
                    aria-pressed={picked === t.id} aria-label={e ? T('{name} 테이블, {list} 설치', { name: t.name, list: list.map((x) => `${T(x.type_name)} ${x.asset_no}`).join(', ') }) : T('{name} 테이블, 장비 없음', { name: t.name })}
                    onPointerDown={(ev) => onDown(ev, t)} onClick={() => !drag.current && setPicked(t.id)}>
                    <b>{t.name}</b>
                    {/* 슈와 셔플러를 함께 두는 테이블은 둘 다 보여 준다 */}
                    {e ? list.slice(0, 2).map((x, i) => <span key={x.id} className={`eq ${list.length > 1 ? 'two' : ''}`} style={{ background: kindColor(types, x.type_id) }}>{x.asset_no}{i === 1 && list.length > 2 ? T(' 외 {n}', { n: list.length - 2 }) : ''}</span>)
                      : <span style={{ fontSize: 12 }} className="muted">{T('장비 없음')}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="card card-pad side" aria-label={T('선택한 테이블의 장비')} style={{ gap: 16 }}>
          {!sel && <p className="muted">{T('테이블을 누르면 설치된 장비가 여기에 나옵니다.')}</p>}
          {sel && (
            <>
              <div>
                <div className="muted" style={{ fontSize: 13 }}>{T(sel.zone || sel.floor)}</div>
                <h2 style={{ fontSize: 26, marginTop: 2 }}>{T('{name} 테이블', { name: sel.name })}</h2>
              </div>
              {at(sel.id).length === 0 && (
                <>
                  <p style={{ lineHeight: 1.6, color: 'var(--ink-2)' }}>{T('이 테이블에는 설치된 슈나 셔플러가 없습니다. 창고의 장비를 이 테이블로 옮기려면 이동 등록을 하세요.')}</p>
                  <button className="btn primary" onClick={() => go('moves', { toLoc: sel.id })}>{T('이동 등록')}</button>
                </>
              )}
              {at(sel.id).map((e) => (
                <div key={e.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 20, fontWeight: 700 }}>{e.asset_no}</span>
                      <span className="pill" style={{ background: '#F1F4F0', color: kindColor(types, e.type_id) }}>{typeLabel(e)}</span>
                    </div>
                    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '76px minmax(0,1fr)', rowGap: 8, columnGap: 12 }}>
                      <dt className="muted">{T('제조사')}</dt><dd style={{ margin: 0 }}>{e.maker || '-'}</dd>
                      <dt className="muted">{T('모델명')}</dt><dd style={{ margin: 0 }}>{e.model || '-'}</dd>
                      <dt className="muted">{T('제조번호')}</dt><dd style={{ margin: 0 }}>{e.serial || '-'}</dd>
                      <dt className="muted">{T('도입일자')}</dt><dd style={{ margin: 0 }}>{e.intro_date || '-'}</dd>
                    </dl>
                    <div style={{ background: '#F7F9F6', borderRadius: 8, padding: 12, display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 12px' }}>
                      <span className="muted" style={{ fontSize: 13 }}>{T('봉인번호')}</span><span className="muted" style={{ fontSize: 13 }}>{T('봉인일자')}</span>
                      <strong>{e.seal_no || T('없음')}</strong><strong>{e.seal_date || '-'}</strong>
                    </div>
                  </div>
                  <div className="btn-row">
                    <button className="btn primary" onClick={() => go('repairs', { equipId: e.id })}>{T('수리 접수')}</button>
                    <button className="btn outline" onClick={() => go('moves', { equipId: e.id })}>{T('이동 등록')}</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
