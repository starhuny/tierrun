// Vercel 서버 함수: GET /api/schedule?airline=KE&no=17&date=2026-12-20&from=ICN&to=LAX
//   → { found, dep, arr, arrOffset, source }   (시각은 현지 시각 HH:MM, 알 수 없는 쪽은 '')
// 한국 공항 공개 운항 스케줄(공공데이터포털)로 대한항공·아시아나 정기편 시각을 찾음
//   - 인천공항: 인천국제공항공사 여객편 정기 운항 스케줄 (PaxFltSched) — 인천 쪽 시각
//   - 김포·김해·제주 등: 한국공항공사 항공기 운항 스케줄 (flight-schedule/dom·int)
//     국내선은 출발·도착 시각 모두, 국제선은 한국 공항 쪽 시각
// 환경 변수: DATA_GO_KR_KEY (공공데이터포털 일반 인증키, Decoding 값), 키가 하나 더 있으면 DATA_GO_KR_KEY2
// 같은 조회는 Vercel CDN에 하루 캐시 → 하루에 한 번 바뀐 스케줄 반영
export const config = { maxDuration: 20 };

const ICN_DEP = 'https://apis.data.go.kr/B551177/PaxFltSched/getPaxFltSchedDepartures';
const ICN_ARR = 'https://apis.data.go.kr/B551177/PaxFltSched/getPaxFltSchedArrivals';
const KAC_DOM = 'https://apis.data.go.kr/B551178/flight-schedule/dom';
const KAC_INT = 'https://apis.data.go.kr/B551178/flight-schedule/int';
// 한국공항공사 관할 공항
const KAC = new Set(['GMP', 'PUS', 'CJU', 'TAE', 'CJJ', 'KWJ', 'RSU', 'USN', 'KPO', 'MWX', 'YNY', 'WJU', 'HIN', 'KUV']);
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD_ICN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const H6 = 6 * 3600000;
const mem = new Map(); // url → { t, items }

const cell = (row, k) => {
  const v = row?.[k];
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const s = String(v).trim();
  return s === '-' ? '' : s;
};
const ymd = (s) => {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(s || ''));
  return m ? `${m[1]}${m[2]}${m[3]}` : '';
};
const hhmm = (s) => {
  const d = String(s || '').replace(/\D/g, '');
  const c = d.length === 3 ? `0${d}` : d.slice(-4);
  return /^\d{4}$/.test(c) ? `${c.slice(0, 2)}:${c.slice(2)}` : '';
};
// "KE017" · "KE17" · "KE 17" → "KE17"
const fno = (s) => {
  const m = /^([A-Z0-9]{2})\s*0*(\d{1,4})[A-Z]?$/i.exec(String(s || '').trim());
  return m ? `${m[1].toUpperCase()}${+m[2]}` : '';
};
function operates(row, date, first, last, days) {
  const a = ymd(cell(row, first)), b = ymd(cell(row, last)), d = ymd(date);
  if (!a || !b || d < a || d > b) return false;
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
  return cell(row, days[wd]).toUpperCase() === 'Y';
}

// 인증키가 둘이면 (DATA_GO_KR_KEY, DATA_GO_KR_KEY2) API마다 되는 키를 찾아 기억
const goodKey = new Map(); // url → 키 순번
async function page(u, keys, url) {
  const start = goodKey.get(url) || 0;
  let last;
  for (let i = 0; i < keys.length; i++) {
    const ki = (start + i) % keys.length;
    u.searchParams.set('serviceKey', keys[ki]);
    // 공공 API가 가끔 응답 없이 멈춰서 한 번 더 시도
    const r = await fetch(u, { signal: AbortSignal.timeout(7000) }).catch(() => fetch(u, { signal: AbortSignal.timeout(7000) }));
    const txt = await r.text();
    const keyErr = r.status === 401 || r.status === 403 || /SERVICE_KEY|SERVICE KEY/i.test(txt);
    if (r.ok && !txt.trimStart().startsWith('<')) { goodKey.set(url, ki); return txt; }
    last = new Error(`공공 API 응답 오류 (${r.status}${keyErr ? ', 인증키 확인 필요' : ''})`);
    if (!keyErr) break;
  }
  throw last;
}
async function items(url, query, keys) {
  const u = new URL(url);
  for (const [k, v] of Object.entries({ ...query, type: 'json', pageNo: '1', numOfRows: query.numOfRows || '1000' })) u.searchParams.set(k, v);
  const id = u.toString();
  const hit = mem.get(id);
  if (hit && Date.now() - hit.t < H6) return hit.items;
  const out = [];
  for (let pg = 1; pg <= 20; pg++) {
    u.searchParams.set('pageNo', String(pg));
    const txt = await page(u, keys, url);
    const j = JSON.parse(txt);
    const root = j?.response || j;
    const code = root?.header?.resultCode;
    if (code && !['00', '0', '03'].includes(String(code))) throw new Error(`공공 API 결과 코드 ${code}`);
    const body = root?.body || {};
    const raw = Array.isArray(body.items) ? body.items : body.items?.item;
    const list = raw == null || raw === '' ? [] : Array.isArray(raw) ? raw : [raw];
    out.push(...list);
    const total = +body.totalCount || out.length;
    if (!list.length || out.length >= total) break;
  }
  mem.set(id, { t: Date.now(), items: out });
  return out;
}

