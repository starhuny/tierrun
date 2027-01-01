import { t } from './i18n.js';
import { useEffect, useMemo, useState } from 'react';
import { AIRLINES, AIRLINE, CREDIT, CABIN, AIRLINE_GROUPS } from './skypass.js';
import { kfDefaultRate, emFor } from './krisflyer.js';
import { viaOf, throughLeg } from './stops.js';
import { suggestFor, cabinNeedsCheck, pinRate, cabinInText } from './cabin.js';
import { SqFields, kfEligible } from './KrisFlyer.jsx';
import { PaFields } from './Parata.jsx';
import { paMilesFor, paClassRate } from './parata.js';
import { defaultProgram, hasProgram, progEntry, walletOf, PROGRAMS } from './wallet.js';
import { spFor, methodFor, METHODS, METHOD, CATS, CAT, asCategory, isOwn, isOneworld, METHOD_FROM_YEAR, LEGACY } from './alaska.js';
import { findAirport, cityName } from './airports.js';
import { baseMilesFor, defaultCredit, cabinOf, earnedMiles, flightPoints, fmtNum, fmtWon, uid, SOURCE_LABEL, gcMiles, sourceLabel } from './core.js';
import { aiFill } from './ai.js';
import { lookupFlight, LOOKUP_SOURCE, fetchTimes, fetchSharedTimes, nearTime, timesInText } from './lookup.js';
import { AIRCRAFT_GROUPS, normAircraft, isKnownAircraft, acGroupLabel } from './aircraft.js';
import { Icon, RateSlider, AirportInput, WonInput, NumInput, Seg, AirlineMark, DateInput, CabinPicker } from './ui.jsx';

const blank = (o = {}) => ({
  key: uid(), id: null, airline: 'KE', flightNo: '', date: '', dep: '', arr: '', arrOffset: 0, from: '', to: '', cls: '',
  cabin: 'Y', cabinSrc: '', rate: 100, rateSrc: '', baseMiles: null, baseSource: null, baseTouched: false, milesOverride: null, credit: 'KE', creditTouched: false,
  price: null, note: '', aircraft: '', reg: '', showBase: false, showOverride: false,
  program: 'KE', programTouched: false, usd: null, award: false, awardPts: null, asCat: '', ...o,
});

// 자동 계산: 구간 마일, 실적 구분, 새 항공편의 기본 적립률
// 좌석 등급과 적립률은 서로 건드리지 않고, 예약 클래스는 추천만 함 (ClassSuggest)
function auto(s, changed, profile) {
  const n = { ...s };
  const code = (n.airline || '').toUpperCase();
  if (changed.includes('airline') && !n.creditTouched) n.credit = defaultCredit(code);
  // 적립 프로그램: 원월드 항공사 + 지갑에 알래스카가 있으면 알래스카로
  if (changed.includes('airline') && !n.programTouched) n.program = defaultProgram(code, profile);
  if (changed.includes('program') && n.program !== 'AS' && n.program !== 'SQ' && !n.creditTouched) n.credit = defaultCredit(code);
  if (n.program === 'AS' || n.program === 'SQ' || n.program === 'WE') n.credit = 'NONE';
  // 적립률을 아직 정하지 않은 새 항공편: 프로그램이 바뀌면 그 프로그램의 기본값으로
  if (!n.rateSrc && (changed.includes('airline') || changed.includes('program'))) n.rate = n.program === 'SQ' ? kfDefaultRate({ airline: code, cabin: n.cabin }) : 100;
  if (!n.rateSrc && n.program === 'WE' && ['airline', 'program', 'from', 'to'].some((k) => changed.includes(k))) n.rate = paClassRate({ from: n.from, to: n.to, cabin: n.cabin });
  if ((changed.includes('airline') || changed.includes('from') || changed.includes('to')) && !n.baseTouched) {
    const b = baseMilesFor(code, n.from, n.to);
    if (b.miles != null) {
      n.baseMiles = b.miles;
      n.baseSource = b.source;
    } else if (n.baseSource !== 'ai') {
      n.baseMiles = null;
      n.baseSource = null;
    }
  }
  return n;
}

// 저장된 항공편: 좌석·적립률은 이미 정해진 값('saved')으로 보고 자동으로 바꾸지 않음
function fromFlight(f0) {
  const f = pinRate(f0);
  const rate = f.rate == null || f.rate === '' ? 100 : +f.rate;
  return blank({ ...f, program: f.program || 'KE', programTouched: true, cabin: cabinOf(f), cabinSrc: f.cabinSrc || 'saved', rate, rateSrc: f.rateSrc || 'saved', key: f.id, showBase: f.baseSource === 'manual', showOverride: f.milesOverride != null, baseTouched: f.baseSource === 'manual' || f.baseSource === 'ai', creditTouched: f.credit !== defaultCredit(f.airline) });
}

