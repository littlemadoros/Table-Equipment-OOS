/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import { t } from './i18n.js';

// 메인 프로세스 호출. 실패하면 사용자에게 보여 줄 메시지로 예외를 던진다.
export async function call(method, ...args) {
  if (!window.api) throw new Error(t('Electron 안에서 실행해야 합니다.'));
  const r = await window.api.call(method, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

const pad = (n) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const nowLocal = () => { const d = new Date(); return `${today()}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fromLocal = (v) => (v ? v.replace('T', ' ') : '');
export const monthStart = () => today().slice(0, 8) + '01';

// 종류 표시: "슈 › 엔젤슈" 또는 "셔플러"
export const typeLabel = (e) => (e.parent_type_name ? `${t(e.parent_type_name)} › ${t(e.type_name)}` : t(e.type_name));

// 종류 목록을 트리 순서로
export function typeTree(types) {
  const roots = types.filter((x) => !x.parent_id).sort((a, b) => a.sort - b.sort || a.id - b.id);
  const out = [];
  for (const r of roots) {
    out.push({ ...r, depth: 0, label: t(r.name) });
    types.filter((x) => x.parent_id === r.id).sort((a, b) => a.sort - b.sort || a.id - b.id)
      .forEach((c) => out.push({ ...c, depth: 1, label: `${t(r.name)} › ${t(c.name)}` }));
  }
  return out;
}
