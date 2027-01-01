// 좌석 등급: 적립률과 서로 독립된 값
//  - f.cabin / f.rate 는 따로 저장하고, 한쪽을 바꿔도 다른 쪽은 그대로
//  - 예약 클래스 표는 추천만 함 (사용자가 눌러야 적용)
//  - f.cabinSrc: 'user' 직접 고름 · 'cls' 예약 클래스 추천 적용 · 'text' 예약 내역 글에 적혀 있음 · 'import' Flighty · 없음 = 근거 모름(예전 기록)
//  - f.rateSrc: 'user' · 'cls' · 없음
import { cabinFromClass } from './skypass.js';
import { keClassRate, cabinOf, isDomesticKR } from './core.js';
import { PARTNER_CLASS } from './alaska.js';
import { kfClassRate, kfClassCabin, kfDefaultRate } from './krisflyer.js';
import { paClassRate, paClassKnown, paClassCabin } from './parata.js';

// 좌석만 아는 항공사 표. 중국동방항공: 일본항공·베트남항공 공식 제휴 적립표의 좌석 구분이 서로 같음 (적립률은 대한항공 표를 확인하지 못해 넣지 않음)
const CABIN_CLASS = { MU: { F: 'F', C: 'JCDIQU', W: 'WP', Y: 'YBMEHKLNRSVT' } };

// 예약 클래스로 추천할 좌석·적립률. 표에 없으면 null, 모르는 쪽은 cabin/rate 가 null
export function suggestFor(f) {
  const a = String(f.airline || '').toUpperCase();
  const c = String(f.cls || '').toUpperCase();
  if (!a || !c) return null;
  const prog = f.program || 'KE';
  let cabin = null, rate = null;
  if (a === 'KE') {
    const r = keClassRate(c, f.from, f.to);
    if (r != null) {
      cabin = cabinFromClass(c);
      if (isDomesticKR(f.from, f.to) && cabin === 'W') cabin = 'Y';
      if (prog === 'KE') rate = r;
    }
  } else if (a === 'WE') {
    if (paClassKnown(c)) {
      cabin = paClassCabin(c);
      if (prog === 'WE') rate = paClassRate(f);
    }
  } else if (PARTNER_CLASS[a]) {
    for (const k of ['C', 'W', 'Y', 'DY']) if (!cabin && PARTNER_CLASS[a][k]?.includes(c)) cabin = k === 'DY' ? 'Y' : k;
  } else if (CABIN_CLASS[a]) {
    for (const k of ['F', 'C', 'W', 'Y']) if (!cabin && CABIN_CLASS[a][k].includes(c)) cabin = k;
  }
  if (prog === 'SQ') {
    rate = kfClassRate(a, c);
    cabin = cabin || kfClassCabin(a, c);
  }
  return cabin || rate != null ? { cabin, rate } : null;
}

// 좌석 근거가 없는 예전 기록 중 적립률 때문에 잘못 정해졌을 수 있는 것
export function cabinNeedsCheck(f) {
  if (f.cabinSrc || f.importedFrom === 'flighty') return false;
  const now = cabinOf(f);
  const sug = suggestFor(f);
  if (sug?.cabin) return sug.cabin !== now; // 예약 클래스가 좌석을 확인해 줌
  return now !== 'Y' || +f.rate > 100;
}

// 지금 계산에 쓰이는 적립률을 값으로 굳힘 → 좌석을 바꿔도 적립이 달라지지 않음
export function pinRate(f) {
  if (f.program === 'SQ' && !f.rateFixed) return { ...f, rate: kfClassRate(f.airline, f.cls) ?? (f.rate == null || f.rate === '' ? kfDefaultRate(f) : +f.rate), rateFixed: true };
  if (f.program === 'WE' && !f.rateFixed && !f.paManual) return { ...f, rate: f.cls && !paClassKnown(f.cls) ? 0 : paClassRate(f), rateFixed: true };
  return f;
}

// 글에 좌석 이름이 실제로 적혀 있는지 (없으면 AI가 준 좌석은 짐작이므로 버림)
export const cabinInText = (s) => /이코노미|일반석|비즈니스|프레스티지|일등석|퍼스트|1등석|economy|business|prestige|first\s*(class|suite)|エコノミー|ビジネス|プレステージ|ファースト/i.test(String(s || ''));
