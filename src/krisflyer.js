// 싱가포르항공 크리스플라이어 (스타얼라이언스) Elite 마일 계산
// 기준: singaporeair.com KrisFlyer Elite 자격 페이지 (2026-12 확인)
// - Elite Silver 25,000 / Elite Gold 50,000 Elite 마일, 연속 12개월 안에 달성 → 12개월 유지
// - 등급 기간 안에 다시 25,000 / 50,000을 쌓으면 1년 연장
// - 싱가포르항공: 실제 비행 거리 × 예약 클래스 적립률
// - 스쿠트: 적립된 크리스플라이어 마일 1마일당 Elite 마일 2.5
// - 스타얼라이언스: 운항사 적립표의 적립률
// - 마일로만 산 항공권은 0, 등급·프로모션 보너스는 Elite 마일 아님
// - 비행 외(카드·쇼핑) Elite 마일은 기준의 20%까지만 (실버 5,000 · 골드 10,000)
// PPS Club, 마일스톤 보상은 아직 다루지 않음
import { t, tProps, getLang, nf } from './i18n.js';

export const KF_PROGRAM = 'SQ';

export const KF_TIERS = [
  { id: 'MEMBER', name: '크리스플라이어', en: 'KrisFlyer', em: 0, groundCap: 0, sa: '', bg: 'linear-gradient(135deg,#2a3f8f 0%,#1d2f6f 60%,#121f4d 100%)', ink: '#ffffff', gem: null },
  { id: 'SILVER', name: '엘리트 실버', en: 'Elite Silver', em: 25000, groundCap: 5000, sa: 'Star Silver', bg: 'linear-gradient(135deg,#eef0f3 0%,#d3d7dd 55%,#b9bec6 100%)', ink: '#14253a', gem: '#8a94a6' },
  { id: 'GOLD', name: '엘리트 골드', en: 'Elite Gold', em: 50000, groundCap: 10000, sa: 'Star Gold', bg: 'linear-gradient(135deg,#ecd9a8 0%,#d2b26c 55%,#b8924a 100%)', ink: '#2b1d07', gem: '#c9a227' },
];
for (const x of KF_TIERS) {
  const ko = x.name;
  tProps(x, { name: () => (getLang() === 'ko' ? ko : x.en) });
}
export const KF_TIER = Object.fromEntries(KF_TIERS.map((x) => [x.id, x]));

// 싱가포르항공 예약 클래스 → Elite 마일 적립률 (%)
const SQ_CLASS = {
  F: 200, A: 200,
  Z: 150, C: 150, J: 150, U: 125, D: 125,
  S: 125, T: 125, R: 100, L: 100, P: 100,
  Y: 100, B: 100, E: 100, M: 75, H: 75, W: 75,
  Q: 50, N: 50, V: 50, K: 50, G: 50,
};
// 스타얼라이언스 비즈니스 클래스 (공식 적립표에서 읽을 수 있었던 것만, 125%)
const PARTNER_BIZ = {
  CA: 'CDJZR', NZ: 'CDJZ', A3: 'ACDZ', OS: 'CDJ', SN: 'CDJZ', CM: 'CDJR', OU: 'CDZ', MS: 'CDJZ',
  ET: 'CDJ', HO: 'JCDAR', LO: 'CD', SA: 'CDJZP', TP: 'CDJZ', TG: 'CDJZ', TK: 'CDKZ', UA: 'CDJ',
};
// 표에 없을 때 좌석 등급으로 잡는 기본 적립률 (추정)
const CABIN_GUESS = { F: 150, C: 125, W: 100, Y: 50 };
const SCOOT_GUESS = { C: 25, W: 20, Y: 15, F: 25 };

export const isScoot = (airline) => String(airline || '').toUpperCase() === 'TR';
export const isSQ = (airline) => String(airline || '').toUpperCase() === 'SQ';

// 예약 클래스로 정해지는 적립률 (모르면 null)
export function kfClassRate(airline, cls) {
  const a = String(airline || '').toUpperCase();
  const c = String(cls || '').toUpperCase();
  if (!c) return null;
  if (a === 'SQ') return SQ_CLASS[c] ?? 0;
  if (PARTNER_BIZ[a]?.includes(c)) return 125;
  return null;
}
// 예약 클래스 → 좌석 등급 (모르면 null)
export function kfClassCabin(airline, cls) {
  const a = String(airline || '').toUpperCase();
  const c = String(cls || '').toUpperCase();
  if (!c) return null;
  if (a === 'SQ') return SQ_CLASS[c] == null ? null : 'FA'.includes(c) ? 'F' : 'ZCJUD'.includes(c) ? 'C' : 'STRLP'.includes(c) ? 'W' : 'Y';
  return PARTNER_BIZ[a]?.includes(c) ? 'C' : null;
}
// 새 항공편의 기본 적립률 (표 → 좌석 등급 추정)
export function kfDefaultRate(f) {
  const r = kfClassRate(f.airline, f.cls);
  if (r != null) return r;
  const cab = f.cabin || 'Y';
  return isScoot(f.airline) ? SCOOT_GUESS[cab] ?? 15 : CABIN_GUESS[cab] ?? 50;
}