// 인천공항 정기 스케줄: 출발이면 인천 출발 시각, 도착이면 인천 도착 시각
async function icn(code, date, dir, other, key) {
  // airport = 상대 공항으로 좁혀서 받음 (전체 스케줄은 너무 커서 시간 초과)
  const list = await items(dir === 'dep' ? ICN_DEP : ICN_ARR, { numOfRows: '300', lang: 'K', ...(other ? { airport: other } : {}) }, key);
  const rows = list.filter((r) => fno(cell(r, 'flightid')) === code && operates(r, date, 'firstdate', 'lastdate', WD_ICN));
  const row = rows.find((r) => !other || cell(r, 'airportcode').toUpperCase() === other) || rows[0];
  return row ? { time: hhmm(cell(row, 'st')), other: cell(row, 'airportcode').toUpperCase() } : null;
}
// 한국공항공사 국내선: 출발·도착 시각
async function kacDom(code, date, from, to, key) {
  // numOfRows가 크면 빈 목록이 와서 100씩, 항공사·구간으로 좁혀 받음
  const list = await items(KAC_DOM, { _type: 'json', schDate: ymd(date), schDeptCityCode: from, schArrvCityCode: to, schAirLine: code.slice(0, 2), numOfRows: '100' }, key);
  const row = list.find((r) => fno(cell(r, 'domesticNum')) === code && (!to || cell(r, 'arrivalcityCode').toUpperCase() === to) && operates(r, date, 'domesticStdate', 'domesticEddate', WD.map((d) => `domestic${d}`)));
  return row ? { dep: hhmm(cell(row, 'domesticStartTime')), arr: hhmm(cell(row, 'domesticArrivalTime')) } : null;
}
// 한국공항공사 국제선: 한국 공항 쪽 시각
async function kacInt(code, date, home, dir, other, key) {
  const q = { _type: 'json', schDate: ymd(date), [dir === 'dep' ? 'schDeptCityCode' : 'schArrvCityCode']: home, schAirLine: code.slice(0, 2), numOfRows: '100' };
  const list = await items(KAC_INT, q, key);
  const want = dir === 'dep' ? /^(O|D|OUT|출발)$/i : /^(I|A|IN|도착)$/i;
  // airportCode·cityCode는 출발·도착 공항 (IN/OUT에 따라 어느 쪽이 한국인지가 바뀌어 둘 다 봄)
  const ends = (r) => [cell(r, 'airportCode').toUpperCase(), cell(r, 'cityCode').toUpperCase()];
  const row = list.find((r) => fno(cell(r, 'internationalNum')) === code && want.test(cell(r, 'internationalIoType')) && (!other || ends(r).includes(other)) && operates(r, date, 'internationalStdate', 'internationalEddate', WD.map((d) => `international${d}`)));
  return row ? { time: hhmm(cell(row, 'internationalTime')) } : null;
}

