import { t } from './i18n.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findAirport, cityName, airportName } from './airports.js';
import { AIRLINE, CREDIT, TIER, TIERS, CABIN } from './skypass.js';
import {
  fmtDate, fmtDot, fmtNum, fmtWon, fmtWonShort, daysBetween, earnedMiles, flightPoints, flightCost, layover, fmtDuration,
  sortFlights, contributionOf, SOURCE_LABEL, isDomestic, tripFlights, cabinOf, baselineDate, BASE_KEYS, sourceLabel } from './core.js';
import { Icon, AirlineMark, Bar, Ring, Avatar, CabinPicker } from './ui.jsx';
import Globe from './Globe.jsx';
import { FriendsSection, FriendFace } from './Friends.jsx';
import { AircraftStrip } from './Aircraft.jsx';
import { friendNames } from './social.js';
import { walletOf, PROGRAMS, allianceOf } from './wallet.js';
import { ALLIANCES } from './skypass.js';
import { flightSP, spFor, METHOD, METHODS, methodFor, asCategory, CAT, isOwn, asSummary, nextTier } from './alaska.js';
import { AsStrip, ProgSwitch } from './Wallet.jsx';
import { AcStrip, StayRow } from './Accor.jsx';
import { KfStrip, KfEarnCard } from './KrisFlyer.jsx';
import MealPhotos from './MealPhotos.jsx';
import { cabinNeedsCheck } from './cabin.js';
import { viaOf } from './stops.js';
import { PaStrip, PaEarnCard } from './Parata.jsx';
import { paMilesFor } from './parata.js';
import { emFor } from './krisflyer.js';
import { stayDate, stayNights, stayPoints, acSummary, isBonusStay } from './accor.js';

export const city = (c) => cityName(findAirport(c)) || c || '?';
export const routeTitle = (f) => `${city(f.from)} → ${city(f.to)}`;

function DDay({ f, today }) {
  const d = daysBetween(today, f.date);
  if (d < 0) return <div className="dday"><span className="done"><Icon name="check" size={16} stroke={2.6} /></span><small>{t('list.flown')}</small></div>;
  if (d === 0) return <div className="dday today"><b>{t('list.today')}</b></div>;
  return <div className="dday"><b className="num">{d}</b><small>{t('list.daysLeft', { n: d })}</small></div>;
}

export function CabinBadge({ f }) {
  const c = cabinOf(f);
  return (
    <>
      <span className={`badge cabin-${c}`}>{CABIN[c]?.name || t('cabin.Y')}</span>
      {cabinNeedsCheck(f) && <span className="badge warn">{t('cab.check')}</span>}
    </>
  );
}

// 항공편 상세의 좌석 등급: 누르면 바로 고침. 적립률·실적은 그대로 (App.saveCabin)
function CabinFix({ f, onSave }) {
  const need = cabinNeedsCheck(f);
  const [open, setOpen] = useState(false);
  const pick = (c) => { setOpen(false); onSave(f.id, c); };
  const c = cabinOf(f);
  return (
    <div className="pad" style={{ marginTop: 12 }}>
      <div className={`card cabfix ${need ? 'need' : ''}`}>
        <button type="button" className="cabfix-h" onClick={() => setOpen((v) => !v)} aria-expanded={need || open} disabled={need}>
          <span><small>{t('ff.cabin')}</small><b>{CABIN[c]?.name}</b></span>
          {need ? <span className="badge warn">{t('cab.check')}</span> : <span className="link">{open ? t('common.close') : t('cab.change')}</span>}
        </button>
        {(need || open) && (
          <>
            <p className="help" style={{ margin: '8px 0 10px' }}>{need ? t('cab.why') : t('cab.keepRate')}</p>
            <CabinPicker value={need ? '' : c} onChange={pick} />
          </>
        )}
      </div>
    </div>
  );
}

export function FlightRow({ f, ctx, selected, onClick, pick }) {
  const { today, flights, trips, profile } = ctx;
  const e = earnedMiles(f);
  const p = flightPoints(f);
  const c = flightCost(f, flights, trips, ctx.asProg);
  const sp = f.program === 'AS' ? flightSP(f, ctx.asProg).sp : 0;
  const em = f.program === 'SQ' ? emFor(f).em : 0;
  const pam = f.program === 'WE' ? paMilesFor(f).mi : 0;
  const bd = baselineDate(profile);
  const excluded = bd && f.date <= bd;
  return (
    <button className={`frow ${selected ? 'sel' : ''} ${pick ? 'picked' : ''}`} onClick={onClick} aria-pressed={pick === undefined ? undefined : pick}>
      {pick === undefined ? <DDay f={f} today={today} /> : (
        <div className="dday">
          <span className={`pick-ck ${pick ? 'on' : ''}`}>{pick && <Icon name="check" size={16} stroke={3} />}</span>
          <small>{daysBetween(today, f.date) < 0 ? t('list.flown') : t('list.inDays', { n: daysBetween(today, f.date) })}</small>
        </div>
      )}
      <div>
        <div className="fmeta">
          <AirlineMark code={f.airline} size="sm" />
          <span>{f.airline} {f.flightNo}</span>
          <span className="d">{fmtDate(f.date)}</span>
        </div>
        <div className="ftitle">{routeTitle(f)}</div>
        <div className="ftimes num">
          <span>{f.from} {f.dep && <b>{f.dep}</b>}</span>
          <span>{f.to} {f.arr && <b>{f.arr}{+f.arrOffset ? <sup> +{f.arrOffset}</sup> : null}</b>}</span>
        </div>
        <div className="fchips num">
          {f.program === 'AS' ? (
            <>
              <span className="chip"><b>+{fmtNum(flightSP(f, ctx.asProg).sp)}</b>SP</span>
              <span className="badge cr-AS">{t('prog.AS')}</span>
            </>
          ) : f.program === 'WE' ? (
            <>
              <span className="chip"><b>+{fmtNum(pam)}</b>{t('unit.mile')}</span>
              <span className="badge cr-WE">{t('p.WE.short')}</span>
            </>
          ) : f.program === 'SQ' ? (
            <>
              <span className="chip"><b>+{fmtNum(em)}</b>EM</span>
              <span className="badge cr-SQ">{t('prog.SQ')}</span>
            </>
          ) : f.credit === 'NONE' ? <span className="badge gray">{t('list.notCounted')}</span> : <span className="chip"><b>+{fmtNum(e)}</b>{t('list.milesUnit')}</span>}
          {p > 0 && <span className="chip"><b>+{p}</b>P</span>}
          {f.program === 'SQ' ? c != null && em > 0 && <span className="chip"><b>{fmtWon(c / em)}</b>/EM</span> : f.program === 'AS' ? c != null && sp > 0 && <span className="chip"><b>{fmtWon(c / sp)}</b>{t('list.perPoint')}</span> : c != null && e > 0 && <span className="chip"><b>{fmtWon(c / e)}</b>{t('list.perMile')}</span>}
          {!(+f.baseMiles > 0) && f.milesOverride == null && <span className="badge warn">{t('list.noDistance')}</span>}
          <CabinBadge f={f} />
          {viaOf(f) && <span className="badge gray">{t('via.badge', { c: city(viaOf(f)) })}</span>}
          {f.aircraft && <span className="badge gray">{f.aircraft}</span>}
          {(f.credit === 'ST' || f.credit === 'OT') && <span className={`badge cr-${f.credit}`}>{CREDIT[f.credit].short}</span>}
          {excluded && f.credit !== 'NONE' && <span className="badge gray">{t('list.inBaseline')}</span>}
          {ctx.together?.get(f.id) && <span className="badge together"><Icon name="user" size={12} />{t('list.together', { names: friendNames(ctx.together.get(f.id)) })}</span>}
        </div>
      </div>
    </button>
  );
}

