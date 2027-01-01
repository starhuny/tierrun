import { geoDistance } from 'd3-geo';
import { findAirport } from './airports.js';
import { KE_ROUTE_MILES, KE_CLASS_RATES, AIRLINE, DEFAULT_RULES, cabinFromClass } from './skypass.js';
import { spFor, methodFor } from './alaska.js';
import { emFor } from './krisflyer.js';
import { paMilesFor } from './parata.js';
import { t, getLang, locale, dateLabel } from './i18n.js';

/* ───────── 날짜·숫자 ───────── */
export const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const parseISO = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
const WD = ['일', '월', '화', '수', '목', '금', '토'];
export function fmtDate(s, { year = 'auto', weekday = true } = {}) {
  if (!s) return '';
  const d = parseISO(s);
  const showYear = year === true || (year === 'auto' && d.getFullYear() !== new Date().getFullYear());
  if (getLang() !== 'ko') return dateLabel(d, { year: showYear, weekday });
  return `${showYear ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월 ${d.getDate()}일${weekday ? ` (${WD[d.getDay()]})` : ''}`;
}
export const fmtDot = (s) => (s ? s.replaceAll('-', '.') : '');
export const fmtNum = (n) => (n == null || Number.isNaN(n) ? '–' : Math.round(n).toLocaleString(locale()));
export const fmtWon = (n) => (n == null || Number.isNaN(n) ? '–' : '₩' + Math.round(n).toLocaleString('ko-KR'));
export function fmtWonShort(n) {
  if (n == null || Number.isNaN(n)) return '–';
  if (getLang() === 'ja') return n >= 1e8 ? `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}億ウォン` : n >= 1e4 ? `${Math.round(n / 1e4).toLocaleString('ja-JP')}万ウォン` : `${Math.round(n).toLocaleString('ja-JP')}ウォン`;
  if (getLang() !== 'ko') return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'KRW', notation: 'compact', maximumFractionDigits: 1 }).format(n);
  if (n >= 1e8) return `${(n / 1e8).toFixed(n >= 1e9 ? 0 : 1).replace(/\.0$/, '')}억원`;
  if (n >= 1e4) return `${Math.round(n / 1e4).toLocaleString('ko-KR')}만원`;
  return `${Math.round(n).toLocaleString('ko-KR')}원`;
}
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

/* ───────── 거리·마일 ───────── */
const EARTH_MI = 3958.8;
export function gcMiles(from, to) {
  const a = findAirport(from), b = findAirport(to);
  if (!a || !b) return null;
  return Math.round(geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_MI);
}
// 국내선: 출발·기착·도착이 모두 같은 나라 (화면 표시용. 대한항공 국내선 적립 규칙은 isDomesticKR)
export function isDomestic(...codes) {
  const US = { PR: 'US', VI: 'US' }; // 푸에르토리코·미국령 버진아일랜드는 미국 국내선
  const c = codes.filter(Boolean).map((x) => findAirport(x)?.country).map((x) => US[x] || x);
  return c.length > 1 && !!c[0] && c.every((x) => x === c[0]);
}
export const isDomesticKR = (from, to) => findAirport(from)?.country === 'KR' && findAirport(to)?.country === 'KR';

// 구간 마일: 대한항공 운항 + 공식 표에 있으면 표, 아니면 대권거리
export function baseMilesFor(airline, from, to) {
  if (!from || !to) return { miles: null, source: null };
  const key = `${from}-${to}`;
  if (airline === 'KE' && KE_ROUTE_MILES.has(key)) return { miles: KE_ROUTE_MILES.get(key), source: 'ke' };
  if (KE_ROUTE_MILES.has(key) && airline !== 'KE') {
    // 타사 운항편은 대권거리 기준이 원칙이지만 같은 구간이면 참고값으로 표 사용
    const gc = gcMiles(from, to);
    return { miles: gc ?? KE_ROUTE_MILES.get(key), source: 'gc' };
  }
  const gc = gcMiles(from, to);
  return { miles: gc, source: gc != null ? 'gc' : null };
}
export const SOURCE_LABEL = {};
for (const k of ['ke', 'gc', 'ai', 'manual']) Object.defineProperty(SOURCE_LABEL, k, { get: () => t(`src.${k}`), enumerable: true });
export const sourceLabel = (k) => SOURCE_LABEL[k] || t('src.manual');