export default async function handler(req, res) {
  const airline = String(req.query.airline || '').toUpperCase();
  const no = String(req.query.no || '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : '';
  const from = String(req.query.from || '').toUpperCase().slice(0, 3);
  const to = String(req.query.to || '').toUpperCase().slice(0, 3);
  if (!['KE', 'OZ'].includes(airline) || !no || !date || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
    return res.status(400).json({ error: 'airline(KE·OZ), no, date, from, to가 필요해요.' });
  }
  const key = [process.env.DATA_GO_KR_KEY, process.env.DATA_GO_KR_KEY2].map((k) => String(k || '').trim()).filter(Boolean);
  if (!key.length) return res.status(501).json({ error: '스케줄 조회 키가 아직 없어요 (DATA_GO_KR_KEY).' });
  const code = `${airline}${+no}`;
  if (req.query.diag === '1') { // 임시 점검
    const out = [];
    const vars = [
      ['dom', KAC_DOM, { _type: 'json', schDate: ymd(date), schDeptCityCode: from, schArrvCityCode: to, schAirLine: airline, numOfRows: '100' }],
      ['int-arr-gmp', KAC_INT, { _type: 'json', schDate: ymd(date), schArrvCityCode: 'GMP', schAirLine: airline, numOfRows: '100' }],
    ];
    for (const [name, url, q] of vars) {
      const u = new URL(url);
      for (const [k, v] of Object.entries({ type: 'json', pageNo: '1', ...q })) u.searchParams.set(k, v);
      try { const txt = await page(u, key, url); const j = JSON.parse(txt); const b = j?.response?.body || {}; const raw = b.items?.item || b.items || []; const l = Array.isArray(raw) ? raw : [raw]; out.push({ name, total: b.totalCount, rows: l.slice(0, 40).map((r) => [r.internationalNum || r.domesticNum, r.internationalTime || r.domesticStartTime, r.internationalIoType || r.domesticArrivalTime, r.airportCode || r.startcityCode, r.cityCode || r.arrivalcityCode, String(r.internationalStdate || r.domesticStdate).slice(0, 10), String(r.internationalEddate || r.domesticEddate).slice(0, 10)].join(' ')) }); } catch (e) { out.push({ name, err: String(e?.message || e) }); }
    }
    return res.status(200).json(JSON.parse(key.reduce((m, k) => m.split(k).join('***'), JSON.stringify(out))));
  }

  try {
    let dep = '', arr = '', arrOffset = null;
    if (KAC.has(from) && KAC.has(to)) {
      const r = await kacDom(code, date, from, to, key);
      if (r) { dep = r.dep; arr = r.arr; arrOffset = arr && dep && arr < dep ? 1 : 0; }
    } else {
      // 출발 쪽
      if (from === 'ICN') dep = (await icn(code, date, 'dep', to, key))?.time || '';
      else if (KAC.has(from)) dep = (await kacInt(code, date, from, 'dep', to, key))?.time || '';
      // 도착 쪽 (도착 날짜는 출발일 기준 조회 — 밤샘 편은 다음 날 스케줄일 수 있어 하루 뒤도 확인)
      if (to === 'ICN' || KAC.has(to)) {
        const look = async (d) => (to === 'ICN' ? (await icn(code, d, 'arr', from, key))?.time : (await kacInt(code, d, to, 'arr', from, key))?.time) || '';
        const next = new Date(`${date}T00:00:00Z`);
        next.setUTCDate(next.getUTCDate() + 1);
        const [a0, a1] = await Promise.all([look(date), look(next.toISOString().slice(0, 10))]);
        arr = a0 || a1;
        // 날마다 뜨는 편이면 당일·다음 날 모두 나와 도착일은 알 수 없음 (그대로 둠)
        arrOffset = a0 && !a1 ? 0 : !a0 && a1 ? 1 : null;
      }
      // ICN↔KAC 국내 연결편 (예: KE 인천-김해): 양쪽 다 한국이면 같은 날
      if (dep && arr && (from === 'ICN' || KAC.has(from)) && (to === 'ICN' || KAC.has(to))) arrOffset = arr < dep ? 1 : 0;
    }
    const found = !!(dep || arr);
    res.setHeader('Cache-Control', found ? 'public, s-maxage=86400, stale-while-revalidate=43200' : 'public, s-maxage=21600');
    return res.status(200).json({ found, dep, arr, arrOffset, source: '공항 운항 스케줄' });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ found: false, error: key.reduce((m, k) => m.split(k).join('***'), String(e?.message || e)).slice(0, 200) });
  }
}