// 지도 아래 항공편 카드: 옆으로 넘기면 지난·다음 항공편
// 지도 아래 카드 넘기기: 항공편 + 숙박을 날짜순으로 (items: [{ id, f } | { id, s }])
export function MapStrip({ items, ctx, selId, onSel, onOpen }) {
  const list = items;
  const ref = useRef(null);
  const timer = useRef(0);
  const first = useRef(true);
  const idx = Math.max(0, list.findIndex((x) => x.id === selId));
  const [shown, setShown] = useState(idx);

  // 선택이 바뀌면(지도에서 노선을 눌렀을 때 등) 그 카드로 이동
  useEffect(() => {
    const el = ref.current;
    const c = el?.children[idx];
    if (!c) return;
    const left = c.offsetLeft - (el.clientWidth - c.clientWidth) / 2;
    if (Math.abs(el.scrollLeft - left) > 2) el.scrollTo({ left, behavior: first.current ? 'auto' : 'smooth' });
    first.current = false;
    setShown(idx);
  }, [idx, list.length]);

  const settle = () => {
    const el = ref.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0, bd = Infinity;
    [...el.children].forEach((c, i) => {
      const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid);
      if (d < bd) { bd = d; best = i; }
    });
    setShown(best);
    const x = list[best];
    if (x && x.id !== selId) onSel(x.id);
  };
  const onScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(settle, 140);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  if (!list.length) return null;
  return (
    <div className="map-strip-wrap">
      <div className="map-strip" ref={ref} onScroll={onScroll}>
        {list.map((x, i) => (
          <div key={x.id} className="map-slide">
            {x.render ? x.render() : x.f ? <FlightRow f={x.f} ctx={ctx} onClick={() => onOpen(x)} /> : <StayRow s={x.s} ctx={ctx} onClick={() => onOpen(x)} />}
            {list.length > 1 && <span className="map-idx num" aria-label={t('list.nOfM', { m: list.length, i: i + 1 })}>{i + 1} / {list.length}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Gap({ prev, next }) {
  const l = layover(prev, next);
  if (!l) return null;
  const txt = l.minutes != null ? fmtDuration(l.minutes) : l.days > 0 ? t('dur.days', { n: l.days }) : t('list.sameDay');
  return <div className="gap">{city(prev.to)} <span>{t('list.stay', { t: txt })}</span></div>;
}

export function RowList({ list, ctx, selectedId, onOpen, onDelete, swipe, picking, onPick }) {
  const out = [];
  list.forEach((f, i) => {
    const prev = list[i - 1];
    if (prev && prev.tripId && prev.tripId === f.tripId) out.push(<Gap key={`g${f.id}`} prev={prev} next={f} />);
    if (picking) {
      out.push(<div key={f.id} className="rowwrap"><FlightRow f={f} ctx={ctx} pick={picking.has(f.id)} onClick={() => onPick(f.id)} /></div>);
      return;
    }
    const row = <FlightRow f={f} ctx={ctx} selected={selectedId === f.id} onClick={() => onOpen(f.id)} />;
    out.push(onDelete ? <SwipeRow key={f.id} id={f.id} swipe={swipe} onDelete={onDelete}>{row}</SwipeRow> : <div key={f.id} className="rowwrap">{row}</div>);
  });
  return <div>{out}</div>;
}

// 항공편과 숙박을 날짜순으로 섞어서 (숙박이 끼어들면 그 앞까지 항공편 묶음을 끊음)
function MixedList({ list, stays, rp, onStay, desc }) {
  if (!stays.length) return <RowList list={list} {...rp} />;
  const out = [];
  let chunk = [];
  const flush = () => { if (chunk.length) out.push(<RowList key={`c${out.length}`} list={chunk} {...rp} />); chunk = []; };
  let i = 0, j = 0;
  while (i < list.length || j < stays.length) {
    const st = stays[j], f = list[i];
    const stayFirst = st && (!f || (desc ? st.checkIn > f.date : st.checkIn < f.date));
    if (stayFirst) {
      flush();
      out.push(<div key={`s${st.id}`} className="rowwrap"><StayRow s={st} ctx={rp.ctx} onClick={() => onStay(st.id)} /></div>);
      j++;
    } else {
      chunk.push(f);
      i++;
    }
  }
  flush();
  return <>{out}</>;
}

// 왼쪽으로 밀면 삭제 버튼이 나옴 (한 번에 하나만 열림)
const DEL_W = 88;
function SwipeRow({ id, swipe, onDelete, children }) {
  const open = swipe?.open === id;
  const g = useRef(null);
  const block = useRef(false);
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const base = open ? -DEL_W : 0;
  const down = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    g.current = { x: e.clientX, y: e.clientY, axis: null };
  };
  const move = (e) => {
    const s = g.current;
    if (!s) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      s.axis = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y';
      if (s.axis === 'x') {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
        setDrag(true);
        if (swipe.open && swipe.open !== id) swipe.setOpen(null);
      }
    }
    if (s.axis !== 'x') return;
    setDx(Math.max(-DEL_W - 36, Math.min(0, base + mx)) - base);
  };
  const up = () => {
    const s = g.current;
    g.current = null;
    if (!s || s.axis !== 'x') return;
    block.current = true;
    const pos = base + dx;
    setDrag(false);
    setDx(0);
    swipe.setOpen(pos < -DEL_W / 2 ? id : null);
  };
  const clickCapture = (e) => {
    if (block.current) {
      block.current = false;
      e.preventDefault();
      e.stopPropagation();
    } else if (open) {
      e.preventDefault();
      e.stopPropagation();
      swipe.setOpen(null);
    }
  };
  return (
    <div className={`swipe ${open || drag ? 'opening' : ''}`}>
      <button className="swipe-del" onClick={() => { swipe.setOpen(null); onDelete(id); }} tabIndex={open ? 0 : -1} aria-hidden={!open}>
        <Icon name="trash" size={18} />{t('list.delete')}
      </button>
      <div
        className="swipe-front"
        style={{ transform: `translateX(${base + dx}px)`, transition: drag ? 'none' : 'transform .22s ease' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={clickCapture}
      >
        {children}
      </div>
    </div>
  );
}

export function Head({ title, right }) {
  return (
    <div className="head">
      <h1>{title}</h1>
      {right}
    </div>
  );
}

const pct1 = (x) => `${Math.floor(Math.min(1, x) * 1000) / 10}%`;
// 예정 항공편까지 탄 뒤 남는 양 문구
const remPlanText = (o, mi = true) => (o.doneWithPlan ? t('rem.done') : t('rem.left', { x: [o.remMiPlan > 0 && mi ? t('rem.mi', { n: fmtNum(o.remMiPlan) }) : null, o.remPtPlan > 0 ? t('rem.pt', { n: fmtNum(o.remPtPlan) }) : null].filter(Boolean).join(' · ') }));

/* ───────── 등급 요약 띠 ───────── */
export function TierStrip({ goals, profile, onClick }) {
  const g = goals.headline;
  const tier = TIER[profile?.tier || 'SKYPASS'];
  if (!g) {
    return (
      <button className="strip" onClick={onClick}>
        <div><div className="t">{tier.name}</div><div className="v">{t('strip.top')}</div></div>
      </button>
    );
  }
  const o = g.options[g.best];
  const mi = o.parts.some((x) => x.unit === 'mi');
  return (
    <button className="strip" onClick={onClick} aria-label={t('strip.view')}>
      <div>
        <div className="t">{tier.name}{g.kind === 'retain' ? t('as.keep') : ` → ${TIER[g.target].name}`}</div>
        <div className="v num">
          {g.done ? t('strip.done') : mi ? t('strip.remMi', { n: fmtNum(o.remMi) }) : t('strip.remPt', { n: fmtNum(o.remPt) })}
          {!g.done && o.all > o.conf + 1e-9 && <small className="strip-plan">{t('strip.withPlan', { p: pct1(o.all) })}</small>}
        </div>
      </div>
      <div className="num" style={{ fontWeight: 800, fontSize: 18 }}>{Math.floor(o.conf * 100)}%</div>
      <Bar conf={o.conf} plan={o.all - o.conf} thin />
    </button>
  );
}

/* ───────── 맨 위 띠: 지갑 순서대로 옆으로 넘기기 ───────── */
export function TierCarousel({ ctx, goals, alliance, onProgram, onAddProgram }) {
  const ref = useRef(null);
  const [at, setAt] = useState(0);
  const all = walletOf(ctx.profile);
  const list = alliance === 'ALL' ? all : all.filter((w) => PROGRAMS[w.program]?.alliance === alliance);
  const slides = list.map((w) =>
    w.program === 'KE' ? <TierStrip key="KE" goals={goals} profile={ctx.profile} onClick={() => onProgram('KE')} />
      : w.program === 'AS' ? <AsStrip key="AS" prog={w} ctx={ctx} onClick={() => onProgram('AS')} />
      : w.program === 'WE' ? <PaStrip key="WE" ctx={ctx} onClick={() => onProgram('WE')} />
      : w.program === 'SQ' ? <KfStrip key="SQ" prog={w} ctx={ctx} onClick={() => onProgram('SQ')} />
      : w.program === 'ALL' ? <AcStrip key="ALL" prog={ctx.acProg || w} ctx={ctx} onClick={() => onProgram('ALL')} /> : null,
  ).filter(Boolean);
  if (!slides.length) {
    const add = alliance === 'OW' ? ['AS', t('alliance.OW'), t('strip.addOW')] : alliance === 'ST' ? ['KE', t('alliance.ST'), t('strip.addST')] : alliance === 'SA' ? ['SQ', t('alliance.SA'), t('strip.addSA')] : alliance === 'HOTEL' ? ['ALL', t('list.chipHotel'), t('strip.addHotel')] : alliance === 'ALL' ? [null, t('strip.wallet'), t('strip.addAny')] : null;
    slides.push(
      add ? (
        <button key="add" className="strip add" onClick={() => onAddProgram(add[0])}>
          <div><div className="t">{add[1]}</div><div className="v" style={{ fontSize: 16 }}>{add[2]}</div></div>
          <Icon name="plus" size={20} />
        </button>
      ) : (
        <div key="soon" className="strip add">
          <div><div className="t">{t('alliance.SA')}</div><div className="v" style={{ fontSize: 16 }}>{t('strip.saSoon')}</div></div>
        </div>
      ),
    );
  }
  const onScroll = () => {
    const el = ref.current;
    if (el) setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  return (
    <div className="tstrip-wrap">
      <div className="tstrip" ref={ref} onScroll={onScroll}>
        {slides.map((x, i) => <div className="tslide" key={i}>{x}</div>)}
      </div>
      {slides.length > 1 && (
        <div className="tdots" aria-hidden="true">{slides.map((_, i) => <i key={i} className={i === Math.min(at, slides.length - 1) ? 'on' : ''} />)}</div>
      )}
    </div>
  );
}

const CHIPS = () => [['ALL', t('list.chipAll')], ...ALLIANCES.map((a) => [a.id, a.short || a.name]), ['HOTEL', t('list.chipHotel')]];

/* ───────── 항공편 목록 ───────── */
export function FlightsView({ ctx, goals, selectedId, onOpen, onAdd, onSample, onFlighty, onDelete, onProgram, onAddProgram, onOpenStay, onAddStay, alliance = 'ALL', setAlliance, onAircraft, picking, setPicking, onGroup, head, banner }) {
  const { flights, today } = ctx;
  const [showPast, setShowPast] = useState(false);
  const [openId, setOpenId] = useState(null);
  const swipe = { open: openId, setOpen: setOpenId };
  const pickOne = (id) => setPicking((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const sorted = useMemo(() => sortFlights(alliance === 'ALL' ? flights : flights.filter((f) => allianceOf(f) === alliance)), [flights, alliance]);
  // 숙박: 전체·호텔에서만, 피킹(여정 묶기) 중에는 숨김
  const stays = ctx.stays || [];
  const showStays = !picking && (alliance === 'ALL' || alliance === 'HOTEL');
  const stUp = showStays ? stays.filter((x) => stayDate(x) >= today).sort((a, b) => a.checkIn.localeCompare(b.checkIn)) : [];
  const stPast = showStays ? stays.filter((x) => stayDate(x) < today).sort((a, b) => b.checkIn.localeCompare(a.checkIn)) : [];
  const chips = CHIPS().filter(([id]) => id !== 'HOTEL' || ctx.acProg || stays.length);
  const upcoming = sorted.filter((f) => f.date >= today);
  const past = sorted.filter((f) => f.date < today).reverse();
  return (
    <>
      {head}
      {banner}
      <TierCarousel ctx={ctx} goals={goals} alliance={alliance} onProgram={onProgram} onAddProgram={onAddProgram} />
      {flights.length > 0 && onAircraft && <AircraftStrip flights={flights} today={today} onClick={onAircraft} />}
      {!flights.length && !stays.length ? (
        <div className="empty fade-in">
          <svg width="150" height="70" viewBox="0 0 150 70" aria-hidden="true">
            <path d="M12 58 Q75 -10 138 58" fill="none" stroke="var(--sky)" strokeWidth="2.5" strokeDasharray="5 6" strokeLinecap="round" />
            <circle cx="12" cy="58" r="5" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2.5" />
            <circle cx="138" cy="58" r="5" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2.5" />
            <g transform="translate(66 6) rotate(90 9 9)" fill="var(--ink)"><path d="M18 11.6v-1.5l-6-3.8V2.6a1.1 1.1 0 0 0-2.3 0v3.7l-6 3.8v1.5l6-1.9v3.8l-1.5 1.1v1.2l2.6-.8 2.6.8v-1.2l-1.4-1.1V9.7z" /></g>
          </svg>
          <h2>{t('list.empty.title')}</h2>
          <p>{t('list.empty.body')}</p>
          <button className="btn primary" onClick={onAdd}><Icon name="plus" size={18} />{t('nav.addFlight')}</button>
          {onFlighty && <button className="btn sky sm" onClick={onFlighty}>{t('list.importFlighty')}</button>}
          <button className="btn ghost sm" onClick={onSample}>{t('list.trySample')}</button>
        </div>
      ) : (
        <>
          <div className="pick-head">
            {picking ? (
              <>
                <span>{t('list.pickTitle', { b: '\u0000' }).split('\u0000').map((x, i) => <span key={i}>{i ? <b>{t('list.pickTitleB')}</b> : null}{x}</span>)}</span>
                <button className="link" onClick={() => setPicking(null)}>{t('list.cancel')}</button>
              </>
            ) : (
              <>
                {setPicking && flights.length > 1 && <button className="btn sm sky" onClick={() => { setPicking(new Set()); setShowPast(true); }}><Icon name="list" size={15} />{setAlliance ? t('list.group') : t('list.groupPick')}</button>}
                {setAlliance && (
                  <div className="achips" role="tablist" aria-label={t('list.alliance')}>
                    {chips.map(([id, label]) => (
                      <button key={id} role="tab" aria-selected={alliance === id} className={alliance === id ? 'on' : ''} onClick={() => setAlliance(id)}>{label}</button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          {(() => {
            const rp = { ctx, selectedId, onOpen, onDelete, swipe, picking, onPick: pickOne };
            const what = alliance === 'HOTEL' ? t('list.whatStay') : stays.length && alliance === 'ALL' ? t('list.whatPlan') : t('list.whatFlight');
            const cnt = (f, st) => [f ? t('list.cntFlights', { n: f }) : '', st ? t('list.cntStays', { n: st }) : ''].filter(Boolean).join(' · ') || '0';
            const pastN = past.length + stPast.length;
            // 지난 것: 항공편·숙박을 합쳐 최근 4건만 먼저
            const merged = [...past.map((f) => ({ k: 'f', d: f.date, x: f })), ...stPast.map((x) => ({ k: 's', d: x.checkIn, x }))]
              .sort((a, b) => b.d.localeCompare(a.d) || (a.k === b.k ? 0 : a.k === 'f' ? -1 : 1));
            const shown = showPast ? merged : merged.slice(0, 4);
            const pastF = shown.filter((m) => m.k === 'f').map((m) => m.x);
            const pastS = shown.filter((m) => m.k === 's').map((m) => m.x);
            return (
              <>
                <div className="section-h"><span>{t('list.upcoming', { what })}</span><span className="faint num">{cnt(upcoming.length, stUp.length)}</span></div>
                {upcoming.length || stUp.length ? <MixedList list={upcoming} stays={stUp} rp={rp} onStay={onOpenStay} /> : <p className="pad muted" style={{ margin: '4px 20px 10px' }}>{alliance === 'ALL' ? t('list.noneFlights') : alliance === 'HOTEL' ? t('list.noneStays') : t('list.noneAlliance', { a: CHIPS().find((c) => c[0] === alliance)?.[1] })}</p>}
                {alliance === 'HOTEL' && onAddStay && <div className="pad" style={{ margin: '8px 0' }}><button className="btn ghost block" onClick={onAddStay}><Icon name="plus" size={17} />{t('list.addStay')}</button></div>}
                {pastN > 0 && (
                  <>
                    <div className="section-h"><span>{t('list.past', { what })}</span><span className="faint num">{cnt(past.length, stPast.length)}</span></div>
                    <MixedList list={pastF} stays={pastS} rp={rp} onStay={onOpenStay} desc />
                    {pastN > 4 && <button className="btn sm ghost more" onClick={() => setShowPast((v) => !v)}>{showPast ? t('list.collapse') : t('list.morePast', { what, n: pastN - 4 })}</button>}
                  </>
                )}
              </>
            );
          })()}
          {onDelete && !picking && <p className="help" style={{ margin: '14px 20px 0', textAlign: 'center' }}>{t('list.swipeHint')}</p>}
          {picking && <PickBar flights={sorted} picking={picking} setPicking={setPicking} onGroup={onGroup} />}
          {onFlighty && <button className="link imp-link" onClick={onFlighty}>{t('list.importFlighty')}</button>}
        </>
      )}
    </>
  );
}

// 고른 항공편 묶기 바: 한 편만 골랐으면 돌아오는 편(또는 이어지는 편) 추천
function PickBar({ flights, picking, setPicking, onGroup }) {
  const chosen = flights.filter((f) => picking.has(f.id));
  let hint = null;
  if (chosen.length >= 1) {
    const first = chosen[0], last = chosen[chosen.length - 1];
    const within = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
    hint = flights.find((f) => !picking.has(f.id) && f.date >= last.date && within(last.date, f.date) <= 60 && f.from === last.to && (f.to === first.from || chosen.length === 1)) || null;
  }
  return (
    <div className="pick-bar">
      <div className="pick-line num">
        <span><b>{t('list.cntFlights', { n: chosen.length })}</b> {t('pick.selected')}{chosen.length ? ` · ${chosen.map((f) => f.from).concat(chosen[chosen.length - 1].to).join('→')}` : ''}</span>
        {chosen.length > 0 && <button className="link" onClick={() => setPicking(new Set())}>{t('pick.clear')}</button>}
      </div>
      {hint && (
        <button className="pick-hint num" onClick={() => setPicking((p) => new Set([...p, hint.id]))}>
          <Icon name="plus" size={14} />{t('pick.add', { what: hint.to === chosen[0].from ? t('pick.return') : t('pick.next') })}{hint.airline} {hint.flightNo} · {fmtDate(hint.date, { weekday: false })} {hint.from}→{hint.to}
        </button>
      )}
      <button className="btn primary block" disabled={chosen.length < 2} onClick={onGroup}>{chosen.length < 2 ? t('pick.need2') : t('pick.groupN', { n: chosen.length })}</button>
    </div>
  );
}

/* ───────── 알래스카 적립 카드 (항공편 상세) ───────── */
function AsEarnCard({ f, ctx }) {
  const prog = ctx.asProg;
  const m = methodFor(prog, f.date);
  const r = spFor(f, m);
  const yr = +f.date.slice(0, 4);
  const s = prog ? asSummary(prog, ctx.flights, ctx.today, yr) : null;
  const cat = asCategory(f);
  const past = f.date < ctx.today;
  return (
    <>
      <div className="card">
        <div className="card-h"><span>{t('asd.title')}</span><span className="badge cr-AS">{METHOD[m].name}</span></div>
        <div className="calc num">
          <span className="muted">{t('asd.calc')}</span><b style={{ fontSize: 14 }}>{r.why}</b>
          {!f.award && (m === 'legacy' || !isOwn(f.airline)) && <><span className="muted">{t('asd.seat')} {cat.how === 'table' ? t('asd.seatTable', { c: f.cls }) : cat.how === 'guess' ? t('asd.seatGuess') : ''}</span><b style={{ fontSize: 14 }}>{m === 'legacy' ? (['C', 'F'].includes(cat.cat) ? t('asd.legacyBizFirst') : t('asd.legacyEco')) : `${CAT[cat.cat].name} ${CAT[cat.cat].rate}%`}</b></>}
          <div className="eq">
            <span className="muted">{past ? t('asd.earned') : t('asd.earning')}</span>
            <b>{fmtNum(r.sp)}<small style={{ fontSize: 14, marginLeft: 3 }}>SP</small></b>
          </div>
        </div>
        {r.est && <div className="notice" style={{ marginTop: 10 }}>{f.award ? t('asd.estAward') : isOwn(f.airline) ? t('asd.estOwn') : t('asd.estClass')}</div>}
        {!prog && <div className="notice" style={{ marginTop: 10 }}>{t('asd.noProg')}</div>}
      </div>
      {m === 'legacy' ? (
        <div className="card"><p className="muted" style={{ margin: 0, fontSize: 14 }} dangerouslySetInnerHTML={{ __html: t('asd.rule2026') }} /></div>
      ) : (
        <div className="card">
          <div className="card-h"><span>{t('asd.byMethod')}</span></div>
          <div className="mini3 num">
            {METHODS.map((x) => {
              const v = spFor(f, x.id);
              return <div key={x.id} className={x.id === m ? 'on' : ''}><span>{x.short}{x.id === m ? t('asd.mine') : ''}</span><b>{fmtNum(v.sp)}{v.est ? '*' : ''}</b></div>;
            })}
          </div>
        </div>
      )}
      {s && s.next && (
        <div className="card">
          <div className="card-h"><span>{t('asd.contrib', { y: yr, g: s.goal })}</span><span className="faint">{past ? t('common.confirmed') : t('common.planned')}</span></div>
          <div className="contrib num">
            <div className="row">
              <span>+{fmtNum(r.sp)} SP</span>
              <b>{((r.sp / s.next.sp) * 100).toFixed(1)}%</b>
              <Bar conf={past ? r.sp / s.next.sp : 0} plan={past ? 0 : r.sp / s.next.sp} thin />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ───────── 항공편 상세 ───────── */
// 예약번호(PNR): 눌러서 입력, 복사 버튼. 내 기록에만 저장 (친구에게 안 보임)
function PnrCard({ f, onSave }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(f.pnr || '');
  const [copied, setCopied] = useState(false);
  const save = () => {
    setEdit(false);
    const x = v.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    setV(x);
    if (x !== (f.pnr || '')) onSave(f.id, x);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(f.pnr); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 무시 */ }
  };
  return (
    <div className="pad" style={{ marginTop: 14 }}>
      <div className="pnr-card">
        <Icon name="ticket" size={20} />
        {edit ? (
          <input className="input pnr-in num" autoFocus value={v} maxLength={12} placeholder={t('fd.pnrPh')} autoCapitalize="characters" autoComplete="off" spellCheck={false}
            onChange={(e) => setV(e.target.value.toUpperCase())} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        ) : (
          <button type="button" className="pnr-v" onClick={() => setEdit(true)}>
            <b className="num">{f.pnr || t('fd.pnrAdd')}</b>
            <small>{t('fd.pnr')}</small>
          </button>
        )}
        {!edit && f.pnr ? <button type="button" className="btn sm" onClick={copy}>{copied ? t('fd.pnrCopied') : t('fd.pnrCopy')}</button> : null}
      </div>
    </div>
  );
}

export function DetailView({ f, ctx, mobile, onClose, onEdit, onDelete, onOpen, onPnr, onCabin }) {
  const { flights, trips, profile, today } = ctx;
  const a = findAirport(f.from), b = findAirport(f.to);
  const e = earnedMiles(f);
  const p = flightPoints(f);
  const cost = flightCost(f, flights, trips, ctx.asProg);
  const isAS = f.program === 'AS';
  const isKF = f.program === 'SQ';
  const isPAf = f.program === 'WE';
  const units = isAS ? flightSP(f, ctx.asProg).sp : isKF ? emFor(f).em : isPAf ? paMilesFor(f).mi : e;
  const U = isAS ? t('unit.point') : isKF ? 'EM' : t('unit.mile');
  const trip = f.tripId ? trips[f.tripId] : null;
  const sibs = f.tripId ? tripFlights(flights, f.tripId) : [f];
  const contrib = contributionOf(f, profile);
  const d = daysBetween(today, f.date);
  const km = f.baseMiles ? Math.round(f.baseMiles * 1.609344) : null;
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="fade-in">
      <div className="dhead">
        <AirlineMark code={f.airline} />
        <div>
          <div className="k num">{f.airline} {f.flightNo} · {fmtDate(f.date, { year: true })}</div>
          <h2>{routeTitle(f)}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
      </div>
      <div style={{ padding: '4px 20px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {d < 0 ? <span className="badge good"><Icon name="check" size={13} stroke={3} />{t('fd.flownConf')}</span> : d === 0 ? <span className="badge">{t('fd.today')}</span> : <span className="badge">{t('fd.dPlan', { d })}</span>}
        <CabinBadge f={f} />
        <span className="badge gray">{AIRLINE[f.airline]?.name || f.airline}</span>
        {(f.aircraft || f.reg) && <span className="badge gray"><Icon name="plane" size={12} />{[f.aircraft, f.reg].filter(Boolean).join(' · ')}</span>}
        {viaOf(f) && <span className="badge gray">{t('via.badge', { c: city(viaOf(f)) })}</span>}
        {isDomestic(f.from, viaOf(f), f.to) ? <span className="badge gray">{t('fd.dom')}</span> : <span className="badge gray">{t('fd.intl')}</span>}
      </div>
      {mobile && (
        <div className="mini-map">
          <Globe flights={[f]} selectedId={f.id} today={today} interactive={false} />
        </div>
      )}
      <div className="leg" style={{ marginTop: 10 }}>
        <div className="ap">{f.from} · {airportName(a) || t('fd.noAirport')}</div>
        <div className="tm num">{f.dep || '—'}</div>
        <div className="sub">{t('fd.dep', { d: fmtDate(f.date) })}</div>
      </div>
      <div className="legline num"><Icon name="plane" size={14} />{viaOf(f) && <span>{t('via.total')}</span>}{f.baseMiles ? `${fmtNum(f.baseMiles)} mi · ${fmtNum(km)} km` : t('list.noDistance')}</div>
      {viaOf(f) && (
        <>
          <div className="leg stop">
            <div className="ap">{viaOf(f)} · {airportName(findAirport(viaOf(f))) || t('fd.noAirport')}</div>
            <div className="sub">{t('via.note')}</div>
          </div>
          <div className="legline"><Icon name="plane" size={14} /></div>
        </>
      )}
      <div className="leg">
        <div className="ap">{f.to} · {airportName(b) || t('fd.noAirport')}</div>
        <div className="tm num">{f.arr || '—'}{+f.arrOffset ? <sup>+{f.arrOffset}</sup> : null}</div>
        <div className="sub">{t('fd.arr')}</div>
      </div>

      {onCabin && <CabinFix key={`c${f.id}`} f={f} onSave={onCabin} />}
      {onPnr && <PnrCard key={f.id} f={f} onSave={onPnr} />}
      <MealPhotos key={`m${f.id}`} f={f} store={ctx.photos} />

      {ctx.together?.get(f.id) && (
        <div className="pad" style={{ marginTop: 14 }}>
          <div className="card together-card">
            <div className="card-h"><span>{t('fd.friends')}</span></div>
            {ctx.together.get(f.id).map((fr) => (
              <div key={fr.uid} className="tg-row">
                <FriendFace fr={fr} size={32} />
                <b>{fr.name || t('common.friend')}</b>
                <span className="muted" style={{ fontSize: 13 }}>{t('fd.together', { code: `${f.airline} ${f.flightNo}` })}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="pad" style={{ marginTop: 14 }}>
        {f.program === 'WE' ? <PaEarnCard f={f} ctx={ctx} /> : f.program === 'SQ' ? <KfEarnCard f={f} ctx={ctx} prog={ctx.kfProg} /> : f.program === 'AS' ? <AsEarnCard f={f} ctx={ctx} /> : (
        <div className="card">
          <div className="card-h"><span>{t('fd.keEarn')}</span><span className={`badge ${f.credit === 'ST' || f.credit === 'OT' ? `cr-${f.credit}` : 'gray'}`}>{CREDIT[f.credit]?.label}</span></div>
          {f.credit === 'NONE' ? (
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('fd.notCounted')}</p>
          ) : (
            <div className="calc num">
              <span className="muted">{t('fd.segMiles')} <span className={`src ${f.baseSource || ''}`}>{sourceLabel(f.baseSource)}</span></span>
              <b>{fmtNum(f.baseMiles)}</b>
              <span className="muted">{t('fd.rate')}{f.cls ? t('fd.class', { c: f.cls.toUpperCase() }) : ''}</span>
              <b>× {f.rate ?? 100}%</b>
              {f.milesOverride != null && <><span className="muted">{t('fd.override')}</span><b>{t('fd.applied')}</b></>}
              <div className="eq">
                <span className="muted">{t('fd.earnMi')}{p ? t('fd.segPts', { p }) : ''}</span>
                <b>{fmtNum(e)}<small style={{ fontSize: 14, marginLeft: 3 }}>{t('unit.mile')}</small></b>
              </div>
            </div>
          )}
        </div>
        )}

        {!contrib.excluded && contrib.rows.length > 0 && (
          <div className="card">
            <div className="card-h"><span>{t('fd.contrib')}</span><span className="faint">{d < 0 ? t('common.confirmed') : t('common.planned')}</span></div>
            <div className="contrib num">
              {contrib.rows.map((r) => (
                <div className="row" key={r.label}>
                  <span>{r.label}</span>
                  <b>+{fmtNum(r.value)} <span className="faint" style={{ fontWeight: 600 }}>({((r.value / r.of) * 100).toFixed(r.value / r.of < 0.01 ? 2 : 1)}%)</span></b>
                  <Bar conf={d < 0 ? r.value / r.of : 0} plan={d < 0 ? 0 : r.value / r.of} thin />
                </div>
              ))}
            </div>
          </div>
        )}
        {contrib.excluded && f.credit !== 'NONE' && (
          <div className="card"><p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('fd.inBaseline', { d: fmtDot(baselineDate(profile)) })}</p></div>
        )}

        <div className="card">
          <div className="card-h"><span>{t('fd.cost')}</span>{trip?.priceMode === 'total' && <span className="faint">{t('fd.split', { u: isAS ? t('fd.splitSP') : t('fd.splitMi') })}</span>}</div>
          {cost == null ? (
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('fd.priceHint', { u: U })} <button className="link" onClick={onEdit}>{t('fd.enterPrice')}</button></p>
          ) : (
            <div className="kv num">
              {trip?.priceMode === 'total' && <div><span className="k">{t('fd.tripTotal', { n: sibs.length })}</span><span className="v">{fmtWon(trip.price)}</span></div>}
              <div><span className="k">{t('fd.segPrice')}</span><span className="v">{fmtWon(cost)}</span></div>
              <div><span className="k">{t('fd.perUnit', { u: U })}{isAS ? t('fd.perUnitSP') : ''}</span><span className="v" style={{ fontSize: 18 }}>{units > 0 ? fmtWon(cost / units) : '–'}</span></div>
            </div>
          )}
        </div>

        {sibs.length > 1 && (
          <div className="card">
            <div className="card-h"><span>{t('fd.sameTrip')}</span><span className="faint">{t('fd.segsN', { n: sibs.length })}</span></div>
            {sibs.map((s) => (
              <button key={s.id} className={`sib ${s.id === f.id ? 'cur' : ''}`} onClick={() => onOpen(s.id)}>
                <AirlineMark code={s.airline} size="sm" />
                <span>{s.from} → {s.to}</span>
                <span className="r num">{fmtDate(s.date, { weekday: false })} · {t('unit.miles', { n: fmtNum(earnedMiles(s)) })}</span>
              </button>
            ))}
          </div>
        )}
        {f.note && <div className="card"><div className="card-h">{t('fd.memo')}</div><p style={{ margin: 0 }}>{f.note}</p></div>}
      </div>
      <div className="actions">
        <button className="btn" onClick={onEdit}><Icon name="edit" size={17} />{sibs.length > 1 ? t('fd.editTrip') : t('fd.edit')}</button>
        {confirm ? (
          <button className="btn danger" onClick={() => onDelete(f.id)}>{t('fd.reallyDelete')}</button>
        ) : (
          <button className="btn danger" onClick={() => setConfirm(true)}><Icon name="trash" size={17} />{t('list.delete')}</button>
        )}
      </div>
    </div>
  );
}

/* ───────── 등급 현황 ───────── */
function MethodBlock({ o, i, done }) {
  const mi = o.parts.some((x) => x.unit === 'mi');
  const unit = (u) => (u === 'pt' ? t('unit.point') : t('unit.mile'));
  const remTxt = o.done ? t('goal.doneEx') : t('goal.remLeft', { x: [o.remMi > 0 ? t('goal.remMiSp', { n: fmtNum(o.remMi) }) : null, o.remPt > 0 ? t('goal.remPtSp', { n: fmtNum(o.remPt) }) : null].filter(Boolean).join(' · ') });
  return (
    <div className="method">
      <span className="badge">{t('goal.method', { n: i + 1 })}</span>
      <div className="lbl">{o.label}</div>
      {o.note && <div className="note">{o.note}</div>}
      {o.parts.map((p, k) => (
        <div className="part" key={k}>
          {o.parts.length > 1 && (
            <div className="pl num"><span>{p.label}</span><span>{fmtNum(p.conf)}{p.plan > 0 && <span className="faint"> (+{fmtNum(p.plan)})</span>} / {fmtNum(p.target)}</span></div>
          )}
          <Bar conf={p.confPct} plan={p.allPct - p.confPct} done={done && p.confPct >= 1} />
        </div>
      ))}
      <div className="foot num">
        <b>{remTxt}</b>
        {o.parts.length === 1 && <span className="muted">{fmtNum(o.parts[0].target)} {unit(o.parts[0].unit)}</span>}
      </div>
      {!o.done && (
        <div className="help num plan-line" style={{ marginTop: 4 }}>
          <span>{t('goal.now')}<b>{pct1(o.conf)}</b></span>
          {o.all > o.conf + 1e-9 ? <span>{t('goal.withPlan')}<b className="pl">{pct1(o.all)}</b> · {remPlanText(o, mi)}</span> : <span className="faint">{t('goal.noPlan')}</span>}
        </div>
      )}
    </div>
  );
}

function GoalCard({ g }) {
  const status = g.done ? <span className="badge good"><Icon name="check" size={13} stroke={3} />{t('goal.done')}</span> : g.doneWithPlan ? <span className="badge">{t('goal.doneWithPlan')}</span> : <span className="badge gray">{Math.floor(g.options[g.best].conf * 100)}%</span>;
  const [open, setOpen] = useState(false);
  const shown = open ? g.options : [g.options[g.best]];
  return (
    <div className="card gcard">
      <div className="top">
        <div><h4>{g.title}</h4><div className="sc">{g.scope}{g.deadline ? t('goal.until', { d: fmtDot(g.deadline) }) : ''}</div></div>
        {status}
      </div>
      {shown.map((o) => (
        <div key={o.label} style={{ marginTop: 12 }}>
          <div className="pl num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6, gap: 8 }}>
            <span className="muted">{o.label}</span>
            <b>{o.done ? t('goal.complete') : t('rem.left', { x: [o.remMi > 0 ? t('rem.mi', { n: fmtNum(o.remMi) }) : null, o.remPt > 0 ? t('goal.ptShort', { n: fmtNum(o.remPt) }) : null].filter(Boolean).join(' · ') })}</b>
          </div>
          {o.parts.map((p, k) => (
            <div key={k} style={{ marginTop: k ? 8 : 0 }}>
              {o.parts.length > 1 && <div className="help num" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}><span>{p.label}</span><span>{fmtNum(p.conf)}{p.plan > 0 ? <span className="pl"> +{fmtNum(p.plan)}</span> : null} / {fmtNum(p.target)}{p.unit === 'pt' ? 'P' : ''}</span></div>}
              <Bar conf={p.confPct} plan={p.allPct - p.confPct} thin done={p.confPct >= 1} />
            </div>
          ))}
          {!o.done && (
            <div className="help num plan-line" style={{ marginTop: 6 }}>
              <span>{t('goal.now')}<b>{pct1(o.conf)}</b></span>
              {o.all > o.conf + 1e-9 ? <span>{t('goal.withPlan')}<b className="pl">{pct1(o.all)}</b> · {remPlanText(o, o.parts.some((x) => x.unit === 'mi'))}</span> : <span className="faint">{t('goal.noPlan')}</span>}
            </div>
          )}
        </div>
      ))}
      {g.options.length > 1 && <button className="link" style={{ fontSize: 13, marginTop: 10 }} onClick={() => setOpen((v) => !v)}>{open ? t('list.collapse') : t('goal.moreOpts', { n: g.options.length - 1 })}</button>}
      {g.editable && <p className="help" style={{ margin: '8px 0 0' }}>{t('goal.selectEditable')}</p>}
    </div>
  );
}

export function TierView({ ctx, goals, stats, head, onSettings, friendsBox }) {
  const { profile, today, user } = ctx;
  const tier = TIER[profile?.tier || 'SKYPASS'];
  const h = goals.headline;
  const others = goals.goals.filter((g) => g !== h);
  const best = h ? h.options[h.best] : null;
  const mileOpt = h ? h.options.find((o) => o.parts.every((p) => p.unit === 'mi')) || best : null;
  const dleft = profile?.periodEnd ? daysBetween(today, profile.periodEnd) : null;
  const deadline = h?.deadline;
  const monthsLeft = deadline ? Math.max(1, daysBetween(today, deadline) / 30.44) : null;
  const tierIdx = TIERS.findIndex((x) => x.id === tier.id);
  const R = goals.rules;
  const man = (n) => t('tier.capMan', { n: fmtNum(n / 1e4) });
  const caps = [t('tier.capJoin'), `${man(R.mcQualify.total)} · ${R.mcQualify.points}P`, t('tier.cap2y', { x: `${man(R.select.miles)} · ${R.select.points}P` }), t('tier.capLife', { x: man(R.premium.miles) }), t('tier.capLife', { x: man(R.million.miles) })];
  return (
    <>
      {head}
      <div className="tcard" style={{ background: tier.bg, color: tier.ink }}>
        <div>
          <div className="en">{tier.en}</div>
          <div className="ko">{tier.name}</div>
        </div>
        <div className="foot num">
          <span>{profile?.name || user?.name || t('tier.member')}</span>
          <span>{profile?.periodEnd && (tier.id === 'MC' || tier.id === 'MCS') ? `${t('tier.until', { d: fmtDot(profile.periodEnd) })}${dleft != null && dleft >= 0 ? ` · D-${dleft}` : ''}` : tier.id === 'MCP' || tier.id === 'MM' ? t('tier.lifetime') : ''}</span>
        </div>
      </div>

      {(() => {
        const tr = profile?.tier || 'SKYPASS';
        const later = (tr === 'MC' || tr === 'MCS') && profile?.periodStart > today;
        if (later) {
          return (
            <div className="notice info" style={{ margin: '12px 16px 0' }}>
              <span dangerouslySetInnerHTML={{ __html: t('tier.startLater', { tier: TIER[tr].name, d: fmtDot(profile.periodStart), n: daysBetween(today, profile.periodStart) }) }} />
            </div>
          );
        }
        const keys = tr === 'MC' || tr === 'MCS' ? ['perKE', 'perST', 'perOT', 'perPts'] : BASE_KEYS[tr] || [];
        if (!keys.length || keys.some((k) => +profile?.base?.[k] > 0)) return null;
        const since = tr === 'MC' || tr === 'MCS' ? t('tier.sinceStart', { d: profile?.periodStart ? `(${fmtDot(profile.periodStart)})` : '' }) : tr === 'SKYPASS' ? t('tier.sinceJoin') : t('tier.sinceAll');
        return (
          <div className="notice" style={{ margin: '12px 16px 0' }}>
            <span dangerouslySetInnerHTML={{ __html: t('tier.zeroBase', { since }) }} />{' '}
            <button className="link" onClick={onSettings}>{t('tier.enterBase')}</button>
          </div>
        );
      })()}
      {h ? (
        <div className="goal">
          <h3>{t(h.kind === 'retain' ? 'tier.toKeep' : 'tier.to', { tier: TIER[h.target].name })}</h3>
          <div className="scope">{h.scope}{deadline ? ` · ${fmtDot(profile.periodStart)} ~ ${fmtDot(deadline)}` : ''}</div>
          <div className="ringwrap">
            <Ring conf={best.conf} all={best.all}>
              <b className="num">{Math.floor(best.conf * 1000) / 10}%</b>
              <small>{t('tier.withPlanPct', { p: Math.floor(best.all * 1000) / 10 })}</small>
            </Ring>
            <div className="kv num">
              {mileOpt && (
                <>
                  <div><span className="k">{t('common.confirmed')}</span><span className="v">{fmtNum(mileOpt.parts[0].conf)}</span></div>
                  <div><span className="k">{t('common.planned')}</span><span className="v" style={{ color: 'var(--sky-ink)' }}>+{fmtNum(mileOpt.parts[0].plan)}</span></div>
                  <div><span className="k">{t('tier.target')}</span><span className="v">{fmtNum(mileOpt.parts[0].target)}</span></div>
                </>
              )}
              <div className="legend" style={{ marginTop: 4 }}><span>{t('common.confirmed')}</span><span className="p">{t('common.planned')}</span></div>
            </div>
          </div>
          <div style={{ marginTop: 8 }}>
            {h.options.map((o, i) => <MethodBlock key={i} o={o} i={i} done={h.done} />)}
          </div>
        </div>
      ) : (
        <div className="goal"><h3>{t('tier.topTitle')}</h3><div className="scope">{t('tier.topScope')}</div></div>
      )}

      {h && mileOpt && !h.done && (
        <div className="tiles num">
          <div className="tile"><div className="k">{t('tier.ifPlan')}</div><div className="v">{mileOpt.doneWithPlan ? t('goal.done') : t('rem.mi', { n: fmtNum(mileOpt.remMiPlan) })}</div><div className="s">{mileOpt.doneWithPlan ? t('tier.planEnough') : t('tier.needMore')}</div></div>
          <div className="tile"><div className="k">{t('tier.icnLax')}</div><div className="v">{mileOpt.remMiPlan > 0 ? t('tier.timesApprox', { n: (mileOpt.remMiPlan / (5973 * 2)).toFixed(1) }) : '–'}</div><div className="s">{t('tier.rate100')}</div></div>
          {monthsLeft != null && <div className="tile"><div className="k">{t('tier.daysLeft', { n: daysBetween(today, deadline) })}</div><div className="v">{t('tier.perMonth', { n: fmtNum(mileOpt.remMiPlan / monthsLeft) })}</div><div className="s">{t('tier.atPace')}</div></div>}
          <div className="tile"><div className="k">{t('tier.costLeft')}</div><div className="v">{stats.perMile && mileOpt.remMiPlan > 0 ? t('tier.approx', { x: fmtWonShort(stats.perMile * mileOpt.remMiPlan) }) : '–'}</div><div className="s">{stats.perMile ? t('tier.avgPerMile', { x: fmtWon(stats.perMile) }) : t('tier.priceToCalc')}</div></div>
        </div>
      )}

      {others.length > 0 && <div className="section-h"><span>{t('tier.otherGoals')}</span></div>}
      {others.map((g) => <GoalCard key={g.id} g={g} />)}

      {friendsBox && <FriendsSection ctx={ctx} box={friendsBox} />}

      <div className="section-h"><span>{t('tier.ladder')}</span></div>
      <div className="ladder">
        {TIERS.map((x, i) => (
          <div key={x.id} className={`rung ${i === tierIdx ? 'on' : i < tierIdx ? 'got' : ''}`} style={{ background: x.bg, color: x.ink }}>{x.name}</div>
        ))}
      </div>
      <div className="ladder-cap num">{caps.map((c) => <span key={c}>{c}</span>)}</div>

      <p className="basis">
        {profile?.tier === 'MC' || profile?.tier === 'MCS' ? t('tier.basisMC') : t('tier.basis')}
        {baselineDate(profile) ? t('tier.basisDate', { d: fmtDot(baselineDate(profile)) }) : ''}
        {t('tier.basisEnd')}{' '}
        <button className="link" onClick={onSettings}>{t('tier.editBase')}</button>
      </p>
    </>
  );
}

/* ───────── 비용 ───────── */
export function CostView({ ctx, goals, stats: keStats, asStats, avatar, onOpen, onOpenStay }) {
  const { today, profile, asProg } = ctx;
  // 스카이패스(마일당) ↔ 알래스카(포인트당): 지갑 순서대로, 기본은 1순위
  const modes = walletOf(profile).map((w) => w.program).filter((p) => p === 'KE' || (p === 'AS' && asProg) || (p === 'ALL' && ctx.acProg));
  const [mode0, setMode] = useState(null);
  const mode = modes.includes(mode0) ? mode0 : modes[0] || 'KE';
  const isAS = mode === 'AS';
  const isAC = mode === 'ALL';
  const stats = isAS ? asStats : keStats;
  const U = isAS ? t('unit.point') : t('unit.mile');
  const per = (v) => `${fmtWon(v)}/${U}`;
  const h = isAS ? null : goals.headline;
  // 알래스카는 달력 연도 기준: 내년 항공편이 잡혀 있으면 내년 기준으로 남은 양 계산
  const ny = +today.slice(0, 4) + 1;
  const asYr = isAS && ctx.flights.some((f) => f.program === 'AS' && +f.date.slice(0, 4) === ny) ? ny : +today.slice(0, 4);
  const asS = isAS ? asSummary(asProg, ctx.flights, today, asYr) : null;
  // 다음 등급까지 남은 양 (예정 항공편 이후)
  const left = isAS ? (() => {
    // 예정 항공편까지 다 탄 뒤의 다음 목표 (지금 등급에 못 미치면 유지, 넘으면 그 위 등급)
    const nt = asS.all < asS.held.sp ? asS.held : nextTier(asS.all);
    return nt ? { name: t('cost.asNext', { y: asYr, name: nt.sp <= asS.held.sp ? t('cost.retain', { name: nt.name }) : nt.name }), rem: nt.sp - asS.all } : null;
  })() : (() => {
    const o = h ? h.options.find((x) => x.parts.every((p) => p.unit === 'mi')) : null;
    return o && !h.done ? { name: h.kind === 'retain' ? t('cost.retain', { name: TIER[h.target].name }) : TIER[h.target].name, rem: o.remMiPlan } : null;
  })();
  const priced = stats.groups.filter((g) => g.perMile != null);
  const unpriced = stats.groups.filter((g) => g.perMile == null && g.miles > 0);
  const maxPM = Math.max(1, ...priced.map((g) => g.perMile));
  const [allTrips, setAllTrips] = useState(false);
  const byPM = [...priced].sort((a, b) => a.perMile - b.perMile);
  const split = priced.length > 10 && !allTrips;
  const bestList = split ? byPM.slice(0, 5) : [];
  const worstList = split ? byPM.slice(-5).reverse() : [];
  const bestPM = priced.length ? Math.min(...priced.map((g) => g.perMile)) : null;
  // 월별 적립: 이번 달 기준 앞뒤 6개월 (13개월)
  const months = useMemo(() => {
    const m = new Map();
    for (const f of ctx.flights) {
      if (isAS ? f.program !== 'AS' : f.program === 'AS' || f.credit === 'NONE') continue;
      const k = f.date.slice(0, 7);
      if (!m.has(k)) m.set(k, { c: 0, p: 0 });
      m.get(k)[f.date < today ? 'c' : 'p'] += isAS ? flightSP(f, asProg).sp : earnedMiles(f);
    }
    if (!m.size) return [];
    const [ty, tm] = today.split('-').map(Number);
    const out = [];
    for (let d = -6; d <= 6; d++) {
      const mi = ty * 12 + (tm - 1) + d;
      const y = Math.floor(mi / 12), mo = (mi % 12) + 1;
      const k = `${y}-${String(mo).padStart(2, '0')}`;
      out.push({ k, y, mo, now: d === 0, ...(m.get(k) || { c: 0, p: 0 }) });
    }
    return out;
  }, [ctx.flights, today, isAS, asProg]);
  const mmax = Math.max(1, ...months.map((x) => x.c + x.p));
  const tripTitle = (g) => {
    const fl = g.flights;
    const codes = [fl[0].from, ...fl.map((x) => x.to)];
    return codes.map(city).join(' → ');
  };
  const TripRow = ({ g }) => (
    <button className="trow num" onClick={() => onOpen(g.flights[0].id)}>
      <div>
        <div className="rt">{tripTitle(g)}</div>
        <div className="dt">{fmtDate(g.flights[0].date, { weekday: false })}{g.flights.length > 1 ? ` · ${t('fd.segsN', { n: g.flights.length })}` : ''} · {g.flights[0].date < today ? t('cost.flown') : t('common.planned')}</div>
      </div>
      <div>
        <div className={`pm ${g.perMile === bestPM && priced.length > 1 ? 'best' : ''}`}>{fmtWon(g.perMile)}</div>
        <div className="sub">{fmtWonShort(g.cost)} · {fmtNum(g.miles)}{isAS ? ' SP' : t('cost.miUnit')}</div>
      </div>
      <Bar conf={g.perMile / maxPM} thin />
    </button>
  );
  if (isAC) {
    return (
      <>
        <Head title={t('cost.titleNight')} right={avatar} />
        {modes.length > 1 && <ProgSwitch list={modes.map((p) => ({ program: p }))} value={mode} onChange={setMode} />}
        <AccorCost ctx={ctx} onOpenStay={onOpenStay} />
      </>
    );
  }
  return (
    <>
      <Head title={isAS ? t('cost.titlePt') : t('cost.titleMi')} right={avatar} />
      {modes.length > 1 && <ProgSwitch list={modes.map((p) => ({ program: p }))} value={mode} onChange={setMode} />}
      <div className="hero-num num">
        <div className="faint" style={{ fontSize: 13, fontWeight: 700 }}>{isAS ? t('cost.avgPt') : t('cost.avgMi')}</div>
        <div className="v">{stats.perMile ? fmtWon(stats.perMile) : '–'}<small>/{U}</small></div>
        <div className="s">{stats.counted ? t('cost.summary', { n: stats.counted, cost: fmtWon(stats.cost), units: `${fmtNum(stats.miles)}${isAS ? ' SP' : t('cost.miUnit')}` }) : t('cost.none', { u: U })}</div>
        {isAS && <div className="s">{t('cost.spNote')}</div>}
      </div>
      {left && stats.perMile && left.rem > 0 && (
        <div className="pad" style={{ marginTop: 10 }}>
          <div className="card" style={{ background: 'var(--sky-soft)', border: 0 }}>
            <div className="card-h" style={{ color: 'var(--sky-ink)' }}>{t('cost.toGoal', { name: left.name })}</div>
            <div className="num" style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>{t('tier.approx', { x: fmtWonShort(stats.perMile * left.rem) })}</div>
            <div className="help num">{t('cost.formula', { n: `${fmtNum(left.rem)}${isAS ? ' SP' : t('cost.miUnit')}`, per: per(stats.perMile) })}</div>
          </div>
        </div>
      )}
      {months.length > 0 && (
        <div className="pad" style={{ marginTop: 10 }}>
          <div className="card">
            <div className="card-h"><span>{t('cost.monthly', { u: isAS ? t('cost.monthlySP') : t('cost.monthlyMi') })}<span className="faint" style={{ fontWeight: 600 }}>{t('cost.pm6')}</span></span><span className="legend"><span>{t('common.confirmed')}</span><span className="p">{t('common.planned')}</span></span></div>
            <div className="months" role="img" aria-label={t('cost.monthsAria', { u: U })}>
              {months.map((x) => (
                <div className={`m ${x.now ? 'now' : ''}`} key={x.k} title={t('cost.monthTip', { k: x.k, c: fmtNum(x.c), p: fmtNum(x.p) })}>
                  {x.p > 0 && <i className="p" style={{ height: `${(x.p / mmax) * 100}%` }} />}
                  {x.c > 0 && <i className="c" style={{ height: `${(x.c / mmax) * 100}%`, borderRadius: x.p > 0 ? 0 : '4px 4px 0 0' }} />}
                </div>
              ))}
            </div>
            <div className="months-x num">{months.map((x, i) => <span key={x.k} className={x.now ? 'now' : ''}>{x.now ? t('cost.thisMonth') : i % 2 ? '' : x.mo === 1 || i === 0 ? t('cost.monthYY', { y: String(x.y).slice(2), m: x.mo }) : t('cost.month', { m: x.mo })}</span>)}</div>
          </div>
        </div>
      )}
      <div className="section-h"><span>{t('cost.byTrip')}</span><span className="faint">{t('cost.lowerBetter')}</span></div>
      {priced.length === 0 && <p className="muted" style={{ margin: '4px 20px' }}>{t('cost.noPriced')}</p>}
      {split ? (
        <>
          <div className="sub-h good">{t('cost.best5')}</div>
          {bestList.map((g) => <TripRow key={g.id} g={g} />)}
          <div className="sub-h bad">{t('cost.worst5')}</div>
          {worstList.map((g) => <TripRow key={g.id} g={g} />)}
          <button className="more-btn" onClick={() => setAllTrips(true)}>{t('cost.allTrips', { n: priced.length })} <Icon name="chev" size={14} /></button>
        </>
      ) : (
        <>
          {priced.map((g) => <TripRow key={g.id} g={g} />)}
          {priced.length > 10 && <button className="more-btn" onClick={() => setAllTrips(false)}>{t('cost.bestWorst')}</button>}
        </>
      )}
      {unpriced.length > 0 && (
        <>
          <div className="section-h"><span>{t('cost.unpriced')}</span><span className="faint">{t('cost.tripsN', { n: unpriced.length })}</span></div>
          {unpriced.map((g) => (
            <button className="trow num" key={g.id} onClick={() => onOpen(g.flights[0].id)}>
              <div><div className="rt">{tripTitle(g)}</div><div className="dt">{fmtDate(g.flights[0].date, { weekday: false })} · {fmtNum(g.miles)}{isAS ? ' SP' : t('cost.miUnit')}</div></div>
              <div className="sub" style={{ alignSelf: 'center' }}>{t('cost.enter')} <Icon name="chev" size={14} /></div>
            </button>
          ))}
        </>
      )}
      {profile?.sample && <p className="basis">{t('cost.sample')}</p>}
    </>
  );
}

// 아코르: 박당 단가·등급 포인트당 단가
function AccorCost({ ctx, onOpenStay }) {
  const eur = ctx.acProg?.eur;
  const rows = (ctx.stays || []).map((x) => ({ s: x, n: stayNights(x), p: stayPoints(x, eur).pts, krw: +x.krw || 0 })).filter((r) => r.krw > 0 && r.n > 0);
  const tot = rows.reduce((a, r) => ({ krw: a.krw + r.krw, n: a.n + r.n, p: a.p + r.p, pk: a.pk + (isBonusStay(r.s) ? 0 : r.krw) }), { krw: 0, n: 0, p: 0, pk: 0 });
  const byN = [...rows].sort((a, b) => a.krw / a.n - b.krw / b.n);
  const unpriced = (ctx.stays || []).filter((x) => !(+x.krw > 0));
  const s = acSummary(ctx.acProg, ctx.stays || [], ctx.today, undefined, eur);
  const perN = tot.n ? tot.krw / tot.n : null;
  return (
    <>
      <div className="hero-num num">
        <div className="faint" style={{ fontSize: 13, fontWeight: 700 }}>아코르 평균 박당 단가</div>
        <div className="v">{perN ? fmtWon(perN) : '–'}<small>/박</small></div>
        <div className="s">{rows.length ? `금액 입력한 ${rows.length}건 · 총 ${fmtWon(tot.krw)} · ${fmtNum(tot.n)}박 · ${fmtNum(tot.p)}P` : '숙박에 금액을 넣으면 박당 단가를 계산해요.'}</div>
        {tot.p > 0 && <div className="s">등급 포인트 1점당 {fmtWon(tot.pk / tot.p)}{rows.some((r) => isBonusStay(r.s)) ? ' (숙박만)' : ''}</div>}
      </div>
      {perN && s.next && s.remNPlan != null && s.remNPlan > 0 && (
        <div className="pad" style={{ marginTop: 10 }}>
          <div className="card" style={{ background: 'var(--sky-soft)', border: 0 }}>
            <div className="card-h" style={{ color: 'var(--sky-ink)' }}>{s.year}년 {s.goal}까지 예상 비용</div>
            <div className="num" style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>약 {fmtWonShort(perN * s.remNPlan)}</div>
            <div className="help num">예정 숙박·보너스 이후 남은 {fmtNum(s.remNPlan)}박 × 평균 {fmtWon(perN)}/박</div>
          </div>
        </div>
      )}
      <div className="section-h"><span>숙박별 단가</span><span className="faint">박당 낮은 순</span></div>
      {byN.length === 0 && <p className="muted" style={{ margin: '4px 20px' }}>금액이 입력된 숙박이 아직 없어요.</p>}
      {byN.map((r) => (
        <button key={r.s.id} className="trow num" onClick={() => onOpenStay?.(r.s.id)}>
          <div>
            <div className="rt">{r.s.hotel}</div>
            <div className="dt">{fmtDate(r.s.checkIn, { weekday: false })} · {isBonusStay(r.s) ? `보너스 ${r.n}박` : `${r.n}박 · ${r.s.brand}`}</div>
          </div>
          <div>
            <div className="pm">{fmtWon(r.krw / r.n)}</div>
            <div className="sub">{fmtWonShort(r.krw)} · {r.p > 0 ? `${fmtWon(r.krw / r.p)}/P` : '–'}</div>
          </div>
          <Bar conf={(r.krw / r.n) / Math.max(1, ...byN.map((x) => x.krw / x.n))} thin />
        </button>
      ))}
      {unpriced.length > 0 && (
        <>
          <div className="section-h"><span>금액 미입력</span><span className="faint">{unpriced.length}건</span></div>
          {unpriced.map((x) => (
            <button className="trow num" key={x.id} onClick={() => onOpenStay?.(x.id)}>
              <div><div className="rt">{x.hotel}</div><div className="dt">{fmtDate(x.checkIn, { weekday: false })} · {stayNights(x)}박</div></div>
              <div className="sub" style={{ alignSelf: 'center' }}>입력하기 <Icon name="chev" size={14} /></div>
            </button>
          ))}
        </>
      )}
    </>
  );
}

export { Avatar };