export default function FlightForm({ initial, today, aiOk, myFlights = [], shared = null, profile, onSave, onCancel, onDeleteTrip, onSplit }) {
  const A = (x, ch) => auto(x, ch, profile);
  const asProg = progEntry(profile, 'AS');
  const editing = !!initial;
  const grouping = !!initial?.grouping;
  const [splitAsk, setSplitAsk] = useState(false);
  const [kind, setKind] = useState(initial?.trip?.kind || (initial?.flights?.length > 1 ? 'multi' : 'oneway'));
  const [segs, setSegs] = useState(() => (initial?.flights?.length ? initial.flights.map(fromFlight) : [blank()]));
  const [priceMode, setPriceMode] = useState(initial?.trip?.priceMode || 'each');
  const [tripPrice, setTripPrice] = useState(initial?.trip?.price ?? null);
  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState(null);
  const [tried, setTried] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const setSeg = (i, patch) =>
    setSegs((arr) => {
      const keys = Object.keys(patch);
      let next = arr.map((s, k) => (k === i ? A({ ...s, ...patch, mirror: i === 1 && keys.some((x) => ['from', 'to', 'airline'].includes(x)) ? false : s.mirror, ...(i === 1 ? { own: { ...s.own, ...Object.fromEntries(keys.filter((x) => ['cabin', 'rate', 'cls'].includes(x)).map((x) => [x, true])) } } : {}) }, keys) : s));
      // 왕복: 가는 편을 고치면 오는 편을 반대로 맞춰 줌 (오는 편을 직접 고치기 전까지)
      if (kind === 'round' && i === 0 && next[1]?.mirror) {
        const a = next[0], b = next[1];
        next = [a, A({ ...b, airline: a.airline, from: a.to, to: a.from, ...(b.own?.cls ? {} : { cls: a.cls || b.cls }), ...(b.own?.cabin ? {} : { cabin: a.cabin, cabinSrc: a.cabinSrc }), ...(b.own?.rate ? {} : { rate: a.rate, rateSrc: a.rateSrc }), credit: a.credit, creditTouched: a.creditTouched, program: a.program, programTouched: a.programTouched, asCat: a.asCat, award: a.award, date: b.date || a.date }, ['from', 'to'])];
      }
      return next;
    });

  const changeKind = (k) => {
    setKind(k);
    setSegs((arr) => {
      if (k === 'oneway') return arr.slice(0, 1);
      if (arr.length >= 2) return k === 'round' ? arr.slice(0, 2) : arr;
      const a = arr[0];
      const back = A(blank({ airline: a.airline, from: a.to, to: a.from, date: a.date, cls: a.cls, cabin: a.cabin, cabinSrc: a.cabinSrc, rate: a.rate, rateSrc: a.rateSrc, credit: a.credit, creditTouched: a.creditTouched, program: a.program, programTouched: a.programTouched, asCat: a.asCat, award: a.award, mirror: true }), ['from', 'to']);
      return [a, back];
    });
    if (k !== 'oneway' && priceMode === 'each' && !editing) setPriceMode('total');
    if (k === 'oneway') setPriceMode('each');
  };

  const flightsOut = useMemo(
    () => segs.map((s) => ({
      id: s.id || s.key, airline: (s.airline || '').toUpperCase(), flightNo: s.flightNo.trim(), date: s.date, dep: s.dep, arr: s.arr, arrOffset: +s.arrOffset || 0,
      from: s.from, to: s.to, cls: (s.cls || '').toUpperCase(), cabin: s.cabin || 'Y', rate: s.rate == null ? 100 : +s.rate, baseMiles: s.baseMiles == null ? 0 : +s.baseMiles,
      baseSource: s.baseSource || 'manual', milesOverride: s.showOverride && s.milesOverride != null ? +s.milesOverride : null, credit: ['AS', 'SQ', 'WE'].includes(s.program) ? 'NONE' : s.credit,
      program: ['AS', 'SQ', 'WE'].includes(s.program) ? s.program : 'KE', usd: s.usd == null || s.usd === '' ? null : +s.usd, award: !!s.award, awardPts: s.awardPts == null || s.awardPts === '' ? null : +s.awardPts, asCat: s.asCat || '',
      price: priceMode === 'each' ? s.price : null, note: s.note || '',
      aircraft: normAircraft(s.aircraft), reg: String(s.reg || '').trim().toUpperCase(),
      sched: s.sched && (s.sched.dep || s.sched.arr) ? s.sched : null,
      ...(['SQ', 'WE'].includes(s.program) ? { rateFixed: true } : {}),
      ...(s.cabinSrc && s.cabinSrc !== 'saved' ? { cabinSrc: s.cabinSrc } : {}),
      ...(s.rateSrc && s.rateSrc !== 'saved' ? { rateSrc: s.rateSrc } : {}),
      ...(s.importedFrom ? { importedFrom: s.importedFrom } : {}),
      ...(s.pnr ? { pnr: s.pnr } : {}),
      ...(s.via != null ? { via: viaOf(s) } : {}),
    })),
    [segs, priceMode],
  );
  const totalMiles = flightsOut.reduce((a, f) => a + (f.program === 'WE' ? paMilesFor(f).mi : earnedMiles(f)), 0);
  const totalPts = flightsOut.reduce((a, f) => a + flightPoints(f), 0);
  const totalEM = flightsOut.reduce((a, f) => a + (f.program === 'SQ' ? emFor(f).em : 0), 0);
  const totalSP = flightsOut.reduce((a, f) => a + (f.program === 'AS' ? spFor(f, methodFor(asProg, f.date)).sp : 0), 0);
  const totalCost = priceMode === 'total' ? tripPrice : flightsOut.every((f) => f.price == null) ? null : flightsOut.reduce((a, f) => a + (+f.price || 0), 0);
  const errs = segs.map((s) => ({ from: !s.from, to: !s.to, date: !s.date, airline: !s.airline }));
  const valid = errs.every((e) => !e.from && !e.to && !e.date && !e.airline);

  const runAI = async () => {
    setAiBusy(true);
    setAiMsg(null);
    try {
      const cur = segs.map((s) => ({ airline: s.airline, flightNo: s.flightNo, date: s.date, from: s.from, to: s.to, bookingClass: s.cls, cabin: s.cabinSrc ? s.cabin : null, earnRate: s.rateSrc ? s.rate : null }));
      const r = await aiFill({ text: aiText.trim(), segments: aiText.trim() ? [] : cur, today });
      const list = Array.isArray(r?.segments) ? r.segments : [];
      if (!list.length) throw new Error(t('ff.aiNoSeg'));
      // 시각은 글에 실제로 적힌 것만 받음 (AI가 짐작한 시각은 버림 → 운항 스케줄·기록으로 채움)
      const said = timesInText(aiText);
      const keep = (x) => (/^\d{2}:\d{2}$/.test(x || '') && said.has(x) ? x : '');
      const next = list.map((x0, i) => {
        const x = { ...x0, dep: keep(x0.dep), arr: keep(x0.arr) };
        if (!x.arr) delete x.arrOffset;
        const prev = aiText.trim() ? null : segs[i];
        const code = String(x.airline || prev?.airline || 'KE').toUpperCase();
        let s = blank({
          ...(prev || {}),
          key: prev?.key || uid(),
          id: prev?.id || null,
          airline: code,
          flightNo: String(x.flightNo ?? prev?.flightNo ?? '').replace(/^[A-Z0-9]{2}\s*/i, (m) => (m.trim().toUpperCase() === code ? '' : m)),
          date: x.date || prev?.date || '',
          from: String(x.from || prev?.from || '').toUpperCase(),
          to: String(x.to || prev?.to || '').toUpperCase(),
          ...(aiText.trim() && /^[A-Z]{3}$/.test(x.via || '') ? { via: x.via } : {}),
          dep: x.dep || prev?.dep || '',
          arr: x.arr || prev?.arr || '',
          arrOffset: x.arrOffset ?? prev?.arrOffset ?? 0,
          cls: String(x.bookingClass || prev?.cls || '').toUpperCase().slice(0, 1),
          credit: ['KE', 'ST', 'OT', 'NONE'].includes(x.credit) ? x.credit : defaultCredit(code),
          creditTouched: ['KE', 'ST', 'OT', 'NONE'].includes(x.credit) && x.credit !== defaultCredit(code),
          note: x.note || prev?.note || '',
          aircraft: normAircraft(x.aircraft || prev?.aircraft || ''),
        });
        if (!s.programTouched) s.program = defaultProgram(code, profile);
        if (['AS', 'SQ', 'WE'].includes(s.program)) s.credit = 'NONE';
        const b = baseMilesFor(code, s.from, s.to);
        if (b.miles != null) s = { ...s, baseMiles: b.miles, baseSource: b.source, baseTouched: false };
        else if (x.distanceMiles) s = { ...s, baseMiles: Math.round(x.distanceMiles), baseSource: 'ai', baseTouched: true };
        // 좌석과 적립률은 따로: 이미 고른 값 > 예약 클래스 표 > (좌석) 글에 적힌 좌석 이름 / (적립률) AI 값
        const sug = suggestFor(s);
        if (!prev?.cabinSrc) {
          if (sug?.cabin) Object.assign(s, { cabin: sug.cabin, cabinSrc: 'cls' });
          else if (cabinInText(aiText) && ['Y', 'W', 'C', 'F'].includes(x.cabin)) Object.assign(s, { cabin: x.cabin, cabinSrc: 'text' });
        }
        if (!prev?.rateSrc) {
          if (sug?.rate != null) Object.assign(s, { rate: sug.rate, rateSrc: 'cls' });
          else if (s.program === 'SQ') s.rate = kfDefaultRate({ airline: code, cabin: s.cabin });
          else if (s.program === 'WE') s.rate = paClassRate({ from: s.from, to: s.to, cabin: s.cabin });
          else if (x.earnRate != null) s.rate = +x.earnRate;
        }
        return s;
      });
      setSegs(next);
      const k = r.tripType === 'round' && next.length === 2 ? 'round' : next.length > 1 ? 'multi' : 'oneway';
      setKind(k);
      if (r.totalPrice) {
        if (next.length > 1) {
          setPriceMode('total');
          setTripPrice(Math.round(r.totalPrice));
        } else setSegs((arr) => arr.map((s, i) => (i === 0 ? { ...s, price: Math.round(r.totalPrice) } : s)));
      } else if (next.length > 1 && !editing) setPriceMode('total');
      const unknown = next.filter((s) => s.from && !findAirport(s.from) || s.to && !findAirport(s.to)).length;
      setAiMsg({ ok: true, text: [r.notes, r.currencyNote, unknown ? t('ff.aiUnknownAp') : null].filter(Boolean).join(' ') || t('ff.aiFilled', { n: next.length }) });
    } catch (e) {
      setAiMsg({ ok: false, text: e.message || t('ff.aiFail') });
    } finally {
      setAiBusy(false);
    }
  };

  const save = () => {
    setTried(true);
    if (!valid) return;
    const tripId = initial?.trip?.id || initial?.flights?.[0]?.tripId || uid();
    const trip = { id: tripId, kind, priceMode: segs.length > 1 ? priceMode : 'each', price: segs.length > 1 && priceMode === 'total' ? tripPrice : null };
    onSave({ trip, flights: flightsOut.map((f) => ({ ...f, tripId })), removedIds: (initial?.flights || []).map((f) => f.id).filter((id) => !flightsOut.some((f) => f.id === id)) });
  };

  return (
    <div className="fade-in">
      <div className="dhead">
        <span className="mark" style={{ background: 'var(--navy-btn)', color: 'var(--navy-btn-ink)' }}><Icon name="plane" size={16} /></span>
        <div><div className="k">{t('ff.kicker')}</div><h2>{grouping ? t('ff.titleGroup') : editing ? t('ff.titleEdit') : t('ff.titleAdd')}</h2></div>
        <button className="icon-btn" onClick={onCancel} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div className="form">
        <Seg options={[['oneway', t('ff.oneway')], ['round', t('ff.round')], ['multi', t('ff.multi')]]} value={kind} onChange={changeKind} />

        <div className="ai-box">
          <div className="t"><Icon name="spark" size={18} fill />{t('ff.aiTitle')}</div>
          <div className="s">{t('ff.aiDesc')}</div>
          <textarea className="input" rows={3} value={aiText} onChange={(e) => setAiText(e.target.value)} placeholder={t('ff.aiPlaceholder')} />
          <button className="btn primary" onClick={runAI} disabled={aiBusy || !aiOk}>
            {aiBusy ? <><span className="spin" />{t('ff.aiBusy')}</> : <><Icon name="spark" size={16} fill />{aiText.trim() ? t('ff.aiFromText') : t('ff.aiBlanks')}</>}
          </button>
          {!aiOk && <div className="ai-note">{t('ff.aiOff')}</div>}
          {aiMsg && <div className={`ai-note ${aiMsg.ok ? '' : 'err'}`}>{aiMsg.text}</div>}
        </div>

        {segs.map((s, i) => (
          <SegCard
            key={s.key}
            s={s}
            i={i}
            n={segs.length}
            err={tried ? errs[i] : {}}
            showPrice={priceMode === 'each'}
            myFlights={myFlights}
            shared={shared}
            profile={profile}
            asProg={asProg}
            onChange={(p) => setSeg(i, p)}
            onRemove={kind === 'multi' && segs.length > 2 ? () => setSegs((a) => a.filter((_, k) => k !== i)) : null}
          />
        ))}
        {kind === 'multi' && (
          <button className="btn ghost" onClick={() => setSegs((a) => {
            const last = a[a.length - 1];
            return [...a, A(blank({ airline: last.airline, from: last.to, date: last.date, credit: last.credit, creditTouched: last.creditTouched, program: last.program, programTouched: last.programTouched }), ['airline', 'from'])];
          })}><Icon name="plus" size={17} />{t('ff.addSeg')}</button>
        )}

        {segs.length > 1 && (
          <div className="segcard">
            <div className="sh">{t('ff.fare')}</div>
            <Seg small light options={[['total', t('ff.fareTotal')], ['each', t('ff.fareEach')]]} value={priceMode} onChange={setPriceMode} />
            {priceMode === 'total' ? (
              <label className="field"><span>{t('ff.tripTotal', { k: kind === 'round' ? t('ff.round') : t('ff.multi') })}</span><WonInput value={tripPrice} onChange={setTripPrice} /></label>
            ) : null}
            <p className="help" style={{ margin: 0 }}>{t('ff.splitHelp')}</p>
          </div>
        )}
      </div>
      {grouping && (
        <div className="notice info" style={{ margin: '0 16px 12px' }}>
          <span dangerouslySetInnerHTML={{ __html: t('ff.groupHelp', { n: segs.length }) }} />
        </div>
      )}
      {onSplit && !grouping && (
        <div style={{ padding: '0 16px 10px' }}>
          {splitAsk ? (
            <div className="row2">
              <button className="btn sm danger" onClick={onSplit}>{t('ff.splitEach')}</button>
              <button className="btn sm ghost" onClick={() => setSplitAsk(false)}>{t('list.cancel')}</button>
            </div>
          ) : (
            <button className="btn ghost block" onClick={() => setSplitAsk(true)}>{t('ff.untrip')}</button>
          )}
          {splitAsk && <p className="help" style={{ margin: '6px 2px 0' }}>{t('ff.untripHelp')}</p>}
        </div>
      )}
      {editing && !grouping && (
        <div style={{ padding: '0 16px 16px' }}>
          {confirmDel ? <button className="btn danger block" onClick={onDeleteTrip}>{t('ff.deleteAll', { n: segs.length })}</button> : <button className="btn danger block" onClick={() => setConfirmDel(true)}><Icon name="trash" size={17} />{t('ff.deleteTrip')}</button>}
        </div>
      )}
      <div className="sumbar">
        <div className="line num">
          <span>{t('ff.earn')}{totalMiles > 0 || (!totalSP && !totalEM) ? <b>{t('unit.miles', { n: fmtNum(totalMiles) })}</b> : null}{totalPts ? ` · +${totalPts}P` : ''}{totalSP ? <>{totalMiles > 0 ? ' · ' : ''}<b>{fmtNum(totalSP)} SP</b></> : null}{totalEM ? <>{totalMiles > 0 || totalSP ? ' · ' : ''}<b>{fmtNum(totalEM)} EM</b></> : null}</span>
          <span>{totalCost ? (totalMiles > 0 || !totalSP ? <>{fmtWon(totalCost)} · <b>{totalMiles ? fmtWon(totalCost / totalMiles) : '–'}</b>{t('list.perMile')}</> : <>{fmtWon(totalCost)} · <b>{fmtWon(totalCost / totalSP)}</b>{t('list.perPoint')}</>) : t('ff.noFare')}</span>
        </div>
        {tried && !valid && <div className="err-t">{t('ff.needAll')}</div>}
        <button className="btn primary block" onClick={save}>{grouping ? t('pick.groupN', { n: segs.length }) : editing ? t('ff.save') : t('ff.addN', { n: segs.length })}</button>
      </div>
    </div>
  );
}

