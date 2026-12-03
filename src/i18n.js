/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
// 화면 언어. 한국어 문구를 키로 쓰고, 영어일 때만 사전에서 바꾼다.
import EN from './i18n.en.js';

const KEY = 'table-equip.lang';
let lang = (() => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ko'; } catch { return 'ko'; } })();

export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'ko';
  try { localStorage.setItem(KEY, lang); } catch { /* 무시 */ }
  document.documentElement.lang = lang;
  if (window.api) window.api.call('setLang', lang).catch?.(() => {});
}

// t('{n}대', { n: 3 }) → "3대" / "3 units"
export function t(key, params) {
  if (key == null || key === '') return key ?? '';
  key = String(key);
  // '문구|맥락' 형식의 키는 한국어에서 맥락을 떼고 쓴다
  let s = lang === 'en' ? (EN[key] ?? key.split('|')[0]) : key.split('|')[0];
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m));
  return s;
}

document.documentElement.lang = lang;