export function keClassRate(cls, from, to) {
  if (!cls) return null;
  const tbl = isDomesticKR(from, to) ? KE_CLASS_RATES.dom : KE_CLASS_RATES.intl;
  const r = tbl[String(cls).toUpperCase()];
  return r == null ? null : r;
}

export const cabinOf = (f) => f.cabin || (f.airline === 'KE' && f.cls ? cabinFromClass(f.cls) : null) || 'Y';

export const defaultCredit = (airline) => AIRLINE[String(airline || '').toUpperCase()]?.credit || 'NONE';

export function earnedMiles(f) {
  if (f.milesOverride != null && f.milesOverride !== '') return Math.max(0, Math.round(+f.milesOverride));
  if (f.credit === 'NONE') return 0;
  const base = +f.baseMiles || 0;
  const rate = f.rate == null ? 100 : +f.rate;
  return Math.floor((base * rate) / 100);
}
export function flightPoints(f) {
  if (f.credit !== 'KE') return 0;
  if (earnedMiles(f) <= 0) return 0;
  return isDomesticKR(f.from, f.to) ? 1 : 2;
}
export const isPast = (f, today) => f.date < today;

/* ───────── 여정·비용 ───────── */
// 단가 계산 단위: 스카이패스 편은 적립 마일, 알래스카 편은 상태포인트(SP)
export const unitsOf = (f, asProg) => (f.program === 'AS' ? spFor(f, methodFor(asProg, f.date)).sp : f.program === 'SQ' ? emFor(f).em : f.program === 'WE' ? paMilesFor(f).mi : earnedMiles(f));
export function sortFlights(list) {
  return [...list].sort((a, b) => (a.date + (a.dep || '99')).localeCompare(b.date + (b.dep || '99')));
}
export function tripFlights(flights, tripId) {
  return sortFlights(flights.filter((f) => f.tripId === tripId));
}
// 항공편별 비용: 묶음 총액이면 적립 마일(알래스카는 상태포인트) 비율로 배분
export function flightCost(f, flights, trips, asProg) {
  const trip = f.tripId && trips[f.tripId];
  if (trip && trip.priceMode === 'total') {
    if (trip.price == null || trip.price === '') return null;
    const group = flights.filter((x) => x.tripId === f.tripId);
    const sum = group.reduce((s, x) => s + unitsOf(x, asProg), 0);
    const share = sum > 0 ? unitsOf(f, asProg) / sum : 1 / group.length;
    return +trip.price * share;
  }
  return f.price == null || f.price === '' ? null : +f.price;
}
// mode: 'KE' 스카이패스 마일당 단가 · 'AS' 알래스카 포인트당 단가 (miles 필드는 그 단위의 합)
export function costStats(flights, trips, { mode = 'KE', asProg } = {}) {
  let cost = 0, miles = 0, counted = 0;
  const byTrip = new Map();
  const units = (f) => (mode === 'AS' ? unitsOf(f, asProg) : earnedMiles(f));
  for (const f of flights) {
    if (mode === 'AS' ? f.program !== 'AS' : f.program && f.program !== 'KE') continue;
    const c = flightCost(f, flights, trips, asProg);
    const key = f.tripId || f.id;
    if (!byTrip.has(key)) byTrip.set(key, { id: key, trip: trips[f.tripId] || null, flights: [], cost: 0, miles: 0, priced: true });
    const g = byTrip.get(key);
    g.flights.push(f);
    g.miles += units(f);
    if (c == null) g.priced = false;
    else g.cost += c;
    if (c != null && (mode === 'AS' || f.credit !== 'NONE')) {
      cost += c;
      miles += units(f);
      counted++;
    }
  }
  const groups = [...byTrip.values()].map((g) => ({
    ...g,
    flights: sortFlights(g.flights),
    perMile: g.priced && g.miles > 0 ? g.cost / g.miles : null,
  }));
  groups.sort((a, b) => (a.flights[0]?.date || '').localeCompare(b.flights[0]?.date || ''));
  return { cost, miles, counted, perMile: miles > 0 ? cost / miles : null, groups };
}

