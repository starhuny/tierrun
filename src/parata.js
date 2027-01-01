// 파라타항공 마일리지 (실험실 기능, 등급 없이 적립 기록만)
// 기준: m.parataair.com 마일리지 적립 페이지 (2026-12 확인)
// - 노선·예약 클래스별 편도 고정 마일 (거리·운임 비례 아님)
// - 2026-11-17 이후 발권분부터, 탑승일부터 3년 유효
// - 적립 제외 클래스(N·K·T·H1~H3), 미탑승, 마일리지 바우처 전액 결제·무상 항공권은 0
import { t, nf } from './i18n.js';

export const PA_PROGRAM = 'WE';
export const PA_START = '2026-11-17';

// 예약 클래스 → 표의 열
// 0 특가 N/K/T/H3~H1 · 1 특가 I/A/Q · 2 특가 G · 3 할인 W/V/E/Z/U/O · 4 할인 B/M/H · 5 정상 Y/D · 6 비즈니스 R · 7 L · 8 J · 9 C
const COL = { N: 0, K: 0, T: 0, H1: 0, H2: 0, H3: 0, I: 1, A: 1, Q: 1, G: 2, W: 3, V: 3, E: 3, Z: 3, U: 3, O: 3, B: 4, M: 4, H: 4, Y: 5, D: 5, R: 6, L: 7, J: 8, C: 9 };
// 노선별 편도 적립 마일 (같은 노선은 방향 무관)
const ROUTES = [
  [['GMP-CJU'], [0, 0, 138, 138, 276, 276, 276, 276, 276, 276]],
  [['YNY-CJU'], [0, 0, 169, 169, 337, 337, 337, 337, 337, 337]],
  [['ICN-KIX'], [0, 263, 263, 420, 525, 525, 525, 525, 656, 788]],
  [['ICN-PVG', 'ICN-SHA'], [0, 263, 263, 420, 525, 525, 525, 525, 656, 788]],
  [['YNY-PVG', 'YNY-SHA'], [0, 308, 308, 493, 616, 616, 616, 616, 770, 924]],
  [['ICN-HGH'], [0, 309, 309, 494, 617, 617, 617, 617, 771, 926]],
  [['ICN-NRT', 'ICN-HND'], [0, 379, 379, 606, 758, 758, 758, 758, 948, 1137]],
  [['ICN-CTS'], [0, 435, 435, 696, 870, 870, 870, 870, 1088, 1305]],
  [['ICN-CKG'], [0, 640, 640, 1024, 1280, 1280, 1280, 1280, 1600, 1920]],
  [['ICN-SZX'], [0, 641, 641, 1025, 1281, 1281, 1281, 1281, 1601, 1922]],
  [['ICN-TFU', 'ICN-CTU'], [0, 685, 685, 1096, 1370, 1370, 1370, 1370, 1713, 2055]],
  [['ICN-HAN'], [0, 839, 839, 1342, 1678, 1678, 1678, 1678, 2098, 2517]],
  [['ICN-DAD'], [0, 925, 925, 1479, 1849, 1849, 1849, 1849, 2311, 2774]],
  [['ICN-CXR'], [0, 1020, 1020, 1631, 2039, 2039, 2039, 2039, 2549, 3059]],
  [['ICN-LAX'], [0, 2998, 2998, 4796, 5995, 5995, 5995, 5995, 7494, 8993]],
];
const ROUTE = new Map();
for (const [keys, row] of ROUTES) for (const k of keys) ROUTE.set(k, row);
const routeRow = (a, b) => ROUTE.get(`${a}-${b}`) || ROUTE.get(`${b}-${a}`) || null;
// 표에 없는 노선: 정상 운임 기준 마일 대비 비율로 추정
const PCT = [0, 50, 50, 80, 100, 100, 100, 100, 125, 150];
// 예약 클래스를 모를 때 좌석 등급으로 잡는 열
const CABIN_COL = { Y: 4, W: 4, C: 6, F: 6 };

export const isParata = (airline) => String(airline || '').toUpperCase() === 'WE';
export const isPA = (f) => f.program === PA_PROGRAM;
export const paRouteKnown = (f) => !!routeRow(f.from, f.to);

