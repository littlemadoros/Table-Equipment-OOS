/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useCallback, useEffect, useState } from 'react';
import { call } from './api.js';
import { t, getLang, setLang } from './i18n.js';
import { Icon, Logo, ToastProvider, useLoad, Modal, Field, useAction } from './ui.jsx';
import Login from './pages/Login.jsx';
import FloorPlan from './pages/FloorPlan.jsx';
import Register from './pages/Register.jsx';
import Moves from './pages/Moves.jsx';
import Repairs from './pages/Repairs.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';

const MENU = [
  ['register', '등록 관리', Icon.register],
  ['moves', '이동 관리', Icon.move],
  ['repairs', '수리 관리', Icon.repair],
  ['floor', '배치도', Icon.floor],
  ['reports', '리포트', Icon.report],
  ['settings', '환경설정', Icon.settings]
];


function PasswordModal({ forced, onDone, onClose }) {
  const [f, setF] = useState({ cur: '', next: '', again: '' });
  const [err, setErr] = useState('');
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.again) { setErr(t('새 비밀번호가 서로 다릅니다.')); return; }
    const u = await run(() => call('changePassword', f.cur, f.next), t('비밀번호를 바꿨습니다.'));
    if (u) onDone(u);
  };
  return (
    <Modal title={t('비밀번호 변경')} onClose={forced ? () => {} : onClose}>
      {forced && <p className="muted">{t('처음 로그인했거나 비밀번호가 초기화되었습니다. 새 비밀번호를 정해야 계속할 수 있습니다.')}</p>}
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label={t('현재 비밀번호')}><input type="password" value={f.cur} onChange={(e) => setF({ ...f, cur: e.target.value })} autoFocus /></Field>
        <Field label={t('새 비밀번호')} hint={t('4자 이상')}><input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
        <Field label={t('새 비밀번호 확인')}><input type="password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy}>{t('비밀번호 변경')}</button>
      </form>
    </Modal>
  );
}

function Shell({ user, setUser, lang, onLang }) {
  const [page, setPage] = useState('floor');
  const [params, setParams] = useState({});
  const [pwOpen, setPwOpen] = useState(false);
  const [dash, reloadDash] = useLoad('dashboard', [], [page]);
  const go = useCallback((p, prm = {}) => { setPage(p); setParams(prm); }, []);
  const logout = async () => { await call('logout'); setUser(null); };
  const props = { user, go, params, refreshNav: reloadDash, lang, onLang };

  return (
    <div className="shell">
      <nav className="nav" aria-label={t('주 메뉴')}>
        <div className="brand"><Logo /><div><b>{t('테이블 장비 관리')}</b><small>TheFineSoft</small></div></div>
        <div className="nav-list">
          {MENU.map(([k, label, Ic]) => (
            <button key={k} className="nav-item" aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>
              <Ic />{t(label)}
              {k === 'repairs' && dash?.openRepairs > 0 && <span className="nav-badge">{dash.openRepairs}</span>}
              {k === 'register' && dash?.unsealed > 0 && <span className="nav-badge" title={t('봉인 없는 장비')}>{dash.unsealed}</span>}
            </button>
          ))}
        </div>
        <div className="nav-user">
          <div className="avatar">{user.name.slice(0, 1)}</div>
          <button className="who" style={{ background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', padding: 0 }} onClick={() => setPwOpen(true)} title={t('비밀번호 변경')}>
            <span style={{ fontWeight: 600 }}>{user.name}</span><small>{user.dept || t(user.role)}</small>
          </button>
          <button className="icon-btn" aria-label={t('로그아웃')} onClick={logout}><Icon.logout /></button>
        </div>
      </nav>
      <main className="main">
        {page === 'floor' && <FloorPlan {...props} dash={dash} />}
        {page === 'register' && <Register {...props} />}
        {page === 'moves' && <Moves {...props} />}
        {page === 'repairs' && <Repairs {...props} />}
        {page === 'reports' && <Reports {...props} />}
        {page === 'settings' && <Settings {...props} />}
      </main>
      {(pwOpen || user.mustChange) && (
        <PasswordModal forced={user.mustChange} onClose={() => setPwOpen(false)} onDone={(u) => { setUser(u); setPwOpen(false); }} />
      )}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [lang, setLangState] = useState(getLang());
  const onLang = (l) => { setLang(l); setLangState(l); };
  useEffect(() => { setLang(getLang()); document.title = t('테이블 장비 관리'); }, [lang]);
  useEffect(() => { call('me').then(setUser).catch(() => setUser(null)); }, []);
  if (user === undefined) return null;
  return <ToastProvider>{user ? <Shell key={lang} user={user} setUser={setUser} lang={lang} onLang={onLang} /> : <Login key={lang} onLogin={setUser} lang={lang} onLang={onLang} />}</ToastProvider>;
}