export function layover(prev, next) {
  if (!prev || !next || prev.to !== next.from) return null;
  if (prev.arr && next.dep) {
    const a = parseISO(addDays(prev.date, +prev.arrOffset || 0));
    const [ah, am] = prev.arr.split(':').map(Number);
    a.setHours(ah, am);
    const b = parseISO(next.date);
    const [bh, bm] = next.dep.split(':').map(Number);
    b.setHours(bh, bm);
    const min = Math.round((b - a) / 60000);
    if (min < 0) return null;
    return { minutes: min };
  }
  return { days: daysBetween(prev.date, next.date) };
}
export function fmtDuration(min) {
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d) return t('dur.dh', { d, h });
  if (h) return m ? t('dur.hm', { h, m }) : t('dur.h', { h });
  return t('dur.m', { m });
}

/* ───────── 등급 계산 ───────── */
// 등급별로 설정 화면에서 받는 실적 칸
export const BASE_KEYS = {
  SKYPASS: ['lifeKE', 'lifeST', 'lifeOT', 'lifePts'],
  MC: ['preKE', 'preOZ', 'perKE', 'perST', 'perOT', 'perPts'],
  MCS: ['preKE', 'preOZ', 'perKE', 'perST', 'perOT', 'perPts'],
  MCP: ['lifeKE', 'lifeOZ'],
  MM: [],
};
// 입력한 실적 숫자가 있을 때만 그 날짜 이전 항공편을 중복으로 보고 뺌
export function baselineDate(profile) {
  if (!profile?.baseDate) return '';
  const b = profile.base || {};
  const keys = [...(BASE_KEYS[profile.tier || 'SKYPASS'] || []), ...((profile.tier === 'MC' || profile.tier === 'MCS') && b.preKE == null ? ['lifeKE'] : [])];
  return keys.some((k) => +b[k] > 0) ? profile.baseDate : '';
}
export function mergeRules(r) {
  const out = {};
  for (const k of Object.keys(DEFAULT_RULES)) out[k] = { ...DEFAULT_RULES[k], ...(r?.[k] || {}) };
  return out;
}
const zero = () => ({ ke: 0, st: 0, ot: 0, oz: 0, pts: 0 });
const KEY = { KE: 'ke', ST: 'st', OT: 'ot' };

export function tally(profile, flights, today) {
  const b = profile?.base || {};
  const n = (k) => +b[k] || 0;
  const tier = profile?.tier || 'SKYPASS';
  const life = { conf: zero(), plan: zero() };
  const period = { conf: zero(), plan: zero() };
  // 입력한 숫자는 baseDate(입력한 날) 기준 실적이라, 등급 시작일이 그보다 뒤면 기간 실적이 될 수 없음
  // (예: 11.22에 입력, 셀렉트 시작 12.17 → 입력 숫자는 평생 누적에만)
  const periodic = tier === 'MC' || tier === 'MCS';
  const startsLater = periodic && profile?.periodStart && profile.periodStart > (profile?.baseDate || today);
  period.conf = startsLater ? zero() : { ke: n('perKE'), st: n('perST'), ot: n('perOT'), oz: 0, pts: n('perPts') };
  if ((tier === 'MC' || tier === 'MCS') && b.preKE != null) {
    // 평생 = 등급 시작일 이전 누적(대한항공·스카이팀 + 아시아나 탑승) + 시작일 이후 실적
    // ① 숫자는 평생 누적(프리미엄·밀리언 마일러)에만 쓰고, 유지·셀렉트 기간 실적에는 넣지 않음
    life.conf = { ke: n('preKE') + n('perKE'), st: n('perST'), ot: n('perOT'), oz: n('preOZ'), pts: n('perPts') };
  } else {
    life.conf = { ke: n('lifeKE'), st: n('lifeST'), ot: n('lifeOT'), oz: n('lifeOZ'), pts: n('lifePts') };
  }
  const baseDate = baselineDate(profile);
  const ps = profile?.periodStart || '0000-00-00';
  const pe = profile?.periodEnd || '9999-12-31';
  const counted = [];
  for (const f of flights) {
    const k = KEY[f.credit];
    if (!k) continue;
    if (baseDate && f.date <= baseDate) continue;
    const e = earnedMiles(f), p = flightPoints(f);
    const w = isPast(f, today) ? 'conf' : 'plan';
    life[w][k] += e;
    life[w].pts += p;
    if (f.date >= ps && f.date <= pe) {
      period[w][k] += e;
      period[w].pts += p;
    }
    counted.push(f.id);
  }
  return { life, period, counted: new Set(counted) };
}

