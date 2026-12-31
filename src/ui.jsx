/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { call } from './api.js';
import { t } from './i18n.js';

// ---- 아이콘 (선 아이콘) ----
const I = ({ d, size = 18, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
);
export const Icon = {
  register: () => <I><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M12 8v8M8 12h8" /></I>,
  move: () => <I d="M4 8h14l-3-3M20 16H6l3 3" />,
  repair: () => <I d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z" />,
  floor: () => <I><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></I>,
  report: () => <I d="M5 20V10M12 20V4M19 20v-7" />,
  settings: () => <I><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></I>,
  logout: () => <I d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
  search: () => <I size={16}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></I>,
  arrow: () => <svg width="22" height="12" viewBox="0 0 22 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1 6h19M15 1l5 5-5 5" /></svg>
};

export const Logo = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path d="M3 9h22v4a11 11 0 0 1-22 0V9z" fill="#2C6650" stroke="#B7862E" strokeWidth="1.5" />
    <circle cx="14" cy="13" r="2.5" fill="#B7862E" />
  </svg>
);

export const Pill = ({ value }) => <span className={`pill ${String(value || '').replace(/\s+/g, '-')}`}>{t(value)}</span>;

// ---- 토스트 ----
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  useEffect(() => { if (!t) return undefined; const h = setTimeout(() => setT(null), t.err ? 5000 : 2600); return () => clearTimeout(h); }, [t]);
  const show = useCallback((msg, err = false) => setT({ msg, err, k: Date.now() }), []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && <div className={`toast ${t.err ? 'err' : ''}`} role={t.err ? 'alert' : 'status'}>{t.msg}</div>}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---- 데이터 불러오기 ----
export function useLoad(method, args = [], deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    call(method, ...args).then((d) => alive && (setData(d), setError(''))).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, tick, JSON.stringify(args), ...deps]);
  return [data, () => setTick((n) => n + 1), error];
}

// 실행하고 결과를 토스트로 알린다
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, okMsg) => {
    setBusy(true);
    try { const r = await fn(); if (okMsg) toast(okMsg); return r ?? true; } catch (e) { toast(e.message, true); return false; } finally { setBusy(false); }
  }, [toast]);
  return [run, busy];
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 className="title">{title}</h2>
          <button className="btn sm" onClick={onClose}>{t('닫기')}</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const Field = ({ label, children, hint, className = '' }) => (
  <label className={`field ${className}`}>{label}{children}{hint && <span className="hint">{hint}</span>}</label>
);

export function Tabs({ items, value, onChange, label }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map(([k, v]) => <button key={k} role="tab" className="tab" aria-selected={value === k} onClick={() => onChange(k)}>{t(v)}</button>)}
    </div>
  );
}

// 위치 종류에 따른 칩 모양
export const locChip = (kind) => (kind === 'table' ? 'to-table' : kind === 'repair' ? 'to-repair' : 'to-store');

// 로그인 화면과 환경설정에서 쓰는 언어 선택
export function LangSwitch({ lang, onChange, dark }) {
  return (
    <div className={`seg ${dark ? 'dark' : ''}`} role="radiogroup" aria-label="Language / 언어">
      {[['ko', '한국어'], ['en', 'English']].map(([k, v]) => (
        <button key={k} type="button" role="radio" aria-checked={lang === k} aria-selected={lang === k} onClick={() => onChange(k)}>{v}</button>
      ))}
    </div>
  );
}

// 사유를 꼭 받아야 하는 작업 (취소, 정정, 폐기). window.prompt는 Electron에서 동작하지 않는다
export function ReasonModal({ title, desc, action, danger, onClose, onSubmit, children }) {
  const [reason, setReason] = useState('');
  const [run, busy] = useAction();
  const submit = async (e) => { e.preventDefault(); if (await run(() => onSubmit(reason.trim()), t('처리했습니다.'))) onClose(true); };
  return (
    <Modal title={title} onClose={() => onClose(false)}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {desc && <p style={{ lineHeight: 1.6 }}>{desc}</p>}
        {children}
        <Field label={t('사유')}><textarea rows="2" value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus={!children} /></Field>
        <p className="hint">{t('사유와 처리한 사람은 변경 기록에 남습니다.')}</p>
        <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy || !reason.trim()}>{action}</button>
      </form>
    </Modal>
  );
}
