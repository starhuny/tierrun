// 편명으로 출발·도착 찾기
//  출발·도착 공항만 채움 (시각은 사용자가 직접 입력)
//  1) 내가 전에 넣은 같은 편명
//  2) 대한항공·아시아나 편명표 (schedule-data.js, 앱에 들어 있음)
//  3) 공용 기록 (편명·출발·도착 공항만, 누가·언제 탔는지는 없음)
//  4) 이 기기에 저장된 지난 조회 결과
//  5) 서버 /api/flight (AeroDataBox 실제 운항 정보 → 없으면 AI 추정)
//  아티팩트 버전은 Claude(sample)로 추정
import { t, getLang } from './i18n.js';
import { aiFill } from './ai.js';
import { knownLegs, viaOf } from './stops.js';

const CACHE_KEY = 'tierrun:flightLookup:v1';
const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; }
};
const writeCache = (k, v) => {
  try {
    const c = readCache();
    c[k] = { ...v, t: Date.now() };
    const keys = Object.keys(c).sort((a, b) => c[b].t - c[a].t).slice(0, 200);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(keys.map((x) => [x, c[x]]))));
  } catch { /* 저장 공간 없음 */ }
};

export const normNo = (n) => String(n || '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');

// 공용 기록 { r: { 'ICN-NRT': 3, ... } } → 많이 저장된 구간 (경유편이면 이어지는 순서로)
export function sharedLegs(doc) {
  const e = Object.entries(doc?.r || {}).filter(([k, n]) => /^[A-Z]{3}-[A-Z]{3}$/.test(k) && +n > 0).sort((a, b) => b[1] - a[1]);
  if (!e.length) return [];
  const top = e[0][1];
  const legs = e.filter(([, n]) => n >= Math.max(1, top / 2)).map(([k]) => ({ from: k.slice(0, 3), to: k.slice(4) }));
  // 이어지는 구간이면 순서대로 (ICN-NRT, NRT-HNL)
  const start = legs.find((l) => !legs.some((m) => m.to === l.from)) || legs[0];
  const out = [start];
  while (out.length < legs.length) {
    const nx = legs.find((l) => !out.includes(l) && l.from === out.at(-1).to) || legs.find((l) => !out.includes(l));
    out.push(nx);
  }
  return out;
}
// 공용 기록 시각: tm['LAX-ICN'] = '1150|1735|1|20261224' (출발|도착|도착일 차이|그 항공편 날짜)
const hm = (s) => (/^\d{2}:\d{2}$/.test(s || '') ? s.replace(':', '') : '');
const unhm = (s) => (/^\d{4}$/.test(s || '') ? `${s.slice(0, 2)}:${s.slice(2)}` : '');
export function encodeTimes(f) {
  const d = hm(f.dep), a = hm(f.arr);
  if (!d && !a) return '';
  return [d, a, a ? String(+f.arrOffset || 0) : '', String(f.date || '').replace(/-/g, '')].join('|');
}
export function decodeTimes(v) {
  const [d, a, o, dt] = String(v || '').split('|');
  const dep = unhm(d), arr = unhm(a);
  if (!dep && !arr) return null;
  return { dep, arr, arrOffset: arr && o !== '' && o != null && !Number.isNaN(+o) ? +o : null, date: /^\d{8}$/.test(dt || '') ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6)}` : '' };
}
export const sharedTimes = (doc, from, to) => decodeTimes(doc?.tm?.[`${from}-${to}`]);
// 두 시각이 15분 안쪽이면 같은 스케줄로 봄
const toMin = (s) => (/^\d{2}:\d{2}$/.test(s || '') ? +s.slice(0, 2) * 60 + +s.slice(3) : null);
export function nearTime(a, b, tol = 15) {
  const x = toMin(a), y = toMin(b);
  if (x == null || y == null) return false;
  const d = Math.abs(x - y);
  return Math.min(d, 1440 - d) <= tol;
}
// 글에 실제로 적힌 시각들 (HH:MM 24시간으로). AI가 지어낸 시각을 거르는 데 씀
export function timesInText(text) {
  const out = new Set();
  const add = (h, m, ap) => {
    h = +h; m = +m;
    if (ap && /pm|오후/i.test(ap) && h < 12) h += 12;
    if (ap && /am|오전/i.test(ap) && h === 12) h = 0;
    if (h < 24 && m < 60) out.add(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  };
  const str = String(text || '');
  for (const x of str.matchAll(/(오전|오후)\s*(\d{1,2})[:시]\s*(\d{2})/g)) add(x[2], x[3], x[1]);
  for (const x of str.matchAll(/(\d{1,2}):(\d{2})\s*(am|pm)?/gi)) add(x[1], x[2], x[3]);
  for (const x of str.matchAll(/(\d{1,2})시\s*(\d{1,2})분/g)) add(x[1], x[2]);
  return out;
}
// 보탤 시각 고르기: list = [[ 'LAX-ICN', { v, date } ]]
//  이미 더 최근 날짜로 저장돼 있으면 건너뛰고, 내 쪽에 없는 시각(예: 해외 출발)은 저장돼 있던 값을 살림
export function timesToWrite(doc, list) {
  const out = {};
  for (const [r, x] of list) {
    if (doc?.tm?.[r] === x.v) continue;
    const cur = sharedTimes(doc, r.slice(0, 3), r.slice(4));
    if (cur?.date && cur.date > x.date) continue;
    const mine = decodeTimes(x.v);
    if (!mine) continue;
    const v = encodeTimes({ dep: mine.dep || cur?.dep || '', arr: mine.arr || cur?.arr || '', arrOffset: mine.arr ? mine.arrOffset : cur?.arrOffset, date: x.date });
    if (v && v !== doc?.tm?.[r]) out[r] = v;
  }
  return out;
}
// 공용 기록에서 시각 (3초 안에 안 오면 없음)
export async function fetchSharedTimes(shared, { airline, flightNo, from, to }) {
  const code = `${String(airline || '').toUpperCase()}${normNo(flightNo)}`;
  if (!shared || !/^[A-Z0-9]{2}\d{1,4}$/.test(code) || !from || !to) return null;
  try {
    const doc = await Promise.race([shared.get(code), new Promise((r) => setTimeout(() => r(null), 3000))]);
    return sharedTimes(doc, from, to);
  } catch {
    return null;
  }
}

// 대한항공·아시아나 편명표 (처음 쓸 때 불러와 기억)
let schedule = null;
async function scheduleLegs(code, no) {
  if (code !== 'KE' && code !== 'OZ') return [];
  if (!schedule) {
    const { SCHEDULE_RAW } = await import('./schedule-data.js');
    schedule = new Map();
    for (const line of SCHEDULE_RAW.split('\n')) {
      const [c, rest] = line.split('|');
      for (const it of rest.split(',')) {
        const [n, r] = it.split(':');
        schedule.set(`${c}${n}`, r);
      }
    }
  }
  const r = schedule.get(`${code}${no}`);
  if (!r) return [];
  const aps = r.split('-');
  return aps.slice(1).map((to, i) => ({ from: aps[i], to }));
}

const friendly = (m) => (m && getLang() === 'ko' && /[가-힣]/.test(m) ? m : t('lk.fail'));

export async function lookupFlight({ airline, flightNo, date }, myFlights = [], shared = null) {
  const code = String(airline || '').toUpperCase();
  const no = normNo(flightNo);
  if (code.length !== 2 || !no) throw new Error(t('ff.lkNeed'));

  // 1) 내 기록
  const mine = myFlights
    .filter((f) => String(f.airline).toUpperCase() === code && normNo(f.flightNo) === no && f.from && f.to)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (mine.length) {
    const seen = new Set();
    const legs = mine
      .filter((f) => (seen.has(f.from + f.to) ? false : seen.add(f.from + f.to)))
      .map((f) => ({ from: f.from, to: f.to, via: viaOf(f) }));
    return { source: 'mine', legs };
  }

  // 확인된 기착편
  const stop = knownLegs(code, no);
  if (stop.length) return { source: 'known', legs: stop };

  // 2) 대한항공·아시아나 편명표
  const sch = await scheduleLegs(code, no);
  if (sch.length) return { source: 'schedule', legs: sch };

  // 3) 공용 기록 (3초 안에 안 오면 건너뜀)
  if (shared) {
    try {
      const doc = await Promise.race([shared.get(code + no), new Promise((r) => setTimeout(() => r(null), 3000))]);
      const legs = sharedLegs(doc);
      if (legs.length) return { source: 'shared', legs };
    } catch { /* 권한·네트워크 문제면 다음 방법으로 */ }
  }

  // 4) 이 기기 캐시 (14일)
  const key = `${code}${no}|${date || ''}`;
  const hit = readCache()[key];
  if (hit && Date.now() - hit.t < 14 * 86400000 && hit.legs?.length) return { source: hit.source, legs: hit.legs, note: hit.note };

  // 5) 서버 또는 AI
  let r;
  if (import.meta.env.VITE_TARGET === 'artifact') {
    const j = await aiFill({ text: `${code}${no} ${date || ''} 편명만 있어. 정기 스케줄로 출발·도착 공항만 채워줘(시각은 비워 둬). 경유편이면 구간을 모두.`, segments: [{ airline: code, flightNo: no, date }], today: date || '' });
    r = { source: 'ai', legs: (j?.segments || []).filter((s) => s.from && s.to).map((s) => ({ from: s.from, to: s.to })), note: j?.notes || '' };
  } else {
    const q = new URLSearchParams({ airline: code, no, ...(date ? { date } : {}) });
    const res = await fetch(`/api/flight?${q}`);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 404 ? t('lk.noServer') : friendly(d.error));
    r = d;
  }
  if (r.legs?.length) writeCache(key, r);
  return r;
}

export const LOOKUP_SOURCE = { shared: '' };
for (const k of ['mine', 'schedule', 'live', 'ai']) Object.defineProperty(LOOKUP_SOURCE, k, { get: () => t(`lk.src.${k}`), enumerable: true });

// 대한항공·아시아나 정기편 시각 (/api/schedule, 한국 공항 공개 운항 스케줄)
//  → { dep, arr, arrOffset } 또는 null (키가 없거나 못 찾으면)
export async function fetchTimes({ airline, flightNo, date, from, to }) {
  const code = String(airline || '').toUpperCase();
  const no = normNo(flightNo);
  if (!['KE', 'OZ'].includes(code) || !no || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^[A-Z]{3}$/.test(from || '') || !/^[A-Z]{3}$/.test(to || '')) return null;
  if (import.meta.env.VITE_TARGET === 'artifact') return null;
  try {
    const r = await fetch(`/api/schedule?${new URLSearchParams({ airline: code, no, date, from, to })}`);
    if (!r.ok) return null;
    const d = await r.json();
    return d.found ? { dep: d.dep || '', arr: d.arr || '', arrOffset: d.arrOffset } : null;
  } catch {
    return null;
  }
}