// part 생성기
const part = (label, conf, plan, target, unit = 'mi') => ({ label, conf, plan, target, unit });

function evalOption(o) {
  const parts = o.parts.map((p) => ({
    ...p,
    confPct: p.target ? Math.min(1, p.conf / p.target) : 1,
    allPct: p.target ? Math.min(1, (p.conf + p.plan) / p.target) : 1,
  }));
  const conf = Math.min(...parts.map((p) => p.confPct));
  const all = Math.min(...parts.map((p) => p.allPct));
  const remMi = Math.max(0, ...parts.filter((p) => p.unit === 'mi').map((p) => p.target - p.conf));
  const remMiPlan = Math.max(0, ...parts.filter((p) => p.unit === 'mi').map((p) => p.target - p.conf - p.plan));
  const remPt = Math.max(0, ...parts.filter((p) => p.unit === 'pt').map((p) => p.target - p.conf));
  const remPtPlan = Math.max(0, ...parts.filter((p) => p.unit === 'pt').map((p) => p.target - p.conf - p.plan));
  return { ...o, parts, conf, all, done: conf >= 1, doneWithPlan: all >= 1, remMi, remMiPlan, remPt, remPtPlan };
}
function goal(g) {
  const options = g.options.map(evalOption);
  let best = 0;
  options.forEach((o, i) => {
    const b = options[best];
    if (o.all > b.all + 1e-9 || (Math.abs(o.all - b.all) < 1e-9 && o.conf > b.conf)) best = i;
  });
  return { ...g, options, best, done: options.some((o) => o.done), doneWithPlan: options.some((o) => o.doneWithPlan) };
}

