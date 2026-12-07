// 올해의 마일런 (12월 한정 이벤트)
// 기간: 전년 12월 1일 ~ 올해 11월 30일, 이미 탄 항공편·숙박만
import { earnedMiles, flightCost, cabinOf, gcMiles } from './core.js';
import { findAirport } from './airports.js';
import { AIRLINE } from './skypass.js';
import { stayNights, isBonusStay } from './accor.js';

// 12월이면 그 해 이벤트 연도, 아니면 null
export const eventYear = (today) => (String(today).slice(5, 7) === '12' ? +String(today).slice(0, 4) : null);
export const periodOf = (yr) => ({ from: `${yr - 1}-12-01`, to: `${yr}-11-30` });

// 단가 1등 자격: 운임을 넣은 스카이패스 적립 1만 마일 이상
export const CPM_MIN_MILES = 10000;
const EARTH_MI = 24901;

export const CATEGORIES = [
  { id: 'miles', icon: 'medal', title: '마일량', desc: '스카이패스 적립 마일', unit: '마일', better: 'max' },
  { id: 'cpm', icon: 'won', title: '단가', desc: '1마일당 가장 싸게 쌓은 사람', unit: '원/마일', better: 'min', note: `운임을 넣은 적립 ${CPM_MIN_MILES.toLocaleString('ko-KR')}마일 이상` },
  { id: 'biz', icon: 'seat', title: '비즈니스', desc: '비즈니스·퍼스트 탑승 횟수', unit: '회', better: 'max' },
  { id: 'spend', icon: 'won', title: '지출 금액', desc: '항공권에 쓴 돈', unit: '원', better: 'max' },
  { id: 'flights', icon: 'plane', title: '비행 횟수', desc: '탑승한 구간 수', unit: '편', better: 'max' },
  { id: 'dist', icon: 'globe', title: '비행 거리', desc: '날아간 거리', unit: '마일', better: 'max' },
  { id: 'airports', icon: 'pin', title: '공항', desc: '가 본 공항 수', unit: '곳', better: 'max' },
];
export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const dist = (f) => +f.baseMiles || gcMiles(f.from, f.to) || 0;
const tally = (keys) => {
  const m = new Map();
  for (const k of keys) if (k) m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
};

// 나의 한 해 정리
export function yearReview({ flights = [], trips = {}, stays = [], today, year }) {
  const { from, to } = periodOf(year);
  const inP = (d) => d >= from && d <= to && d < today;
  const fl = flights.filter((f) => inP(f.date));
  let spend = 0, priced = 0, keCost = 0, keMiles = 0, miles = 0, d = 0;
  for (const f of fl) {
    const c = flightCost(f, flights, trips);
    const m = f.program === 'AS' ? 0 : earnedMiles(f);
    miles += m;
    d += dist(f);
    if (c != null && c > 0) {
      spend += c;
      priced++;
      if (m > 0) { keCost += c; keMiles += m; }
    }
  }
  const airports = new Set(fl.flatMap((f) => [f.from, f.to]).filter(Boolean));
  const countries = new Set([...airports].map((c) => findAirport(c)?.country).filter(Boolean));
  const biz = fl.filter((f) => ['C', 'F'].includes(cabinOf(f))).length;
  const al = tally(fl.map((f) => String(f.airline || '').toUpperCase()));
  const rt = tally(fl.map((f) => (f.from && f.to ? [f.from, f.to].sort().join('-') : '')));
  const ap = tally(fl.flatMap((f) => [f.from, f.to]));
  const ac = tally(fl.map((f) => f.aircraft));
  const longest = fl.reduce((a, f) => (dist(f) > (a ? dist(a) : 0) ? f : a), null);
  const nights = stays.filter((s) => !isBonusStay(s) && inP(s.checkOut || s.checkIn)).reduce((a, s) => a + stayNights(s), 0);
  const months = tally(fl.map((f) => f.date.slice(0, 7)));
  return {
    year, from, to,
    flights: fl.length,
    dist: Math.round(d),
    laps: d / EARTH_MI,
    miles: Math.round(miles),
    spend: Math.round(spend),
    priced,
    cpm: keMiles > 0 ? keCost / keMiles : null,
    cpmMiles: Math.round(keMiles),
    biz,
    airports: airports.size,
    countries: countries.size,
    nights,
    topAirline: al[0] ? { code: al[0][0], name: AIRLINE[al[0][0]]?.name || al[0][0], count: al[0][1] } : null,
    topRoute: rt[0] && rt[0][1] > 1 ? { codes: rt[0][0].split('-'), count: rt[0][1] } : null,
    topAirport: ap[0] ? { code: ap[0][0], count: ap[0][1] } : null,
    topAircraft: ac[0] && ac[0][1] > 1 ? { name: ac[0][0], count: ac[0][1] } : null,
    busiestMonth: months[0] ? { ym: months[0][0], count: months[0][1] } : null,
    longest: longest ? { from: longest.from, to: longest.to, dist: Math.round(dist(longest)), airline: longest.airline, flightNo: longest.flightNo } : null,
  };
}

// 순위표에 올리는 숫자 (이름·노선 없음)
export function boardMetrics(r) {
  return {
    miles: r.miles,
    cpm: r.cpm != null && r.cpmMiles >= CPM_MIN_MILES ? Math.round(r.cpm * 10) / 10 : null,
    biz: r.biz,
    spend: r.spend,
    flights: r.flights,
    dist: r.dist,
    airports: r.airports,
  };
}

// 전체 순위표 → 부문별 1등 기록과 내가 1등인지
//  rows: [{ uid, m }]  (m = boardMetrics)
export function leaders(rows, myUid) {
  const out = {};
  for (const c of CATEGORIES) {
    const vals = rows.map((r) => ({ uid: r.uid, v: r.m?.[c.id] })).filter((x) => typeof x.v === 'number' && x.v > 0);
    if (!vals.length) { out[c.id] = null; continue; }
    const best = c.better === 'min' ? Math.min(...vals.map((x) => x.v)) : Math.max(...vals.map((x) => x.v));
    const top = vals.filter((x) => x.v === best);
    out[c.id] = { best, ties: top.length, meTop: top.some((x) => x.uid === myUid), n: vals.length };
  }
  return out;
}