// 한 편의 Elite 마일. 반환 { em, est, why }
// est = 예약 클래스 표로 확인하지 못한 값 (직접 고른 적립률 또는 좌석 등급 추정)
export function emFor(f) {
  const dist = Math.max(0, Math.round(+f.baseMiles || 0));
  if (f.award) return { em: 0, est: false, why: t('kf.why.award') };
  const tbl = kfClassRate(f.airline, f.cls);
  // rateFixed: 저장된 적립률을 그대로 씀 (예약 클래스 표는 추천만). 예전 기록은 표 값 우선
  const fixed = f.rateFixed && f.rate != null && f.rate !== '';
  const rate = fixed ? +f.rate : tbl ?? (f.rate == null || f.rate === '' ? kfDefaultRate(f) : +f.rate);
  const est = tbl == null || tbl !== rate;
  const kf = Math.floor((dist * rate) / 100);
  if (isScoot(f.airline)) {
    return { em: Math.floor(kf * 2.5), est, why: t('kf.why.scoot', { n: nf(dist), r: rate }) };
  }
  return { em: kf, est: !dist || est, why: t('kf.why.rate', { n: nf(dist), r: rate, c: f.cls ? ` (${String(f.cls).toUpperCase()})` : '' }) };
}
export const isKF = (f) => f.program === KF_PROGRAM;

// 날짜 계산 (YYYY-MM-DD)
const addMonths = (d, n) => {
  const [y, m, dd] = d.split('-').map(Number);
  const x = new Date(Date.UTC(y, m - 1 + n, dd));
  return x.toISOString().slice(0, 10);
};
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

// 집계 기간: 시작일부터 12개월 (등급 회원은 등급 받은 날, 일반 회원은 집계 시작일)
export function kfWindow(prog, today) {
  const start = prog?.since || today;
  return { start, end: addDays(addMonths(start, 12), -1) };
}

export const tierByEM = (em) => [...KF_TIERS].reverse().find((x) => em >= x.em) || KF_TIERS[0];
export const nextKfTier = (em) => KF_TIERS.find((x) => x.em > em) || null;

// 기간 안 Elite 마일 합계
// 입력한 Elite 마일(입력한 날까지)이 있으면 그 날 이전 항공편은 중복으로 보고 뺌
export function kfPeriod(prog, flights, today) {
  const { start, end } = kfWindow(prog, today);
  const inBase = prog?.emDate && +prog.em > 0;
  const base = inBase ? +prog.em : 0;
  const rows = [];
  let fly = 0, plan = 0, est = 0;
  for (const f of flights) {
    if (!isKF(f) || f.date < start || f.date > end) continue;
    if (inBase && f.date <= prog.emDate) continue;
    const r = emFor(f);
    const past = f.date < today;
    if (past) fly += r.em;
    else plan += r.em;
    if (r.est) est++;
    rows.push({ f, ...r, past });
  }
  rows.sort((a, b) => a.f.date.localeCompare(b.f.date));
  return { start, end, base, fly, plan, rows, est, ground: Math.max(0, +prog?.ground || 0) };
}

// 등급별 합계: 비행 Elite 마일 + 비행 외 Elite 마일(그 등급 상한까지)
const totalFor = (p, tier, fly) => fly + Math.min(p.ground, tier.groundCap);
const reached = (p, fly) => [...KF_TIERS].reverse().find((x) => totalFor(p, x, fly) >= x.em) || KF_TIERS[0];

// 진행 상황 요약 (카드·띠·등급 화면용)
export function kfSummary(prog, flights, today) {
  const p = kfPeriod(prog, flights, today);
  const held = KF_TIER[prog?.tier] || KF_TIERS[0];
  const flyConf = p.base + p.fly;
  const flyAll = flyConf + p.plan;
  const earned = reached(p, flyConf);
  // 지금 등급을 아직 못 채웠으면 목표는 '지금 등급 유지', 채웠으면 그 위 등급
  const next = held.em && earned.em < held.em ? held : KF_TIERS.find((x) => x.em > earned.em) || null;
  const basis = next || KF_TIERS[KF_TIERS.length - 1];
  const conf = totalFor(p, basis, flyConf);
  const all = totalFor(p, basis, flyAll);
  const retain = !!(next && held.em && next.em <= held.em);
  return {
    ...p,
    held,
    conf,
    all,
    groundUsed: conf - flyConf,
    next,
    goal: next ? (retain ? t('kf.retain', { name: next.name }) : next.name) : '',
    retain,
    rem: next ? Math.max(0, next.em - conf) : 0,
    remPlan: next ? Math.max(0, next.em - all) : 0,
    earned,
    earnedPlan: reached(p, flyAll),
  };
}