export function computeGoals(profile, flights, today) {
  const R = mergeRules(profile?.rules);
  const { life, period } = tally(profile, flights, today);
  const tier = profile?.tier || 'SKYPASS';
  const L = life.conf, Lp = life.plan, P = period.conf, Pp = period.plan;
  const deadline = profile?.periodEnd || null;
  const goals = [];

  if (tier === 'SKYPASS') {
    goals.push(goal({
      id: 'mcQualify', kind: 'qualify', target: 'MC', title: t('g.mcQualify'), scope: t('g.mcQualify.scope'),
      options: [
        { label: t('g.keAndPartners', { n: fmtNum(R.mcQualify.total) }), note: t('g.keMinNote', { n: fmtNum(R.mcQualify.keMin) }), parts: [
          part(t('g.partAll'), L.ke + L.st + L.ot, Lp.ke + Lp.st + Lp.ot, R.mcQualify.total),
          part(t('g.partKE'), L.ke, Lp.ke, R.mcQualify.keMin),
        ] },
        { label: t('g.kePts', { n: fmtNum(R.mcQualify.points) }), note: t('g.ptsNote'), parts: [part(t('g.partPts'), L.pts, Lp.pts, R.mcQualify.points, 'pt')] },
      ],
    }));
  }
  if (tier === 'MC') {
    goals.push(goal({
      id: 'select', kind: 'qualify', target: 'MCS', title: t('g.select'), scope: t('g.select.scope'), deadline,
      options: [
        { label: t('g.keSt', { n: fmtNum(R.select.miles) }), parts: [part(t('g.partKeSt'), P.ke + P.st, Pp.ke + Pp.st, R.select.miles)] },
        { label: t('g.kePts', { n: fmtNum(R.select.points) }), note: t('g.ptsNote'), parts: [part(t('g.partPts'), P.pts, Pp.pts, R.select.points, 'pt')] },
      ],
    }));
    goals.push(goal({
      id: 'mcRetain', kind: 'retain', target: 'MC', title: t('g.mcRetain'), scope: t('g.mcRetain.scope'), deadline,
      options: [
        { label: t('g.earnN', { n: fmtNum(R.mcRetain.total) }), note: t('g.keMinNote', { n: fmtNum(R.mcRetain.keMin) }), parts: [
          part(t('g.partAll'), P.ke + P.st + P.ot, Pp.ke + Pp.st + Pp.ot, R.mcRetain.total),
          part(t('g.partKE'), P.ke, Pp.ke, R.mcRetain.keMin),
        ] },
        { label: t('g.miPlusPts', { n: fmtNum(R.mcRetain.total2), p: R.mcRetain.points2 }), note: t('g.ptsFillNote'), parts: [
          part(t('g.partAll'), P.ke + P.st + P.ot, Pp.ke + Pp.st + Pp.ot, R.mcRetain.total2),
          part(t('g.partPts'), P.pts, Pp.pts, R.mcRetain.points2, 'pt'),
        ] },
        { label: t('g.ptsOnly', { n: R.mcRetain.points3 }), parts: [part(t('g.partPts'), P.pts, Pp.pts, R.mcRetain.points3, 'pt')] },
      ],
    }));
  }
  if (tier === 'MCS') {
    goals.push(goal({
      id: 'selectRetain', kind: 'retain', target: 'MCS', title: t('g.selectRetain'), scope: t('g.selectRetain.scope'), deadline, editable: true,
      options: [
        { label: t('g.keSt', { n: fmtNum(R.selectRetain.miles) }), parts: [part(t('g.partKeSt'), P.ke + P.st, Pp.ke + Pp.st, R.selectRetain.miles)] },
        { label: t('g.ptsOnly', { n: fmtNum(R.selectRetain.points) }), parts: [part(t('g.partPts'), P.pts, Pp.pts, R.selectRetain.points, 'pt')] },
      ],
    }));
  }
  if (tier !== 'MCP' && tier !== 'MM') {
    goals.push(goal({
      id: 'premium', kind: 'lifetime', target: 'MCP', title: t('g.premium'), scope: t('g.lifetimeScope'),
      options: [{ label: t('g.lifeKeSt', { n: fmtNum(R.premium.miles) }), note: L.oz ? t('g.ozIncl', { n: fmtNum(L.oz) }) : undefined, parts: [part(t('g.partLife'), L.ke + L.st + L.oz, Lp.ke + Lp.st, R.premium.miles)] }],
    }));
  }
  if (tier !== 'MM') {
    goals.push(goal({
      id: 'million', kind: 'lifetime', target: 'MM', title: t('g.million'), scope: t('g.lifetimeScope'),
      options: [{ label: t('g.lifeKeSt', { n: fmtNum(R.million.miles) }), note: L.oz ? t('g.ozIncl', { n: fmtNum(L.oz) }) : undefined, parts: [part(t('g.partLife'), L.ke + L.st + L.oz, Lp.ke + Lp.st, R.million.miles)] }],
    }));
  }
  // 셀렉트: 유지 기준을 탑승 완료 실적으로 채우기 전까지는 '셀렉트 유지'가 첫 목표, 확정되면 프리미엄
  const kept = goals.find((g) => g.id === 'selectRetain')?.done;
  const headlineId = { SKYPASS: 'mcQualify', MC: 'select', MCS: kept ? 'premium' : 'selectRetain', MCP: 'million', MM: null }[tier];
  const headline = goals.find((g) => g.id === headlineId) || null;
  return { goals, headline, life, period, rules: R };
}

// 같은 마일이 등급 목표에 얼마나 기여하는지
export function contributionOf(f, profile) {
  const e = earnedMiles(f);
  const p = flightPoints(f);
  const out = [];
  const bd = baselineDate(profile);
  if (f.credit === 'NONE' || (bd && f.date <= bd)) return { miles: e, points: p, rows: out, excluded: true };
  const R = mergeRules(profile?.rules);
  const inPeriod = (!profile?.periodStart || f.date >= profile.periodStart) && (!profile?.periodEnd || f.date <= profile.periodEnd);
  const tier = profile?.tier || 'SKYPASS';
  const keSt = f.credit === 'KE' || f.credit === 'ST';
  if (tier === 'SKYPASS') out.push({ label: t('g.mcQualify'), value: e, of: R.mcQualify.total });
  if (tier === 'MC' && inPeriod) {
    if (keSt) out.push({ label: t('g.selectUp'), value: e, of: R.select.miles });
    out.push({ label: t('g.mcRetain'), value: e, of: R.mcRetain.total });
  }
  if (tier === 'MCS' && inPeriod && keSt) out.push({ label: t('g.selectKeep'), value: e, of: R.selectRetain.miles });
  if (keSt && tier !== 'MCP' && tier !== 'MM') out.push({ label: t('g.premium'), value: e, of: R.premium.miles });
  if (keSt && tier !== 'MM') out.push({ label: t('g.million'), value: e, of: R.million.miles });
  return { miles: e, points: p, rows: out, excluded: false };
}