export const paClassKnown = (cls) => COL[String(cls || '').toUpperCase()] != null;
export const paClassCabin = (cls) => (COL[String(cls || '').toUpperCase()] >= 6 ? 'C' : 'Y');

// 한 편의 적립 마일. 반환 { mi, est, why, excluded }
// 예약 클래스로 정해지는 적립률(%) — 슬라이더 기본값
export function paClassRate(f) {
  const col = COL[String(f.cls || '').toUpperCase()];
  const c = col ?? CABIN_COL[f.cabin || 'Y'] ?? 4;
  const row = routeRow(f.from, f.to);
  if (row) return Math.round((row[c] / row[5]) * 100);
  return PCT[c];
}
export function paMilesFor(f) {
  if (f.award) return { mi: 0, est: false, why: t('pa.why.award'), excluded: true };
  // rateFixed: 저장된 적립률로 계산. 적립표에 있는 비율이면 표의 마일을 그대로 씀
  if (f.rateFixed && f.rate != null && f.rate !== '') {
    const row = routeRow(f.from, f.to);
    const r = +f.rate;
    const base = row ? row[5] : Math.round(+f.baseMiles || 0);
    const hit = row ? row.find((x) => Math.round((x / row[5]) * 100) === r) : null;
    const cls = String(f.cls || '').toUpperCase();
    const known = COL[cls] != null;
    const why = known && row && paClassRate(f) === r ? (r ? t('pa.why.table', { c: cls }) : t('pa.why.excluded', { c: cls })) : t('pa.why.rate', { n: nf(base), r });
    return { mi: hit ?? Math.floor((base * r) / 100), est: !row || (!known && !f.rateSrc), why, excluded: !r };
  }
  // 적립률을 직접 고른 경우: 정상 운임(100%) 마일 × 적립률
  if (f.paManual && f.rate != null && f.rate !== '') {
    const row = routeRow(f.from, f.to);
    const base = row ? row[5] : Math.round(+f.baseMiles || 0);
    const r = +f.rate;
    return { mi: Math.floor((base * r) / 100), est: !row, why: t('pa.why.manual', { n: nf(base), r }), excluded: !r };
  }
  const cls = String(f.cls || '').toUpperCase();
  const col = COL[cls];
  if (cls && col == null) return { mi: 0, est: true, why: t('pa.why.unknownCls', { c: cls }), excluded: false };
  const c = col ?? CABIN_COL[f.cabin || 'Y'] ?? 4;
  const row = routeRow(f.from, f.to);
  if (row) {
    const mi = row[c];
    return { mi, est: col == null, why: mi ? t('pa.why.table', { c: cls || t('pa.noCls') }) : t('pa.why.excluded', { c: cls }), excluded: !mi };
  }
  const base = Math.round(+f.baseMiles || 0);
  const mi = Math.floor((base * PCT[c]) / 100);
  return { mi, est: true, why: t('pa.why.guess', { n: nf(base), r: PCT[c] }), excluded: !mi && col != null };
}

const addYears = (d, n) => `${+d.slice(0, 4) + n}${d.slice(4)}`;
export const paExpiry = (f) => addYears(f.date, 3);

// 적립 요약: 올해 적립, 보유 예상(유효기간 안), 1년 안에 소멸 예정
export function paSummary(flights, today) {
  const year = today.slice(0, 4);
  const yearEnd = addYears(today, 1);
  const rows = [];
  let yearConf = 0, yearPlan = 0, balance = 0, plan = 0, expiring = 0, nextExp = null, est = 0;
  for (const f of flights) {
    if (!isPA(f)) continue;
    const r = paMilesFor(f);
    const past = f.date < today;
    const exp = paExpiry(f);
    if (r.est) est++;
    rows.push({ f, ...r, past, exp });
    if (f.date.slice(0, 4) === year) {
      if (past) yearConf += r.mi;
      else yearPlan += r.mi;
    }
    if (!past) { plan += r.mi; continue; }
    if (exp <= today) continue;
    balance += r.mi;
    if (exp <= yearEnd && r.mi) {
      expiring += r.mi;
      if (!nextExp || exp < nextExp) nextExp = exp;
    }
  }
  rows.sort((a, b) => b.f.date.localeCompare(a.f.date));
  return { year, rows, yearConf, yearPlan, balance, plan, expiring, nextExp, est, count: rows.length };
}
