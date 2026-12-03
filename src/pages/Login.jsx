/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import React, { useState } from 'react';
import { call } from '../api.js';
import { Logo, LangSwitch } from '../ui.jsx';
import { t } from '../i18n.js';

const KEY = 'table-equip.username';

export default function Login({ onLogin, lang, onLang }) {
  const saved = (() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } })();
  const [username, setUsername] = useState(saved);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(!!saved);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await call('login', username, password);
      try { remember ? localStorage.setItem(KEY, username) : localStorage.removeItem(KEY); } catch { /* 무시 */ }
      onLogin(u);
    } catch (err) {
      setError(err.message);
      setPassword('');
    } finally { setBusy(false); }
  };

  return (
    <div className="login">
      <section className="login-art" aria-hidden="true">
        <div className="row" style={{ gap: 10 }}><Logo /><b>TheFineSoft</b></div>
        <svg viewBox="0 0 520 300" style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }} fill="none">
          <path d="M20 30h480v20c0 132-107 240-240 240S20 182 20 50V30z" fill="#245842" stroke="#B7862E" strokeWidth="3" />
          <path d="M60 50c0 110 90 200 200 200s200-90 200-200" stroke="#3C7A5E" strokeWidth="2" strokeDasharray="6 8" />
          <rect x="200" y="36" width="120" height="30" rx="4" fill="#1E4A38" stroke="#3C7A5E" strokeWidth="2" />
          <g stroke="#E7EFE9" strokeOpacity=".55" strokeWidth="2">
            <rect x="70" y="104" width="34" height="24" rx="4" transform="rotate(-50 87 116)" />
            <rect x="112" y="168" width="34" height="24" rx="4" transform="rotate(-35 129 180)" />
            <rect x="178" y="210" width="34" height="24" rx="4" transform="rotate(-15 195 222)" />
            <rect x="243" y="224" width="34" height="24" rx="4" />
            <rect x="308" y="210" width="34" height="24" rx="4" transform="rotate(15 325 222)" />
            <rect x="374" y="168" width="34" height="24" rx="4" transform="rotate(35 391 180)" />
            <rect x="416" y="104" width="34" height="24" rx="4" transform="rotate(50 433 116)" />
          </g>
          <circle cx="452" cy="60" r="14" fill="#B7862E" />
        </svg>
        <div>
          <p className="big">{t('슈와 셔플러 한 대의 도입부터 봉인, 수리, 이동까지 한곳에 기록합니다.')}</p>
          <p style={{ marginTop: 12, color: 'var(--felt-muted)', lineHeight: 1.7 }}>{t('이 PC에만 저장되는 로컬 데이터베이스를 사용합니다.')}</p>
        </div>
      </section>
      <main className="login-form">
        <form onSubmit={submit}>
          <div style={{ alignSelf: 'flex-end' }}><LangSwitch lang={lang} onChange={onLang} /></div>
          <div>
            <h1 style={{ fontSize: 28 }}>{t('테이블 장비 관리')}</h1>
            <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>{t('아이디와 비밀번호를 입력하세요.')}</p>
          </div>
          <label className="field">{t('아이디')}
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus={!saved} />
          </label>
          <label className="field">{t('비밀번호')}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus={!!saved}
              aria-describedby={error ? 'login-err' : undefined} style={error ? { borderColor: 'var(--danger-strong)' } : undefined} />
            {error && <span id="login-err" className="error" role="alert" style={{ fontWeight: 400 }}>{error}</span>}
          </label>
          <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('아이디 기억하기')}</label>
          <button className="btn primary" style={{ minHeight: 50, fontSize: 16 }} disabled={busy || !username || !password}>{t('로그인')}</button>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>{t('비밀번호를 잊었다면 관리자에게 초기화를 요청하세요.')}</p>
          <p className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>v1.1.0<br />{t('제작: TheFineSoft · 기획: Littlemadoros · 문의: littlemadoros@makerjeju.com')}</p>
        </form>
      </main>
    </div>
  );
}
