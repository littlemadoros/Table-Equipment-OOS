/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
// 메인 프로세스 메시지의 영어판. 한국어 원문을 그대로 키로 쓴다.
const EXACT = {
  '관리자만 할 수 있습니다.': 'Only administrators can do this.',
  '로그인이 필요합니다.': 'Please log in.',
  '같은 이름의 장소가 있습니다.': 'A location with this name already exists.',
  '계정이 잠겼습니다. 관리자에게 잠금 해제를 요청하세요.': 'This account is locked. Ask an administrator to unlock it.',
  '관리번호 코드는 영문 1~4자로 입력하세요.': 'The asset ID code must be 1–4 letters.',
  '관리번호를 입력하세요.': 'Enter the asset ID.',
  '도착지를 고르세요.': 'Select a destination.',
  '등록된 장비가 있어 삭제할 수 없습니다. 대신 사용 중을 해제하세요.': 'Equipment uses this type, so it cannot be deleted. Clear Active instead.',
  '봉인되지 않은 장비입니다.': 'This equipment is not sealed.',
  '봉인번호를 입력했으면 봉인일자도 입력하세요.': 'Enter the seal date as well as the seal No.',
  '사용자를 찾을 수 없습니다.': 'User not found.',
  '상위 종류를 찾을 수 없습니다.': 'Parent type not found.',
  '새 봉인번호를 입력하세요.': 'Enter the new seal No.',
  '새 비밀번호가 현재 비밀번호와 같습니다.': 'The new password is the same as the current one.',
  '새 비밀번호는 4자 이상이어야 합니다.': 'The new password must be at least 4 characters.',
  '성명을 입력하세요.': 'Enter a name.',
  '세부 종류 아래에는 다시 세부 종류를 둘 수 없습니다.': 'A subtype cannot have its own subtypes.',
  '세부 종류가 있어 삭제할 수 없습니다.': 'This type has subtypes, so it cannot be deleted.',
  '수리 기록을 찾을 수 없습니다.': 'Repair record not found.',
  '아이디나 비밀번호가 맞지 않습니다.': 'Incorrect user ID or password.',
  '아이디는 영문, 숫자 2~20자로 입력하세요.': 'User IDs must be 2–20 letters or digits.',
  '완료된 수리는 고칠 수 없습니다.': 'A completed repair cannot be edited.',
  '이 장소에 장비가 있어 삭제할 수 없습니다.': 'Equipment is at this location, so it cannot be deleted.',
  '이동 기록이 있는 장소는 삭제할 수 없습니다. 사용 안 함으로 바꾸세요.': 'Locations with move records cannot be deleted. Set it to inactive instead.',
  '이동 사유를 고르세요.': 'Select a reason for the move.',
  '이미 봉인된 장비입니다. 먼저 해제를 등록하세요.': 'This equipment is already sealed. Register a release first.',
  '이미 완료된 수리입니다.': 'This repair is already completed.',
  '이미 있는 아이디입니다.': 'This user ID already exists.',
  '자기 자신을 상위 종류로 지정할 수 없습니다.': 'A type cannot be its own parent.',
  '장비 종류를 고르세요.': 'Select an equipment type.',
  '장비 종류를 찾을 수 없습니다.': 'Equipment type not found.',
  '장비를 찾을 수 없습니다.': 'Equipment not found.',
  '장소 이름을 입력하세요.': 'Enter a location name.',
  '장애 내용을 입력하세요.': 'Enter the fault.',
  '조치 결과를 입력하세요.': 'Enter the action taken.',
  '종류 이름을 입력하세요.': 'Enter a type name.',
  '진행 중인 수리가 있어 폐기할 수 없습니다.': 'It has an open repair, so it cannot be disposed of.',
  '최상위 종류에는 영문 1~4자의 관리번호 코드가 필요합니다.': 'A top-level type needs an asset ID code of 1–4 letters.',
  '출발지와 도착지가 같습니다.': 'From and To are the same.',
  '카지노감독기구의 해제 승인을 받았는지 확인란에 체크하세요.': 'Tick the box confirming the casino regulator approved the release.',
  '테이블에 설치된 장비는 먼저 창고로 이동한 뒤 폐기하세요.': 'Move equipment off the table to the warehouse before disposing of it.',
  '테이블에 설치된 장비입니다. 봉인을 해제하기 전에 창고나 정비실로 이동하세요.': 'This equipment is on a table. Move it to the warehouse or repair room before releasing the seal.',
  '폐기한 장비는 이동할 수 없습니다.': 'Disposed equipment cannot be moved.',
  '폐기한 장비입니다.': 'This equipment has been disposed of.',
  '현재 비밀번호가 맞지 않습니다.': 'The current password is incorrect.',
  '백업 파일': 'Backup file',
  '테이블 장비 관리': 'Table Equipment Manager'
};
const PATTERNS = [
  [/^(.+)는 봉인이 없어 테이블에 배치할 수 없습니다\. 봉인 재발급을 먼저 등록하세요\.$/, '$1 is unsealed and cannot be placed on a table. Register a seal reissue first.'],
  [/^(.+)는 수리 중이라 테이블에 배치할 수 없습니다\. 수리를 완료하세요\.$/, '$1 is in repair and cannot be placed on a table. Complete the repair first.'],
  [/^(.+)는 이미 수리가 진행 중입니다\.$/, '$1 already has an open repair.'],
  [/^관리번호 (.+)는 이미 등록되어 있습니다\.$/, 'Asset ID $1 is already registered.'],
  [/^비밀번호가 맞지 않습니다\. (\d+)회 더 틀리면 계정이 잠깁니다\.$/, 'Incorrect password. The account locks after $1 more failed attempts.'],
  [/^비밀번호를 (\d+)회 틀려 계정이 잠겼습니다\. 관리자에게 잠금 해제를 요청하세요\.$/, 'The account locked after $1 wrong passwords. Ask an administrator to unlock it.'],
  [/^알 수 없는 요청: (.+)$/, 'Unknown request: $1'],
  [/^처리 중 오류가 났습니다: (.+)$/, 'Something went wrong: $1']
];

function tr(lang, msg) {
  if (lang !== 'en') return msg;
  if (EXACT[msg]) return EXACT[msg];
  for (const [re, out] of PATTERNS) if (re.test(msg)) return msg.replace(re, out);
  return msg;
}

module.exports = { tr };