// 지갑 1순위 프로그램의 얼라이언스 항공사를 맨 위로 (알래스카가 1순위면 원월드 먼저)
function groupsFor(profile) {
  const first = PROGRAMS[walletOf(profile)[0]?.program]?.alliance;
  const key = ['ST', 'OW', 'SA'].includes(first) ? first : null;
  if (!key) return AIRLINE_GROUPS;
  return [...AIRLINE_GROUPS.filter(([g]) => g === key), ...AIRLINE_GROUPS.filter(([g]) => g !== key)];
}

function SegCard({ s, i, n, err, showPrice, myFlights, shared, profile, asProg, onChange, onRemove }) {
  const hasAS = hasProgram(profile, 'AS');
  const hasSQ = hasProgram(profile, 'SQ');
  const hasWE = hasProgram(profile, 'WE');
  const progOpts = [['KE', t('ff.progKE')], ...(hasAS || s.program === 'AS' ? [['AS', t('ff.progAS')]] : []), ...(hasSQ || s.program === 'SQ' ? [['SQ', t('prog.SQ')]] : []), ...((hasWE && s.airline === 'WE') || s.program === 'WE' ? [['WE', t('p.WE.short')]] : [])];
  const known = AIRLINE[s.airline];
  const [custom, setCustom] = useState(!known && !!s.airline);
  const [lk, setLk] = useState(null); // { busy } | { ok, text, source, legs }

  // 편명으로는 출발·도착 공항만 채우고, 시각은 직접 입력
  // 대한항공·아시아나: 날짜·구간이 정해지면 공항 운항 스케줄로 시각을 채움 (비어 있을 때만)
  const [tm, setTm] = useState(null);
  const schedAir = ['KE', 'OZ'].includes(s.airline);
  // 직접 고친 시각은 그대로 (스케줄로 채운 값이면 날짜·구간이 바뀔 때 다시 맞춤)
  const handTimed = (s.dep && s.dep !== s.sched?.dep) || (s.arr && s.arr !== s.sched?.arr);
  // 한국 공항 쪽은 공항 운항 스케줄, 나머지(해외 공항 쪽·다른 항공사)는 함께 쓰는 시각 기록으로
  useEffect(() => {
    if (!s.airline || !s.flightNo || !s.date || !s.from || !s.to || handTimed || (!schedAir && !shared)) return;
    let live = true;
    const timer = setTimeout(async () => {
      if (schedAir) setTm(t('ff.tmFinding'));
      const [r, rec] = await Promise.all([schedAir ? fetchTimes(s) : null, fetchSharedTimes(shared, s)]);
      if (!live) return;
      // 기록은 공항 스케줄과 같은 쪽 시각이 맞을 때만 씀 (스케줄이 바뀌었거나 잘못 들어간 기록은 거름)
      const sh = rec && (r?.dep || r?.arr) && !((!r.dep || nearTime(r.dep, rec.dep)) && (!r.arr || nearTime(r.arr, rec.arr))) ? null : rec;
      const dep = r?.dep || sh?.dep || '';
      const arr = r?.arr || sh?.arr || '';
      const arrOffset = r?.arrOffset ?? sh?.arrOffset ?? null;
      if (!dep && !arr) {
        if (s.sched) onChange({ dep: '', arr: '', sched: null }); // 다른 날짜로 채웠던 시각은 지움
        return setTm(schedAir ? t('ff.tmNone', { d: s.date.slice(5).replace('-', '/'), code: `${s.airline}${s.flightNo}`, r: `${s.from}→${s.to}` }) : null);
      }
      onChange({ dep, arr, ...(arrOffset != null ? { arrOffset } : {}), sched: { dep, arr, arrOffset } });
      const got = [dep && t('ff.tmDep', { t: dep }), arr && t('ff.tmArr', { t: arr })].filter(Boolean).join(' · ');
      const bySched = !!(r?.dep || r?.arr), byRec = !!((dep && !r?.dep) || (arr && !r?.arr));
      const src = bySched && byRec ? t('ff.tmBoth') : bySched ? t('ff.tmSched') : t('ff.tmRec');
      const miss = !dep ? t('ff.tmMissDep', { c: cityName(findAirport(s.from)) || s.from }) : !arr ? t('ff.tmMissArr', { c: cityName(findAirport(s.to)) || s.to }) : '';
      setTm(`${t('ff.tmFilled', { src, got })}${byRec ? t('ff.tmCheck') : ''}${miss ? t('ff.tmMiss', { x: miss }) : ''}`);
    }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [s.airline, s.flightNo, s.date, s.from, s.to]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyLeg = (leg, source) => {
    onChange({ from: leg.from, to: leg.to, via: leg.via || undefined });
    const name = (c) => cityName(findAirport(c)) || c;
    const unknown = [leg.from, leg.to].filter((c) => !findAirport(c));
    setLk({ ok: true, source, text: `${t('ff.lkFilled', { a: name(leg.from), b: name(leg.to) })}${leg.via ? ` ${t('via.filled', { c: name(leg.via) })}` : ''}${source === 'ai' ? t('ff.lkAi') : ''}${unknown.length ? t('ff.lkUnknown', { c: unknown.join('·') }) : ''}` });
  };
  const lookup = async () => {
    if (!s.airline || !s.flightNo) return setLk({ ok: false, text: t('ff.lkNeed') });
    setLk({ busy: true });
    try {
      const r = await lookupFlight({ airline: s.airline, flightNo: s.flightNo, date: s.date }, myFlights, shared);
      const legs = [...(r.legs || [])];
      if (!legs.length) return setLk({ ok: false, text: t('ff.lkNotFound', { code: `${s.airline}${s.flightNo}` }) });
      // 한 편명으로 이어지는 두 구간이면 '전 구간(기착)'을 맨 앞에
      const all = throughLeg(legs);
      if (all) legs.unshift(all);
      const exact = legs.find((l) => l.from === s.from && l.to === s.to);
      const pick = legs.length === 1 ? legs[0] : exact || (all ? null : legs.find((l) => s.from && l.from === s.from)) || null;
      if (pick) return applyLeg(pick, r.source);
      setLk({ ok: true, source: r.source, legs, text: t('ff.lkMulti') });
    } catch (e) {
      setLk({ ok: false, text: e.message || t('ff.lkFail') });
    }
  };
  const e = earnedMiles({ ...s, milesOverride: s.showOverride ? s.milesOverride : null });
  const p = flightPoints({ ...s });
  const gc = s.from && s.to ? gcMiles(s.from, s.to) : null;
  return (
    <div className="segcard">
      <div className="sh">
        <AirlineMark code={s.airline} size="sm" />
        {n > 1 ? t('ff.segN', { n: i + 1 }) : t('ff.seg')}
        {s.from && s.to && <span className="faint" style={{ fontWeight: 600 }}>{s.from} → {s.to}</span>}
        {onRemove && <button className="icon-btn x" style={{ width: 32, height: 32 }} onClick={onRemove} aria-label={t('ff.removeSeg')}><Icon name="close" size={15} /></button>}
      </div>
      {/* 날짜를 먼저: 편명 조회·스케줄 시각이 날짜를 씀 */}
      <div className="row2" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)' }}>
        <label className="field">
          <span>{t('ff.date')}</span>
          <DateInput value={s.date} onChange={(v) => onChange({ date: v })} invalid={err.date} />
        </label>
        <label className="field">
          <span>{t('ff.cls')} <span className="faint">{t('ff.optional')}</span></span>
          <input className="input" value={s.cls} maxLength={s.airline === 'WE' ? 2 : 1} placeholder={t('ff.clsPh')} style={{ textTransform: 'uppercase', fontWeight: 700 }} onChange={(ev) => onChange({ cls: ev.target.value.replace(s.airline === 'WE' ? /[^a-zA-Z1-3]/g : /[^a-zA-Z]/g, '').toUpperCase() })} />
        </label>
      </div>
      {err.date && <div className="err-t">{t('ff.needDate')}</div>}
      {s.cls && <ClassSuggest s={s} onChange={onChange} />}
      <div className="row2" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)' }}>
        <label className="field">
          <span>{t('ff.airline')}</span>
          {custom ? (
            <input className="input" value={s.airline} maxLength={2} placeholder={t('ff.code2')} onChange={(ev) => onChange({ airline: ev.target.value.toUpperCase() })} onBlur={() => !s.airline && setCustom(false)} />
          ) : (
            <select className="input" value={s.airline} onChange={(ev) => (ev.target.value === '__' ? (setCustom(true), onChange({ airline: '' })) : onChange({ airline: ev.target.value }))}>
              {groupsFor(profile).map(([g, fn]) => (
                <optgroup key={g} label={g === 'ST' ? t('alliance.group.ST') : g === 'none' ? t('alliance.group.none') : t(`alliance.${g}`)}>
                  {AIRLINES.filter(fn).map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
                </optgroup>
              ))}
              <option value="__">{t('ff.custom')}</option>
            </select>
          )}
        </label>
        <label className="field">
          <span>{t('ff.flightNo')}</span>
          <div className="inbtn">
            <input className="input num" value={s.flightNo} inputMode="numeric" placeholder={t('ff.flightNoPh')} onChange={(ev) => { onChange({ flightNo: ev.target.value.replace(/\s/g, '') }); if (lk && !lk.busy) setLk(null); }} onBlur={() => s.flightNo && !s.from && !s.to && !lk && lookup()} onKeyDown={(ev) => ev.key === 'Enter' && (ev.preventDefault(), lookup())} />
            <button type="button" className="in-btn" onMouseDown={(ev) => ev.preventDefault()} onClick={lookup} disabled={lk?.busy} aria-label={t('ff.lookup')} title={t('ff.lookup')}>
              {lk?.busy ? <span className="spin" style={{ width: 15, height: 15 }} /> : <Icon name="search" size={17} />}
            </button>
          </div>
        </label>
      </div>
      {lk && !lk.busy && (
        <div className={`lookup ${lk.ok ? '' : 'err'}`}>
          {LOOKUP_SOURCE[lk.source] && <span className={`src ${lk.source === 'live' || lk.source === 'schedule' ? 'ke' : lk.source === 'ai' ? 'ai' : ''}`}>{LOOKUP_SOURCE[lk.source]}</span>}
          <span>{lk.text}</span>
          {lk.legs && (
            <div className="legs">
              {lk.legs.map((l) => (
                <button key={l.from + l.to} type="button" className="chip-btn num" onClick={() => applyLeg(l, lk.source)}>
                  {l.from} → {l.to}{l.via ? ` · ${t('via.badge', { c: cityName(findAirport(l.via)) || l.via })}` : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="route">
        <AirportInput label={t('ff.from')} value={s.from} onChange={(v) => v !== s.from && onChange({ from: v, via: undefined })} />
        <button type="button" className="swap" onClick={() => onChange({ from: s.to, to: s.from, via: viaOf(s) || undefined })} aria-label={t('ff.swap')}><Icon name="swap" size={18} /></button>
        <AirportInput label={t('ff.to')} value={s.to} onChange={(v) => v !== s.to && onChange({ to: v, via: undefined })} />
      </div>
      <ViaField s={s} onChange={onChange} />
      {(err.from || err.to) && <div className="err-t">{t('ff.needAp')}</div>}
      <div className="field">
        <span>{t('ff.cabin')}</span>
<CabinPicker value={s.cabin || 'Y'} onChange={(v) => onChange({ cabin: v, cabinSrc: 'user' })} />
        {s.cabinSrc === 'saved' && cabinNeedsCheck({ ...s, cabinSrc: '' }) && <div className="notice" style={{ marginTop: 8 }}>{t('cab.formCheck')}</div>}
      </div>
      <div className="row3" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
        {tm ? <div className="help" style={{ gridColumn: '1 / -1', margin: 0 }}>{tm}</div>
          : schedAir && s.flightNo && s.from && s.to && !s.date && !s.dep && !s.arr ? <div className="help" style={{ gridColumn: '1 / -1', margin: 0 }}>{t('ff.pickDate')}</div> : null}
        <label className="field"><span>{t('ff.depTime')}</span><DateInput type="time" value={s.dep} onChange={(v) => onChange({ dep: v })} /></label>
        <label className="field"><span>{t('ff.arrTime')}</span><DateInput type="time" value={s.arr} onChange={(v) => onChange({ arr: v })} /></label>
        <label className="field"><span>{t('ff.arrDay')}</span>
          <select className="input" value={s.arrOffset} onChange={(ev) => onChange({ arrOffset: +ev.target.value })}>
            <option value={-1}>{t('ff.dayM1')}</option><option value={0}>{t('ff.day0')}</option><option value={1}>{t('ff.dayP1')}</option><option value={2}>{t('ff.dayP2')}</option>
          </select>
        </label>
      </div>
      <div className="row2" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)' }}>
        <label className="field">
          <span>{t('ff.aircraft')} <span className="faint">{t('ff.optional')}</span></span>
          <AircraftSelect value={s.aircraft || ''} onChange={(v) => onChange({ aircraft: v })} />
        </label>
        <label className="field">
          <span>{t('ff.reg')} <span className="faint">{t('ff.optional')}</span></span>
          <input className="input num" value={s.reg || ''} placeholder={t('ff.regPh')} autoCapitalize="characters" onChange={(ev) => onChange({ reg: ev.target.value.toUpperCase().replace(/\s/g, '') })} />
        </label>
      </div>
      {progOpts.length > 1 && (
        <div className="field">
          <span>{t('ff.program')}</span>
          <Seg small light options={progOpts} value={s.program || 'KE'} onChange={(v) => onChange({ program: v, programTouched: true })} />
        </div>
      )}
      {!hasAS && s.program !== 'AS' && isOneworld(s.airline) && <div className="help" style={{ marginTop: -4 }}>{t('ff.owHint')}</div>}
      {!hasSQ && s.program !== 'SQ' && kfEligible(s.airline) && <div className="help" style={{ marginTop: -4 }}>{t('ff.saHint')}</div>}
      {s.program === 'WE' ? <PaFields s={s} onChange={onChange} /> : s.program === 'SQ' ? <SqFields s={s} onChange={onChange} /> : s.program === 'AS' ? <AsFields s={s} prog={asProg} onChange={onChange} gc={gc} /> : (<>
      <div className="field">
        <span>{t('ff.credit')}</span>
        <Seg small light options={Object.entries(CREDIT).map(([k, v]) => [k, v.short])} value={s.credit} onChange={(v) => onChange({ credit: v, creditTouched: true })} />
      </div>
      {s.credit !== 'KE' && s.credit !== 'NONE' && <div className="help" style={{ marginTop: -4 }}>{t('ff.partnerRate', { d: CREDIT[s.credit].desc })}</div>}
      <RateSlider value={s.rate} onChange={(v) => onChange({ rate: v, rateSrc: 'user' })} />
      <div className="miles-out num">
        <div>
          <div className="lab" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {t('ff.segCalc', { m: s.baseMiles != null ? fmtNum(s.baseMiles) : '–', r: s.rate ?? 100 })}
            {s.baseSource && <span className={`src ${s.baseSource}`}>{sourceLabel(s.baseSource)}</span>}
          </div>
          <b>{fmtNum(e)}<small style={{ fontSize: 13, marginLeft: 3 }}>{t('unit.mile')}</small></b>{p > 0 && <span className="faint" style={{ marginLeft: 8, fontWeight: 700 }}>+{p}P</span>}
        </div>
        <div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
          <button className="link" style={{ fontSize: 12 }} onClick={() => onChange({ showBase: !s.showBase })}>{t('ff.editBase')}</button>
          <button className="link" style={{ fontSize: 12 }} onClick={() => onChange({ showOverride: !s.showOverride, milesOverride: s.showOverride ? null : e })}>{s.showOverride ? t('ff.toAuto') : t('ff.manualMiles')}</button>
        </div>
      </div>
      {s.showBase && (
        <label className="field">
          <span>{t('ff.baseLabel')}{gc != null && s.baseSource !== 'gc' ? <span className="faint">{t('ff.gc', { n: fmtNum(gc) })}</span> : null}</span>
          <NumInput value={s.baseMiles} suffix={t('ff.miSuffix')} onChange={(v) => onChange({ baseMiles: v, baseSource: 'manual', baseTouched: true })} />
        </label>
      )}
      {s.showOverride && (
        <label className="field"><span>{t('ff.overrideLabel')}</span><NumInput value={s.milesOverride} suffix={t('ff.miSuffix')} onChange={(v) => onChange({ milesOverride: v })} /></label>
      )}
      </>)}
      {showPrice && <label className="field"><span>{t('ff.fare')}</span><WonInput value={s.price} onChange={(v) => onChange({ price: v })} /></label>}
    </div>
  );
}

// 기착지 (선택): 같은 편명으로 중간에 들르는 공항
function ViaField({ s, onChange }) {
  const via = viaOf(s);
  const [open, setOpen] = useState(false);
  if (!via && !open) return <button type="button" className="link" style={{ justifySelf: 'start', fontSize: 13 }} onClick={() => setOpen(true)}>{t('via.add')}</button>;
  return (
    <div>
      <div className="viarow">
        <AirportInput label={t('via.label')} value={via} onChange={(v) => onChange({ via: v })} />
        <button type="button" className="icon-btn" onClick={() => { setOpen(false); onChange({ via: '' }); }} aria-label={t('via.remove')}><Icon name="close" size={16} /></button>
      </div>
      <div className="help" style={{ marginTop: 6 }}>{t('via.help')}</div>
    </div>
  );
}

// 예약 클래스 추천: 항공사별 표의 좌석·적립률을 보여 주고, 눌러야만 적용
function ClassSuggest({ s, onChange }) {
  const c = String(s.cls).toUpperCase();
  const sug = suggestFor(s);
  if (!sug) return <div className="help" style={{ marginTop: -4 }}>{t('cab.noTable', { a: AIRLINE[s.airline]?.name || s.airline, c })}</div>;
  const cab = sug.cabin && sug.cabin !== (s.cabin || 'Y') ? { cabin: sug.cabin, cabinSrc: 'cls' } : null;
  const rate = sug.rate != null && sug.rate !== +s.rate ? { rate: sug.rate, rateSrc: 'cls' } : null;
  const label = [sug.cabin && CABIN[sug.cabin].name, sug.rate != null && t('cab.rateN', { r: sug.rate })].filter(Boolean).join(' · ');
  return (
    <div className="suggest">
      <div><b>{t('cab.sug', { c, x: label })}</b><small>{cab || rate ? t('cab.sugHelp') : t('cab.sugSame')}</small></div>
      {(cab || rate) && (
        <div className="acts">
          {cab && <button type="button" className="chip-btn" onClick={() => onChange(cab)}>{t('cab.useCabin', { x: CABIN[sug.cabin].name })}</button>}
          {rate && <button type="button" className="chip-btn num" onClick={() => onChange(rate)}>{t('cab.useRate', { r: sug.rate })}</button>}
          {cab && rate && <button type="button" className="chip-btn on" onClick={() => onChange({ ...cab, ...rate })}>{t('cab.useBoth')}</button>}
        </div>
      )}
    </div>
  );
}

// 알래스카 적립 칸: 좌석 구분·운임(USD)·마일 항공권, 세 방식 결과
function AsFields({ s, prog, onChange, gc }) {
  const own = isOwn(s.airline);
  const m = methodFor(prog, s.date);
  const legacy = m === 'legacy';
  const auto = asCategory({ ...s, asCat: '' });
  const r = spFor(s, m);
  const yr = +String(s.date || '').slice(0, 4) || null;
  const hint = auto.how === 'table' ? t('ff.asClsTable', { c: s.cls }) : auto.how === 'guess' ? t('ff.asClsGuess') : '';
  // 2026년: 이코노미 100% · 비즈니스·퍼스트 125% / 2027년부터: 달러 기준 적립률
  const legacyRate = (cat) => (['C', 'F'].includes(cat) ? LEGACY.premium : 100);
  return (
    <>
      <div className={`yr-rule ${legacy ? 'y26' : 'y27'}`}>
        <b>{legacy ? t('ff.asLegacy', { y: yr || 2026 }) : t('ff.asChosen', { y: yr, m: METHOD[m].name })}</b>
        <span>{legacy ? t('ff.asLegacyDesc') : METHOD[m].desc}</span>
      </div>
      <label className="checkrow light">
        <input type="checkbox" checked={!!s.award} onChange={(e) => onChange({ award: e.target.checked })} />
        <span>{t('ff.award')} <small>{t('ff.awardNote')}</small></span>
      </label>
      {legacy ? (
        !s.award && (
          <label className="field">
            <span>{t('ff.asSeat')} <span className="faint">{t('ff.asSeat2026')}</span></span>
            <select className="input" value={s.asCat || ''} onChange={(e) => onChange({ asCat: e.target.value })}>
              <option value="">{t('ff.asAuto', { x: `${['C', 'F'].includes(auto.cat) ? t('ff.asBizFirst') : t('ff.asEco')} ${legacyRate(auto.cat)}%${hint}` })}</option>
              <option value="Y">{t('ff.asOptEco')}</option>
              <option value="C">{t('ff.asOptBiz')}</option>
              <option value="F">{t('ff.asOptFirst')}</option>
            </select>
          </label>
        )
      ) : s.award ? (
        <label className="field"><span>{t('ff.awardPts')} <span className="faint">{t('ff.awardPtsNote')}</span></span><NumInput value={s.awardPts} suffix={t('ff.ptSuffix')} onChange={(v) => onChange({ awardPts: v })} /></label>
      ) : own ? (
        <label className="field"><span>{t('ff.usd')} <span className="faint">{t('ff.usdNote')}</span></span><NumInput value={s.usd} suffix="USD" onChange={(v) => onChange({ usd: v })} /></label>
      ) : (
        <label className="field">
          <span>{t('ff.asSeat')} <span className="faint">{t('ff.asSeatDollar')}</span></span>
          <select className="input" value={s.asCat || ''} onChange={(e) => onChange({ asCat: e.target.value })}>
            <option value="">{t('ff.asAuto', { x: `${CAT[auto.cat].name} ${CAT[auto.cat].rate}%${hint}` })}</option>
            {CATS.filter((c) => c.id !== 'X').map((c) => <option key={c.id} value={c.id}>{c.name} {c.rate}%</option>)}
          </select>
        </label>
      )}
      <div className="miles-out num">
        <div>
          <div className="lab" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>{r.why}</div>
          <b>{fmtNum(r.sp)}<small style={{ fontSize: 13, marginLeft: 3 }}>SP</small></b>{r.est && <span className="faint" style={{ marginLeft: 8, fontWeight: 700 }}>{t('ff.est')}</span>}
        </div>
        <div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
          <button className="link" style={{ fontSize: 12 }} onClick={() => onChange({ showBase: !s.showBase })}>{t('ff.editDist')}</button>
        </div>
      </div>
      {legacy ? (
        <p className="help" style={{ margin: 0 }}>{t('ff.methodFrom', { y: METHOD_FROM_YEAR })}</p>
      ) : (
        <>
          <div className="lab">{t('asd.byMethod')}</div>
          <div className="mini3 num">
            {METHODS.map((x) => {
              const v = spFor(s, x.id);
              return <div key={x.id} className={x.id === m ? 'on' : ''}><span>{x.short}{x.id === m ? t('asd.mine') : ''}</span><b>{fmtNum(v.sp)}</b></div>;
            })}
          </div>
        </>
      )}
      {!prog && <div className="notice">{t('asd.noProg')}</div>}
      {s.showBase && (
        <label className="field">
          <span>{t('ff.distLabel')}{gc != null && s.baseSource !== 'gc' ? <span className="faint">{t('ff.gc', { n: fmtNum(gc) })}</span> : null}</span>
          <NumInput value={s.baseMiles} suffix={t('ff.miSuffix')} onChange={(v) => onChange({ baseMiles: v, baseSource: 'manual', baseTouched: true })} />
        </label>
      )}
    </>
  );
}

// 기종 고르기: 목록에서 선택, 없으면 '직접 입력'
function AircraftSelect({ value, onChange }) {
  const [custom, setCustom] = useState(() => !!value && !isKnownAircraft(value));
  if (custom) {
    return (
      <div className="inbtn">
        <input className="input" value={value} placeholder={t('ff.acCustomPh')} autoFocus={!value} onChange={(ev) => onChange(ev.target.value)} onBlur={() => value && onChange(normAircraft(value))} />
        <button type="button" className="in-btn" onMouseDown={(ev) => ev.preventDefault()} onClick={() => { const n = normAircraft(value); onChange(isKnownAircraft(n) ? n : ''); setCustom(false); }} aria-label={t('ff.acFromList')} title={t('ff.acFromList')}>
          <Icon name="list" size={17} />
        </button>
      </div>
    );
  }
  return (
    <select className="input" value={value} onChange={(ev) => (ev.target.value === '__' ? (setCustom(true), onChange('')) : onChange(ev.target.value))}>
      <option value="">{t('ff.none')}</option>
      {AIRCRAFT_GROUPS.map(([g, list]) => (
        <optgroup key={g} label={acGroupLabel(g)}>
          {list.map(([n]) => <option key={n} value={n}>{n}</option>)}
        </optgroup>
      ))}
      <option value="__">{t('ff.custom')}</option>
    </select>
  );
}
